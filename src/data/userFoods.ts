// Личный словарь (таблица user_foods; задача 4.3).
import { supabase } from './supabase'
import type { UserFood } from '../domain/types'
import type { UserFoodRow } from '../domain/userFood'

const COLS = 'id, name, synonyms, kind, group, composition, kcal_portion, countable, flags'

function toFood(u: Record<string, unknown>): UserFood {
  return {
    ...(u as unknown as UserFood),
    group: (u.group as UserFood['group']) ?? undefined,
    composition: (u.composition as UserFood['composition']) ?? undefined,
    kcal_portion: u.kcal_portion == null ? null : Number(u.kcal_portion),
  }
}

export async function createUserFood(row: UserFoodRow): Promise<UserFood> {
  const { data, error } = await supabase!.from('user_foods').insert(row).select(COLS).single()
  if (error) throw error
  return toFood(data)
}

export async function updateUserFood(id: string, row: UserFoodRow): Promise<UserFood> {
  const { data, error } = await supabase!.from('user_foods').update(row).eq('id', id).select(COLS).single()
  if (error) throw error
  return toFood(data)
}

export async function deleteUserFood(id: string) {
  const { error } = await supabase!.from('user_foods').delete().eq('id', id)
  if (error) throw error
}
