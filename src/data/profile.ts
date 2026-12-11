// Профиль и цели (FR-02..07). Таблица public.profiles, одна строка на пользователя.
import { supabase } from './supabase'
import type { Activity, Goal, Profile, Sex } from '../domain/norm'
import type { ExtraGoal } from '../domain/recommend'

export interface ProfileRow {
  sex: Sex | null
  birth_date: string | null
  height_cm: number | null
  weight_kg: number | null
  activity: Activity | null
  goal: Goal | null
  extra_goals: ExtraGoal[]
  onboarding_done: boolean
  disclaimer_accepted_at: string | null
}

export const EMPTY_PROFILE: ProfileRow = {
  sex: null, birth_date: null, height_cm: null, weight_kg: null, activity: null, goal: null,
  extra_goals: [], onboarding_done: false, disclaimer_accepted_at: null,
}

export async function loadProfile(): Promise<ProfileRow> {
  const { data, error } = await supabase!.from('profiles').select('*').maybeSingle()
  if (error) throw error
  if (!data) return { ...EMPTY_PROFILE }
  return {
    ...EMPTY_PROFILE,
    ...data,
    height_cm: data.height_cm == null ? null : Number(data.height_cm),
    weight_kg: data.weight_kg == null ? null : Number(data.weight_kg),
  }
}

export async function saveProfile(p: Partial<ProfileRow>): Promise<void> {
  const { data: u } = await supabase!.auth.getUser()
  const { error } = await supabase!
    .from('profiles')
    .upsert({ user_id: u.user!.id, ...p, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) throw error
}

/** Профиль достаточен для расчёта нормы? */
export function toDomainProfile(p: ProfileRow): Profile | null {
  if (!p.sex || !p.birth_date || !p.height_cm || !p.weight_kg || !p.activity || !p.goal) return null
  return {
    sex: p.sex, birthDate: p.birth_date, heightCm: p.height_cm, weightKg: p.weight_kg,
    activity: p.activity, goal: p.goal,
  }
}
