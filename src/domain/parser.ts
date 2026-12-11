// Разбор ввода «текст → позиции» (tech-spec, раздел 6; FR-22..29г, БП-4б, БП-10, FR-13).
// Единственная точка, которую в релизе 3 заменит ИИ: сигнатура parse() должна сохраниться.

import type { DictEntry, Lexicon, ParsedItem, UserFood, UserList } from './types'
import { normalize, parseQuantity, stem, stemWords } from './text'

interface Candidate {
  tokens: string[]
  source: 'dict' | 'user'
  id: string
  ambiguous: boolean
}

export interface ParseContext {
  lexicon: Lexicon
  lists?: UserList[]
}

/** Индекс синонимов. Личный словарь идёт первым и выигрывает при равной длине. */
function buildCandidates(lex: Lexicon): Candidate[] {
  const out: Candidate[] = []
  const add = (names: string[], source: Candidate['source'], id: string, ambiguous: boolean) => {
    for (const n of names) {
      const tokens = stemWords(n)
      if (tokens.length) out.push({ tokens, source, id, ambiguous })
    }
  }
  for (const u of lex.userFoods.values()) add([u.name, ...u.synonyms], 'user', u.id, false)
  for (const d of lex.dict.values()) if (d.kind !== 'drink') add([d.name, ...d.synonyms], 'dict', d.id, !!d.ambiguous)
  // Длинные совпадения раньше коротких («гречневая каша» раньше «каша»); при равенстве — личные раньше.
  return out.sort((a, b) => b.tokens.length - a.tokens.length || (a.source === 'user' ? -1 : 1))
}

function findMatch(tokens: string[], cands: Candidate[]): { cand: Candidate; start: number } | null {
  for (const c of cands) {
    for (let i = 0; i + c.tokens.length <= tokens.length; i++) {
      if (c.tokens.every((t, k) => tokens[i + k] === t)) return { cand: c, start: i }
    }
  }
  return null
}

function listLabelsFor(fragmentTokens: string[], lists: UserList[] = []): string[] {
  const labels: string[] = []
  for (const l of lists) {
    const hit = l.terms.some((term) => {
      const t = stemWords(term)
      return t.length > 0 && fragmentTokens.some((_, i) => t.every((w, k) => fragmentTokens[i + k] === w))
    })
    if (hit) labels.push(l.name)
  }
  return labels
}

/** Делит текст на фрагменты по запятым, «;», переводу строки, «и», «плюс». */
export function splitFragments(text: string): string[] {
  return splitWithSeparators(text).map((p) => p.text)
}

interface Piece {
  text: string
  /** Разделитель перед фрагментом был «и». */
  afterAnd: boolean
}

function splitWithSeparators(text: string): Piece[] {
  const parts = normalize(text).split(/([,;\n]|\s+и\s+|\s+плюс\s+)/)
  const out: Piece[] = []
  let afterAnd = false
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 1) {
      afterAnd = parts[i].trim() === 'и'
      continue
    }
    const t = parts[i].trim()
    if (t) out.push({ text: t, afterAnd })
    afterAnd = false
  }
  return out
}

/** Название целиком совпадает с записью словаря («бутерброд с сыром», «салат из огурцов и помидоров»). */
function exactMatch(tokens: string[], cands: Candidate[]): Candidate | null {
  return cands.find((c) => c.tokens.length === tokens.length && c.tokens.every((t, k) => tokens[k] === t)) ?? null
}

/** Склеивает «X и Y» обратно, если так называется одна запись словаря. */
function mergeNamedPairs(pieces: Piece[], cands: Candidate[]): string[] {
  const out: string[] = []
  for (let i = 0; i < pieces.length; i++) {
    const next = pieces[i + 1]
    if (next?.afterAnd) {
      const joined = `${pieces[i].text} и ${next.text}`
      const words = joined.split(' ')
      const qty = parseQuantity(words[0]) !== null && words.length > 1 ? 1 : 0
      if (exactMatch(stemWords(words.slice(qty).join(' ')), cands)) {
        out.push(joined)
        i++
        continue
      }
    }
    out.push(pieces[i].text)
  }
  return out
}

function parseFragment(fragment: string, cands: Candidate[], lists?: UserList[]): ParsedItem[] {
  const words = fragment.split(' ')
  let qty: number | undefined
  const q = parseQuantity(words[0])
  if (q !== null && words.length > 1) {
    qty = q
    words.shift()
  }
  const body = words.join(' ')

  // Сначала — название целиком: «бутерброд с сыром» — одна запись, а не «бутерброд» + «сыр».
  const whole = exactMatch(stemWords(body), cands)
  if (whole) {
    return [
      {
        label: body,
        source: whole.source,
        refId: whole.id,
        qty,
        needsClarification: whole.ambiguous ? 'ambiguous' : undefined,
        listLabels: listLabelsFor(stemWords(body), lists),
      },
    ]
  }

  // «Блюдо с X» (FR-29г): база + отдельные позиции.
  const withIdx = words.indexOf('с')
  if (withIdx > 0 && withIdx < words.length - 1) {
    const base = parseFragment(words.slice(0, withIdx).join(' '), cands, lists)
    const rest = parseFragment(words.slice(withIdx + 1).join(' '), cands, lists)
    if (base.length && base[0].source !== 'unknown') {
      if (qty !== undefined) base[0].qty = qty
      return [...base, ...rest]
    }
  }

  const tokens = body.split(' ').map(stem)
  const m = findMatch(tokens, cands)
  const listLabels = listLabelsFor(tokens, lists)
  if (!m) {
    return [{ label: body, source: 'unknown', needsClarification: 'unknown', qty, listLabels }]
  }
  return [
    {
      label: body,
      source: m.cand.source,
      refId: m.cand.id,
      qty,
      needsClarification: m.cand.ambiguous ? 'ambiguous' : undefined,
      listLabels,
    },
  ]
}

/** Метки списков для уже сохранённой позиции (FR-13). */
export function labelsFor(label: string, lists: UserList[] = []): string[] {
  return listLabelsFor(stemWords(label), lists)
}

export function parse(text: string, ctx: ParseContext): ParsedItem[] {
  const cands = buildCandidates(ctx.lexicon)
  return mergeNamedPairs(splitWithSeparators(text), cands).flatMap((f) => parseFragment(f, cands, ctx.lists))
}

/** Найти запись по позиции (словарь или личный). */
export function resolve(item: ParsedItem, lex: Lexicon): DictEntry | UserFood | undefined {
  if (!item.refId) return undefined
  return item.source === 'user' ? lex.userFoods.get(item.refId) : lex.dict.get(item.refId)
}
