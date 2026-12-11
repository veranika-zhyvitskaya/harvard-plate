// Рекомендации и итог дня — правила без ИИ (FR-50..57, БП-7; tech-spec раздел 8).
// Списки пользователя здесь НЕ учитываются (FR-12, FR-54).

import { GROUPS, MAIN_MEALS, TARGET } from './types'
import type { DictEntry, DrinkEntry, Group, Lexicon, Meal, MealType } from './types'
import { deviation, distribution, itemHasFlag, mealAmounts, sumAmounts } from './plate'
import { dayKcal, waterGlasses } from './calories'
import type { Goal } from './norm'
import { dayStatus } from './norm'
import type { DayStatus } from './norm'

export type ExtraGoal = 'less_sweet' | 'more_fats' | 'more_veg'
export type RecGroup = Exclude<Group, 'outside'> | 'healthy_fat'

export const REC_GROUP_LABEL: Record<RecGroup, string> = {
  vegetables: 'овощи',
  fruits: 'фрукты',
  whole_grains: 'цельнозерновые',
  protein: 'белок',
  healthy_fat: 'полезные жиры',
}

export interface RecItem {
  group: RecGroup
  examples: string[]
}

/** Что показывали раньше: для разнообразия примеров и лимита замен (FR-57). */
export interface RecHistoryEntry {
  date: string
  examples: string[]
  replacement: boolean
}

export interface RecommendInput {
  date: string
  meals: Meal[]
  drinks: DrinkEntry[]
  savedMeal: Meal
  lex: Lexicon
  goal: Goal | null
  extraGoals: ExtraGoal[]
  hasWorkout: boolean
  norm: number | null
  history: RecHistoryEntry[]
}

export interface DaySummary {
  kind: 'summary'
  distribution: Record<Group, number>
  deviation: number
  kcal: number
  norm: number | null
  status: DayStatus | null
  healthyFats: boolean
  waterGlasses: number
}

export interface Suggestion {
  kind: 'suggest'
  nextMeal: MealType
  items: RecItem[]
  replacement?: { from: string; to: string[] }
}

export type Recommendation = DaySummary | Suggestion

export const NEXT_MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'На завтрак',
  lunch: 'На обед',
  dinner: 'На ужин',
  snack: 'На перекус',
}

const DEFICIT_MIN = 5 // п. п.: меньшая нехватка не стоит совета
const MAX_ITEMS = 3
const REPEAT_DAYS = 2
export const REPLACE_PER_DAY = 1
export const REPLACE_PER_WEEK = 3

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000)
}

function nextMealAfter(saved: MealType, meals: Meal[]): MealType | null {
  if (saved === 'dinner') return null
  const done = new Set(meals.map((m) => m.type))
  const order: MealType[] = saved === 'breakfast' ? ['lunch', 'dinner'] : ['dinner']
  if (saved === 'snack') {
    const missing = MAIN_MEALS.find((t) => !done.has(t))
    return missing ?? null
  }
  return order.find((t) => !done.has(t)) ?? 'snack'
}

function examplesFor(group: RecGroup, input: RecommendInput, recent: Set<string>): string[] {
  const pool = [...input.lex.dict.values()].filter((e: DictEntry) => {
    if (!e.recommendable || e.kind === 'drink') return false
    if (e.flags?.includes('processed')) return false
    if (input.extraGoals.includes('less_sweet') && e.flags?.includes('sweet')) return false
    return group === 'healthy_fat' ? !!e.flags?.includes('healthy_fat') : e.group === group
  })
  const fresh = pool.filter((e) => !recent.has(e.name))
  const list = fresh.length >= 2 ? fresh : pool
  const wantDense = input.goal === 'gain' && input.norm != null && dayKcal(input.meals, input.drinks, input.lex).kcal < input.norm
  const sorted = [...list].sort((a, b) =>
    wantDense ? (b.kcal_portion ?? 0) - (a.kcal_portion ?? 0) : a.name.localeCompare(b.name, 'ru'),
  )
  // Сдвиг по дате, чтобы советы не были одинаковыми каждый день.
  const shift = wantDense ? 0 : (Number(input.date.replace(/-/g, '')) % Math.max(sorted.length, 1))
  const rotated = [...sorted.slice(shift), ...sorted.slice(0, shift)]
  return rotated.slice(0, 2).map((e) => e.name)
}

