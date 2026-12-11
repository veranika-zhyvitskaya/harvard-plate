// Статистика за период (FR-60..65; tech-spec раздел 7).

import { MAIN_MEALS } from './types'
import type { DrinkEntry, Group, Lexicon, Meal } from './types'
import { deviation, distribution, itemHasFlag, mealAmounts, sumAmounts } from './plate'
import { dayKcal } from './calories'
import { dayStatus } from './norm'
import type { DayStatus, Goal } from './norm'

export interface DayData {
  date: string
  meals: Meal[]
  drinks: DrinkEntry[]
  /** Снимок нормы дня (day_norms); null — профиль не заполнен. */
  norm: { kcal: number; maintenance: number } | null
}

export interface DayStats {
  date: string
  kcal: number
  norm: number | null
  incomplete: boolean
}

export interface PeriodStats {
  days: DayStats[]
  daysWithEntries: number
  incompleteDays: number
  distribution: Record<Group, number>
  deviation: number
  avgKcal: number | null
  avgNorm: number | null
  status: DayStatus | null
  /** Средний профицит (+) / дефицит (−) к поддержанию, без поправки цели. */
  vsMaintenance: number | null
  sweetCount: number
  fatsDays: number
}

const hasEntries = (d: DayData) => d.meals.some((m) => m.items.length > 0) || d.drinks.length > 0
/** Неполный день: нет хотя бы одного из завтрака, обеда, ужина (PRD, FR-65). */
export const isIncomplete = (d: DayData) => MAIN_MEALS.some((t) => !d.meals.some((m) => m.type === t && m.items.length))

const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)

export function periodStats(input: DayData[], lex: Lexicon): PeriodStats {
  const days = input.filter(hasEntries) // дни без записей исключаются (FR-65)
  const perDay: DayStats[] = days.map((d) => ({
    date: d.date,
    kcal: dayKcal(d.meals, d.drinks, lex).kcal,
    norm: d.norm?.kcal ?? null,
    incomplete: isIncomplete(d),
  }))
  const dist = distribution(sumAmounts(days.flatMap((d) => d.meals.map((m) => mealAmounts(m, lex)))))
  const withNorm = days.filter((d) => d.norm)
  const avgKcal = avg(perDay.map((d) => d.kcal))
  const avgNorm = avg(withNorm.map((d) => d.norm!.kcal))
  const avgMaint = avg(withNorm.map((d) => d.norm!.maintenance))
  const avgKcalWithNorm = avg(perDay.filter((d) => d.norm != null).map((d) => d.kcal))

  let sweetCount = 0
  let fatsDays = 0
  for (const d of days) {
    for (const m of d.meals) sweetCount += m.items.filter((i) => itemHasFlag(i, 'sweet', lex)).length
    for (const dr of d.drinks) if (lex.dict.get(dr.drinkId)?.flags?.includes('sweet')) sweetCount += dr.count
    if (d.meals.some((m) => m.items.some((i) => itemHasFlag(i, 'healthy_fat', lex)))) fatsDays++
  }

  return {
    days: perDay,
    daysWithEntries: days.length,
    incompleteDays: perDay.filter((d) => d.incomplete).length,
    distribution: dist,
    deviation: deviation(dist),
    avgKcal,
    avgNorm,
    status: avgKcalWithNorm != null && avgNorm != null ? dayStatus(avgKcalWithNorm, avgNorm) : null,
    vsMaintenance: avgKcalWithNorm != null && avgMaint != null ? avgKcalWithNorm - avgMaint : null,
    sweetCount,
    fatsDays,
  }
}

const round50 = (x: number) => Math.round(x / 50) * 50

/** Расшифровка относительно цели (FR-63), нейтральный тон (БП-7). */
export function goalInterpretation(goal: Goal, s: PeriodStats): string | null {
  if (s.vsMaintenance == null || s.status == null) return null
  const v = round50(Math.abs(s.vsMaintenance))
  const side = s.vsMaintenance >= 0 ? `профицит ~${v} ккал` : `дефицит ~${v} ккал`
  const fits =
    (goal === 'gain' && s.vsMaintenance > 0) ||
    (goal === 'lose' && s.vsMaintenance < 0) ||
    (goal === 'keep' && Math.abs(s.vsMaintenance) <= 200)
  const goalName = goal === 'gain' ? '«набрать вес»' : goal === 'lose' ? '«сбросить вес»' : '«поддерживать вес»'
  return fits
    ? `В среднем ${side} в день к поддержанию — это соответствует цели ${goalName}.`
    : `В среднем ${side} в день к поддержанию. Для цели ${goalName} можно немного скорректировать рацион.`
}
