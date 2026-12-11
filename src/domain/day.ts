// День в дневнике: даты, сводка для экрана «Сегодня», связь позиций с таблицей meal_items (задачи 4.1, 4.2).
import { GROUPS, GROUP_LABEL } from './types'
import type { DrinkEntry, Group, Lexicon, Meal, MealType, ParsedItem, Portion, UserList } from './types'
import { deviation, distribution, itemAmounts, itemHasFlag, lowGroups, mealAmounts, sumAmounts } from './plate'
import { dayKcal, itemKcal, mealKcal } from './calories'
import { labelsFor } from './parser'

// ── Даты: всегда местная дата устройства в виде YYYY-MM-DD ──

export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const todayISO = (now = new Date()) => isoDate(now)

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return isoDate(new Date(y, m - 1, d + n))
}

export function dayTitle(date: string, today = todayISO()): string {
  if (date === today) return 'Сегодня'
  if (date === addDays(today, -1)) return 'Вчера'
  const [y, m, d] = date.split('-').map(Number)
  const s = new Date(y, m - 1, d).toLocaleDateString('ru-RU', { weekday: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function dateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })
}

// ── Приёмы пищи ──

export const MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус',
}
/** Винительный падеж для кнопки «Сохранить …». */
export const MEAL_ACC: Record<MealType, string> = {
  breakfast: 'завтрак', lunch: 'обед', dinner: 'ужин', snack: 'перекус',
}
export const MEAL_ORDER: Record<MealType, number> = { breakfast: 0, lunch: 1, snack: 2, dinner: 3 }

/** Какой приём пищи предложить по времени суток ⚠️ границы — допущение. */
export function defaultMealType(hour: number): MealType {
  if (hour < 11) return 'breakfast'
  if (hour < 16) return 'lunch'
  if (hour < 18) return 'snack'
  return 'dinner'
}

/** Приём пищи из базы: id нужен экрану, остальное — расчётам. */
export interface StoredMeal extends Meal {
  id: string
  date: string
  rawText: string
  createdAt: string
}

/** Строка таблицы meal_items без служебных полей. */
export interface MealItemRow {
  source: ParsedItem['source']
  ref_id: string | null
  label: string
  qty: number | null
  portion_override: Portion | null
  group_override: Group | null
  position: number
}

export function itemToRow(item: ParsedItem, position: number): MealItemRow {
  return {
    source: item.source,
    ref_id: item.refId ?? null,
    label: item.label,
    qty: item.qty ?? null,
    portion_override: item.portionOverride ?? null,
    group_override: item.groupOverride ?? null,
    position,
  }
}

/** Обратно в позицию: уточнения и метки списков восстанавливаются по словарю, а не хранятся. */
export function rowToItem(r: MealItemRow, lex: Lexicon, lists: UserList[] = []): ParsedItem {
  const item: ParsedItem = {
    label: r.label,
    source: r.source,
    listLabels: labelsFor(r.label, lists),
  }
  if (r.ref_id) item.refId = r.ref_id
  if (r.qty != null) item.qty = Number(r.qty)
  if (r.portion_override) item.portionOverride = r.portion_override
  if (r.group_override) item.groupOverride = r.group_override
  if (r.source === 'unknown') item.needsClarification = 'unknown'
  else if (r.source === 'dict' && r.ref_id && lex.dict.get(r.ref_id)?.ambiguous) item.needsClarification = 'ambiguous'
  return item
}

