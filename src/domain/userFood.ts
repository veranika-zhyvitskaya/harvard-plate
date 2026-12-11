// Личные продукты и блюда (задача 4.3; FR-26, FR-29, FR-29б, БП-4, БП-4а).
import { parse } from './parser'
import type { CompositionPart, Flag, Group, Lexicon, ParsedItem, UserFood } from './types'

/** Черновик формы: всё, что пользователь вводит руками. */
export interface UserFoodInput {
  name: string
  synonyms: string
  kind: 'product' | 'dish'
  group: Group | null
  compositionText: string
  kcal: string
  countable: boolean
  flags: Flag[]
}

export const emptyInput = (name = ''): UserFoodInput => ({
  name, synonyms: '', kind: 'product', group: null, compositionText: '', kcal: '', countable: false, flags: [],
})

export function toInput(u: UserFood, lex: Lexicon): UserFoodInput {
  return {
    name: u.name,
    synonyms: u.synonyms.join(', '),
    kind: u.kind,
    group: u.group ?? null,
    compositionText: (u.composition ?? []).map((p) => lex.dict.get(p.id)?.name ?? p.id).join(', '),
    kcal: u.kcal_portion == null ? '' : String(u.kcal_portion).replace('.', ','),
    countable: !!u.countable,
    flags: u.flags ?? [],
  }
}

export interface ParsedComposition {
  parts: CompositionPart[]
  /** Позиции разбора — для показа в форме. */
  items: ParsedItem[]
  /** Слова, которые не войдут в состав (нет в словаре, неоднозначные или личные). */
  skipped: string[]
}

/**
 * Состав блюда «свёкла, руккола, творожный сыр» → доли поровну ⚠️ (массы ингредиентов пользователь не вводит).
 * Количество «2 яйца» увеличивает долю. В состав идут только записи системного словаря.
 */
export function compositionFromText(text: string, lex: Lexicon): ParsedComposition {
  const items = parse(text, { lexicon: lex })
  const parts = new Map<string, number>()
  const skipped: string[] = []
  for (const it of items) {
    if (it.source !== 'dict' || !it.refId || it.needsClarification) {
      skipped.push(it.label)
      continue
    }
    parts.set(it.refId, (parts.get(it.refId) ?? 0) + (it.qty ?? 1))
  }
  const total = [...parts.values()].reduce((s, x) => s + x, 0)
  return {
    parts: [...parts].map(([id, w]) => ({ id, share: Math.round((w / total) * 1000) / 1000 })),
    items,
    skipped,
  }
}

/** Калорийность из поля формы: «350», «350,5», пусто → null. */
export function parseKcal(s: string): number | null | 'invalid' {
  const t = s.trim().replace(',', '.').replace(/\s/g, '')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 && n <= 5000 ? Math.round(n * 10) / 10 : 'invalid'
}

export interface UserFoodRow {
  name: string
  synonyms: string[]
  kind: 'product' | 'dish'
  group: Group | null
  composition: CompositionPart[] | null
  kcal_portion: number | null
  countable: boolean
  flags: Flag[]
}

/** Проверка и сборка строки для таблицы user_foods. Ошибки — человеческими словами. */
export function buildRow(input: UserFoodInput, lex: Lexicon): { row?: UserFoodRow; error?: string } {
  const name = input.name.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!name) return { error: 'Введите название.' }
  const kcal = parseKcal(input.kcal)
  if (kcal === 'invalid') return { error: 'Калорийность — число от 0 до 5000, например 350.' }
  const synonyms = input.synonyms.split(/[,;\n]/).map((s) => s.trim().toLowerCase()).filter((s) => s && s !== name)
  if (input.kind === 'product') {
    if (!input.group) return { error: 'Выберите группу тарелки.' }
    return { row: { name, synonyms, kind: 'product', group: input.group, composition: null, kcal_portion: kcal, countable: input.countable, flags: input.flags } }
  }
  const comp = compositionFromText(input.compositionText, lex)
  if (!comp.parts.length) return { error: 'Перечислите, что входит в блюдо, через запятую: например «свёкла, руккола, творожный сыр».' }
  return { row: { name, synonyms, kind: 'dish', group: null, composition: comp.parts, kcal_portion: kcal, countable: input.countable, flags: input.flags } }
}