export function daySummary(input: Pick<RecommendInput, 'meals' | 'drinks' | 'lex' | 'norm'>): DaySummary {
  const amounts = sumAmounts(input.meals.map((m) => mealAmounts(m, input.lex)))
  const dist = distribution(amounts)
  const kcal = dayKcal(input.meals, input.drinks, input.lex).kcal
  return {
    kind: 'summary',
    distribution: dist,
    deviation: deviation(dist),
    kcal,
    norm: input.norm,
    status: input.norm != null ? dayStatus(kcal, input.norm) : null,
    healthyFats: input.meals.some((m) => m.items.some((i) => itemHasFlag(i, 'healthy_fat', input.lex))),
    waterGlasses: waterGlasses(input.drinks),
  }
}

export function recommend(input: RecommendInput): Recommendation {
  const next = nextMealAfter(input.savedMeal.type, input.meals)
  if (next === null) return daySummary(input) // после ужина — итог дня (FR-56)

  const dist = distribution(sumAmounts(input.meals.map((m) => mealAmounts(m, input.lex))))
  const deficits = GROUPS.filter((g): g is Exclude<Group, 'outside'> => g !== 'outside')
    .map((g) => ({ g, d: TARGET[g] - dist[g] }))
    .sort((a, b) => b.d - a.d)

  let groups: RecGroup[] = deficits.filter((x) => x.d > DEFICIT_MIN).map((x) => x.g)
  // На основной приём пищи овощи важнее фруктов: фрукты уместнее на перекус ⚠️ правило продукта.
  if (next !== 'snack' && groups.includes('vegetables')) {
    groups = ['vegetables', ...groups.filter((g) => g !== 'vegetables')]
  }
  if (input.extraGoals.includes('more_veg') && !groups.includes('vegetables') && dist.vegetables < TARGET.vegetables) {
    groups.unshift('vegetables')
  }
  // Тренировка → белок в приоритете (FR-32, FR-53).
  if (input.hasWorkout) {
    const p = deficits.find((x) => x.g === 'protein')!
    if (p.d > -DEFICIT_MIN) groups = ['protein', ...groups.filter((g) => g !== 'protein')]
  }
  groups = groups.slice(0, 2)
  const fats = input.meals.some((m) => m.items.some((i) => itemHasFlag(i, 'healthy_fat', input.lex)))
  if (input.extraGoals.includes('more_fats') && !fats) groups.push('healthy_fat')
  groups = groups.slice(0, MAX_ITEMS)

  const recent = new Set(
    input.history.filter((h) => daysBetween(h.date, input.date) < REPEAT_DAYS).flatMap((h) => h.examples),
  )
  const items = groups.map((group) => ({ group, examples: examplesFor(group, input, recent) })).filter((i) => i.examples.length)

  const result: Suggestion = { kind: 'suggest', nextMeal: next, items }

  // Замена полуфабрикату (FR-57): не чаще 1 раза в день и 3 раз в неделю.
  const processed = input.savedMeal.items.find((i) => itemHasFlag(i, 'processed', input.lex))
  if (processed) {
    const today = input.history.filter((h) => h.replacement && h.date === input.date).length
    const week = input.history.filter((h) => h.replacement && daysBetween(h.date, input.date) < 7).length
    if (today < REPLACE_PER_DAY && week < REPLACE_PER_WEEK) {
      result.replacement = { from: processed.label, to: examplesFor('protein', input, new Set()) }
    }
  }
  return result
}

/** Текст совета в нейтральном тоне (БП-7). */
export function suggestionText(s: Suggestion): string {
  if (!s.items.length) return 'Баланс дня выглядит хорошо.'
  const parts = s.items.map((i) => `${REC_GROUP_LABEL[i.group]} — ${i.examples.join(' или ')}`)
  return `${NEXT_MEAL_LABEL[s.nextMeal]} можно добавить: ${parts.join('; ')}`
}
