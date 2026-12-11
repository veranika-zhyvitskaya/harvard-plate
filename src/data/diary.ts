// Дневник: день целиком, сохранение приёма пищи, снимок нормы дня (задачи 4.1, 4.2).
import { supabase } from './supabase'
import { dayNorm } from '../domain/norm'
import type { Profile, Workout } from '../domain/norm'
import type { DrinkEntry, Lexicon, MealType, ParsedItem, Portion, UserFood, UserList } from '../domain/types'
import { itemToRow, rowToItem, sortMeals, todayISO } from '../domain/day'
import type { MealItemRow, StoredMeal } from '../domain/day'

export interface NormRow {
  kcal: number
  maintenance: number
}

export interface DayData {
  date: string
  meals: StoredMeal[]
  drinks: DrinkEntry[]
  workouts: Workout[]
  norm: NormRow | null
}

interface MealRow {
  id: string
  date: string
  type: MealType
  raw_text: string
  portion: Portion
  created_at: string
  meal_items: (MealItemRow & { id: string })[]
}

function toMeal(r: MealRow, lex: Lexicon, lists: UserList[]): StoredMeal {
  const items = [...(r.meal_items ?? [])].sort((a, b) => a.position - b.position).map((i) => rowToItem(i, lex, lists))
  return { id: r.id, date: r.date, type: r.type, portion: r.portion, rawText: r.raw_text, createdAt: r.created_at, items }
}

/** Всё о дне. Четыре запроса уходят параллельно — одно ожидание сети. */
export async function loadDay(date: string, lex: Lexicon, lists: UserList[]): Promise<DayData> {
  const sb = supabase!
  const [meals, drinks, workouts, norms] = await Promise.all([
    sb.from('meals').select('id, date, type, raw_text, portion, created_at, meal_items(id, source, ref_id, label, qty, portion_override, group_override, position)').eq('date', date),
    sb.from('drinks').select('drink_id, measure, count').eq('date', date),
    sb.from('workouts').select('type, duration_min, intensity').eq('date', date),
    sb.from('day_norms').select('kcal, maintenance').eq('date', date).maybeSingle(),
  ])
  for (const r of [meals, drinks, workouts, norms]) if (r.error) throw r.error
  return {
    date,
    meals: sortMeals(((meals.data ?? []) as MealRow[]).map((m) => toMeal(m, lex, lists))),
    drinks: (drinks.data ?? []).map((d) => ({ drinkId: d.drink_id, measure: d.measure, count: Number(d.count) })),
    workouts: (workouts.data ?? []).map((w) => ({ type: w.type, durationMin: w.duration_min, intensity: w.intensity })),
    norm: norms.data ? { kcal: norms.data.kcal, maintenance: norms.data.maintenance } : null,
  }
}

/**
 * Норма дня (PRD, раздел 8): сегодня — всегда по текущему профилю, снимок обновляется;
 * прошлый день — по сохранённому снимку, а если его нет, снимок создаётся один раз; будущий — только расчёт.
 */
export async function ensureNorm(day: DayData, profile: Profile): Promise<NormRow> {
  const today = todayISO()
  if (day.date < today && day.norm) return day.norm
  const n = dayNorm(profile, day.workouts, day.date)
  const row = { kcal: n.kcal, maintenance: n.maintenance }
  if (day.date > today) return row
  if (!day.norm || day.norm.kcal !== row.kcal || day.norm.maintenance !== row.maintenance) {
    const { data: u } = await supabase!.auth.getUser()
    const { error } = await supabase!
      .from('day_norms')
      .upsert({ user_id: u.user!.id, date: day.date, ...row, params: n.params }, { onConflict: 'user_id,date' })
    if (error) throw error
  }
  return row
}

export interface MealDraft {
  id?: string
  date: string
  type: MealType
  portion: Portion
  rawText: string
  items: ParsedItem[]
}

/** Сохранить приём пищи: строка meals + позиции заново. Возвращает id. */
export async function saveMeal(m: MealDraft): Promise<string> {
  const sb = supabase!
  let id = m.id
  if (id) {
    const { error } = await sb.from('meals').update({ portion: m.portion, raw_text: m.rawText, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) throw error
    const del = await sb.from('meal_items').delete().eq('meal_id', id)
    if (del.error) throw del.error
  } else {
    const { data, error } = await sb.from('meals').insert({ date: m.date, type: m.type, portion: m.portion, raw_text: m.rawText }).select('id').single()
    if (error) throw error
    id = data.id as string
  }
  if (m.items.length) {
    const { error } = await sb.from('meal_items').insert(m.items.map((it, i) => ({ meal_id: id, ...itemToRow(it, i) })))
    if (error) throw error
  }
  return id!
}

export async function deleteMeal(id: string) {
  const { error } = await supabase!.from('meals').delete().eq('id', id)
  if (error) throw error
}

/** Личные продукты и блюда (наполнение — задача 4.3). */
export async function loadUserFoods(): Promise<UserFood[]> {
  const { data, error } = await supabase!.from('user_foods').select('id, name, synonyms, kind, group, composition, kcal_portion, countable, flags')
  if (error) throw error
  return (data ?? []).map((u) => ({
    ...u,
    group: u.group ?? undefined,
    composition: u.composition ?? undefined,
    kcal_portion: u.kcal_portion == null ? null : Number(u.kcal_portion),
  })) as UserFood[]
}
