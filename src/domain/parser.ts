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
  return normalize(text)
    .split(/[,;\n]|\s+и\s+|\s+плюс\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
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

export function parse(text: string, ctx: ParseContext): ParsedItem[] {
  const cands = buildCandidates(ctx.lexicon)
  return splitFragments(text).flatMap((f) => parseFragment(f, cands, ctx.lists))
}

/** Найти запись по позиции (словарь или личный). */
export function resolve(item: ParsedItem, lex: Lexicon): DictEntry | UserFood | undefined {
  if (!item.refId) return undefined
  return item.source === 'user' ? lex.userFoods.get(item.refId) : lex.dict.get(item.refId)
}
