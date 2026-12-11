// Тарелка: вклад позиций в группы, распределение, отклонение от эталона
// (FR-40, FR-43; БП-1, БП-2, БП-4а; раздел 2 PRD; tech-spec 7.1).

import { GROUPS, PORTION_MULT, TARGET } from './types'
import type { CompositionPart, Flag, Group, Lexicon, Meal, ParsedItem, Portion } from './types'

export type GroupAmounts = Record<Group, number>

export const emptyAmounts = (): GroupAmounts => ({
  vegetables: 0, fruits: 0, whole_grains: 0, protein: 0, outside: 0,
})

/** Доля тарелки по умолчанию для личного продукта или блюда (≈ ¼ тарелки) ⚠️. */
const USER_PRODUCT_SHARE = 0.25
/** Доля тарелки за 1 шт. личного штучного продукта (котлета, сырник) ⚠️. */
const USER_PIECE_SHARE = 0.1

function addComposition(acc: GroupAmounts, parts: CompositionPart[], amount: number, lex: Lexicon, depth = 0) {
  // Масло, соусы, сахар (plate_share = 0) места на тарелке не занимают: их доля делится между остальными.
  const counted = parts.filter((p) => {
    const e = lex.dict.get(p.id)
    return e && (e.composition || (e.plate_share ?? 0) > 0)
  })
  const total = counted.reduce((s, p) => s + p.share, 0)
  if (total <= 0) return
  for (const p of counted) {
    const e = lex.dict.get(p.id)!
    const share = p.share / total
    if (e.composition && depth < 3) addComposition(acc, e.composition, amount * share, lex, depth + 1)
    else if (e.group) acc[e.group] += amount * share
  }
}

/** Вклад одной позиции в группы тарелки (в долях стандартной тарелки). */
export function itemAmounts(item: ParsedItem, mealPortion: Portion, lex: Lexicon): GroupAmounts {
  const acc = emptyAmounts()
  if (item.source === 'unknown' || item.needsClarification === 'ambiguous' || !item.refId) return acc
  const mult = PORTION_MULT[item.portionOverride ?? mealPortion]

  if (item.source === 'dict') {
    const e = lex.dict.get(item.refId)
    if (!e || e.kind === 'drink') return acc
    const base = e.plate_share ?? 0
    // Штучные: доля за 1 шт. × количество; размер порции не применяется (БП-10).
    const amount = e.countable ? base * (item.qty ?? 1) : base * mult * (item.qty ?? 1)
    if (item.groupOverride) acc[item.groupOverride] += amount
    else if (e.composition) addComposition(acc, e.composition, amount, lex)
    else if (e.group) acc[e.group] += amount
    return acc
  }

  const u = lex.userFoods.get(item.refId)
  if (!u) return acc
  const amount = u.countable ? USER_PIECE_SHARE * (item.qty ?? 1) : USER_PRODUCT_SHARE * mult * (item.qty ?? 1)
  if (item.groupOverride) acc[item.groupOverride] += amount
  else if (u.composition?.length) addComposition(acc, u.composition, amount, lex)
  else acc[u.group ?? 'outside'] += amount
  return acc
}

export function sumAmounts(list: GroupAmounts[]): GroupAmounts {
  const acc = emptyAmounts()
  for (const a of list) for (const g of GROUPS) acc[g] += a[g]
  return acc
}

export function mealAmounts(meal: Meal, lex: Lexicon): GroupAmounts {
  return sumAmounts(meal.items.map((i) => itemAmounts(i, meal.portion, lex)))
}

/** Распределение в процентах; пустая тарелка — все нули. */
export function distribution(a: GroupAmounts): Record<Group, number> {
  const total = GROUPS.reduce((s, g) => s + a[g], 0)
  const out = emptyAmounts()
  if (total <= 0) return out
  for (const g of GROUPS) out[g] = (a[g] / total) * 100
  return out
}

/** Отклонение от эталона, п. п.: ½ × Σ |факт − эталон| (раздел 2 PRD). */
export function deviation(dist: Record<Group, number>): number {
  return GROUPS.reduce((s, g) => s + Math.abs(dist[g] - TARGET[g]), 0) / 2
}

/** Группы, которых в приёме пищи меньше половины их эталонной доли (критерий FR-23) ⚠️ порог. */
export const LOW_THRESHOLD = 0.5
export function lowGroups(dist: Record<Group, number>, check: Group[] = ['vegetables']): Group[] {
  return check.filter((g) => dist[g] < TARGET[g] * LOW_THRESHOLD)
}

/** Есть ли у позиции флаг (с учётом состава блюда). */
export function itemHasFlag(item: ParsedItem, flag: Flag, lex: Lexicon): boolean {
  if (!item.refId || item.source === 'unknown') return false
  const e = item.source === 'dict' ? lex.dict.get(item.refId) : lex.userFoods.get(item.refId)
  if (!e) return false
  if (e.flags?.includes(flag)) return true
  return (e.composition ?? []).some((p) => lex.dict.get(p.id)?.flags?.includes(flag))
}