export function sortMeals<T extends { type: MealType; createdAt?: string }>(meals: T[]): T[] {
  return [...meals].sort((a, b) => MEAL_ORDER[a.type] - MEAL_ORDER[b.type] || (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
}

/** «Гречка, 3 котлеты, огурец» для строки списка. */
export function mealSummary(meal: Meal): string {
  const s = meal.items.map((i) => (i.qty && i.qty !== 1 && !/^\d/.test(i.label) ? `${i.qty} ${i.label}` : i.label)).join(', ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// ── Сводки ──

export interface PlateView {
  /** Распределение, %. */
  dist: Record<Group, number>
  /** Отклонение от эталона, п. п. null — тарелка пуста. */
  deviation: number | null
  low: Group[]
}

export function plateView(meals: Meal[], lex: Lexicon): PlateView {
  const amounts = sumAmounts(meals.map((m) => mealAmounts(m, lex)))
  const total = GROUPS.reduce((s, g) => s + amounts[g], 0)
  const dist = distribution(amounts)
  return { dist, deviation: total > 0 ? deviation(dist) : null, low: total > 0 ? lowGroups(dist) : [] }
}

export interface DayView {
  plate: PlateView
  kcal: number
  lessAccurate: boolean
  hasHealthyFat: boolean
  mealsCount: number
}

export function dayView(meals: Meal[], drinks: DrinkEntry[], lex: Lexicon): DayView {
  const k = dayKcal(meals, drinks, lex)
  return {
    plate: plateView(meals, lex),
    kcal: Math.round(k.kcal),
    lessAccurate: k.lessAccurate,
    hasHealthyFat: meals.some((m) => m.items.some((i) => itemHasFlag(i, 'healthy_fat', lex))),
    mealsCount: meals.filter((m) => m.items.length).length,
  }
}

export function mealView(meal: Meal, lex: Lexicon) {
  return { plate: plateView([meal], lex), kcal: Math.round(mealKcal(meal, lex).kcal) }
}

/** Подпись группы для позиции: своя группа, или главная группа блюда, или «блюдо» при смешанном составе. */
export function itemGroupLabel(item: ParsedItem, lex: Lexicon): { group: Group | null; label: string } {
  if (item.source === 'unknown' || item.needsClarification) return { group: null, label: '' }
  if (item.groupOverride) return { group: item.groupOverride, label: GROUP_LABEL[item.groupOverride] }
  const a = itemAmounts(item, 'm', lex)
  const total = GROUPS.reduce((s, g) => s + a[g], 0)
  if (total <= 0) return { group: null, label: 'без доли тарелки' }
  const top = GROUPS.reduce((best, g) => (a[g] > a[best] ? g : best), GROUPS[0])
  if (a[top] / total < 0.7) return { group: null, label: 'блюдо: ' + GROUPS.filter((g) => a[g] / total >= 0.15).map((g) => GROUP_LABEL[g].toLowerCase()).join(', ') }
  return { group: top, label: GROUP_LABEL[top] }
}

export function itemKcalRounded(item: ParsedItem, portion: Portion, lex: Lexicon): number | null {
  if (item.source === 'unknown' || item.needsClarification) return null
  return Math.round(itemKcal(item, portion, lex).kcal)
}

/** Варианты для «салат», «суп» и т. п. (БП-4б): записи словаря, в названии которых есть это слово, и известные виды. */
const CLARIFY_EXTRA: Record<string, string[]> = {
  soup: ['borscht', 'shchi', 'chicken_soup', 'rassolnik', 'kharcho', 'solyanka', 'okroshka', 'kholodnik', 'fish_soup', 'broth'],
  porridge: ['oatmeal', 'buckwheat', 'millet', 'barley', 'brown_rice', 'semolina', 'corn_grits', 'oatmeal_milk', 'rice_porridge'],
  sandwich: ['cheese_sandwich', 'cream_cheese_toast', 'burger', 'hot_dog'],
  salad: ['olivier', 'vinegret', 'greek_salad', 'caesar', 'herring_coat', 'mimosa'],
}

export interface ClarifyOption {
  id: string
  name: string
  source: 'dict' | 'user'
}

/** Сначала личные блюда со словом в названии («мой салат»), потом словарь (FR-29а). */
export function clarifyOptions(refId: string, lex: Lexicon): ClarifyOption[] {
  const base = lex.dict.get(refId)
  if (!base) return []
  const word = base.name.toLowerCase().slice(0, 4)
  const hasWord = (names: string[]) => names.some((n) => n.toLowerCase().split(/\s+/).some((w) => w.startsWith(word)))
  const own: ClarifyOption[] = [...lex.userFoods.values()]
    .filter((u) => hasWord([u.name, ...u.synonyms]))
    .map((u) => ({ id: u.id, name: u.name, source: 'user' }))
  const ids = new Set(CLARIFY_EXTRA[refId] ?? [])
  for (const e of lex.dict.values()) {
    if (e.kind === 'drink' || e.ambiguous || e.id === refId) continue
    if (hasWord([e.name, ...e.synonyms])) ids.add(e.id)
  }
  const dict: ClarifyOption[] = [...ids]
    .map((id) => lex.dict.get(id))
    .filter((e): e is NonNullable<typeof e> => !!e)
    .map((e) => ({ id: e.id, name: e.name, source: 'dict' }))
  return [...own, ...dict].slice(0, 14)
}
