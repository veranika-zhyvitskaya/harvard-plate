// Калории позиций, приёмов пищи, напитков и дня (FR-41, FR-37; БП-3, БП-4, БП-8; tech-spec 7.2).

import { MEASURE_ML, PORTION_MULT } from './types'
import type { CompositionPart, DrinkEntry, Group, Lexicon, Meal, ParsedItem, Portion } from './types'

/** Оценка для личного продукта без калорийности и без состава: типичная порция группы, ккал ⚠️ без источника. */
export const GROUP_TYPICAL_KCAL: Record<Group, number> = {
  vegetables: 40, fruits: 80, whole_grains: 170, protein: 200, outside: 250,
}

export interface Kcal {
  kcal: number
  /** true — оценка по составу без калорийности от пользователя (БП-4) */
  lessAccurate: boolean
}

function compositionKcal(parts: CompositionPart[], lex: Lexicon): number {
  // Грубая оценка: доля ингредиента × его ккал за обычную порцию.
  return parts.reduce((s, p) => s + p.share * (lex.dict.get(p.id)?.kcal_portion ?? 0), 0)
}

export function itemKcal(item: ParsedItem, mealPortion: Portion, lex: Lexicon): Kcal {
  if (!item.refId || item.source === 'unknown' || item.needsClarification === 'ambiguous') {
    return { kcal: 0, lessAccurate: false }
  }
  const mult = PORTION_MULT[item.portionOverride ?? mealPortion]
  const qty = item.qty ?? 1

  if (item.source === 'dict') {
    const e = lex.dict.get(item.refId)
    if (!e || e.kind === 'drink') return { kcal: 0, lessAccurate: false }
    const per = e.kcal_portion ?? 0
    return { kcal: e.countable ? per * qty : per * mult * qty, lessAccurate: false }
  }

  const u = lex.userFoods.get(item.refId)
  if (!u) return { kcal: 0, lessAccurate: false }
  if (u.kcal_portion != null) {
    return { kcal: u.countable ? u.kcal_portion * qty : u.kcal_portion * mult * qty, lessAccurate: false }
  }
  const est = u.composition?.length ? compositionKcal(u.composition, lex) : GROUP_TYPICAL_KCAL[u.group ?? 'outside'] * (u.countable ? 0.4 : 1)
  return { kcal: (u.countable ? est * qty : est * mult * qty), lessAccurate: true }
}

export function mealKcal(meal: Meal, lex: Lexicon): Kcal {
  let kcal = 0
  let lessAccurate = false
  for (const i of meal.items) {
    const k = itemKcal(i, meal.portion, lex)
    kcal += k.kcal
    lessAccurate ||= k.lessAccurate
  }
  return { kcal, lessAccurate }
}

export function drinkKcal(d: DrinkEntry, lex: Lexicon): number {
  const e = lex.dict.get(d.drinkId)
  if (!e || e.kind !== 'drink') return 0
  return ((e.kcal_100ml ?? 0) * MEASURE_ML[d.measure] * d.count) / 100
}

/** Стаканы воды за день (вода — drinkId 'water', считаем в стаканах по 250 мл). */
export function waterGlasses(drinks: DrinkEntry[]): number {
  return drinks
    .filter((d) => d.drinkId === 'water')
    .reduce((s, d) => s + (MEASURE_ML[d.measure] * d.count) / MEASURE_ML.glass, 0)
}

export function dayKcal(meals: Meal[], drinks: DrinkEntry[], lex: Lexicon): Kcal {
  let kcal = 0
  let lessAccurate = false
  for (const m of meals) {
    const k = mealKcal(m, lex)
    kcal += k.kcal
    lessAccurate ||= k.lessAccurate
  }
  for (const d of drinks) kcal += drinkKcal(d, lex)
  return { kcal, lessAccurate }
}
