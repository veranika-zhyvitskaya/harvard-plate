// Норма дня и статус (FR-42, FR-31; БП-5, БП-6, БП-9; tech-spec 7.3).

export type Sex = 'f' | 'm'
export type Activity = 'low' | 'mid' | 'high'
export type Goal = 'gain' | 'keep' | 'lose'
export type Intensity = 'low' | 'mid' | 'high'

export interface Profile {
  sex: Sex
  birthDate: string // YYYY-MM-DD
  heightCm: number
  weightKg: number
  activity: Activity
  goal: Goal
}

export interface Workout {
  type: WorkoutType
  durationMin: number
  intensity: Intensity
}

/** Версия формулы — сохраняется в снимке day_norms.params. */
export const NORM_FORMULA_VERSION = 1

export const ACTIVITY_FACTOR: Record<Activity, number> = { low: 1.2, mid: 1.375, high: 1.55 }
export const GOAL_ADJ: Record<Goal, number> = { gain: 400, keep: 0, lose: -500 }

/** MET по типу и интенсивности: 2024 Adult Compendium of Physical Activities (БП-9). */
export const MET = {
  aerial: { low: 3.0, mid: 3.8, high: 6.5 },
  swimming: { low: 4.8, mid: 5.8, high: 9.5 },
  strength: { low: 3.5, mid: 5.0, high: 6.0 },
  dance: { low: 3.0, mid: 5.0, high: 7.3 },
  fitness: { low: 4.8, mid: 7.3, high: 8.0 },
  running: { low: 7.5, mid: 8.5, high: 9.3 },
  walking: { low: 2.3, mid: 3.8, high: 4.8 },
  cycling: { low: 6.8, mid: 8.0, high: 10.0 },
  yoga: { low: 2.3, mid: 2.8, high: 4.0 },
  stretching: { low: 2.3, mid: 2.3, high: 2.3 },
  cardio: { low: 4.0, mid: 5.0, high: 9.0 },
  team: { low: 3.0, mid: 7.0, high: 8.0 },
  other: { low: 3.0, mid: 4.5, high: 6.0 },
} as const satisfies Record<string, Record<Intensity, number>>

export type WorkoutType = keyof typeof MET

export const WORKOUT_LABEL: Record<WorkoutType, string> = {
  aerial: 'Воздушная гимнастика',
  swimming: 'Плавание',
  strength: 'Силовая',
  dance: 'Танцы',
  fitness: 'Фитнес',
  running: 'Бег',
  walking: 'Ходьба',
  cycling: 'Велосипед',
  yoga: 'Йога / пилатес',
  stretching: 'Растяжка',
  cardio: 'Кардиотренажёры',
  team: 'Командные игры',
  other: 'Другое',
}

export function ageOn(birthDate: string, date: string): number {
  const b = new Date(birthDate + 'T00:00:00Z')
  const d = new Date(date + 'T00:00:00Z')
  let age = d.getUTCFullYear() - b.getUTCFullYear()
  const beforeBirthday =
    d.getUTCMonth() < b.getUTCMonth() || (d.getUTCMonth() === b.getUTCMonth() && d.getUTCDate() < b.getUTCDate())
  if (beforeBirthday) age--
  return age
}

/** Основной обмен, Mifflin–St Jeor (1990). */
export function bmr(p: Profile, date: string): number {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * ageOn(p.birthDate, date)
  return p.sex === 'm' ? base + 5 : base - 161
}

/** Надбавка тренировки: (MET − 1) × вес × часы. */
export function workoutKcal(w: Workout, weightKg: number): number {
  return (MET[w.type][w.intensity] - 1) * weightKg * (w.durationMin / 60)
}

export interface NormResult {
  kcal: number
  /** Поддержание без поправки цели (для расшифровки профицита). */
  maintenance: number
  bmr: number
  params: {
    version: number
    profile: Profile
    workouts: Workout[]
  }
}

export function dayNorm(p: Profile, workouts: Workout[], date: string): NormResult {
  const o = bmr(p, date)
  const life = o * ACTIVITY_FACTOR[p.activity]
  const train = workouts.reduce((s, w) => s + workoutKcal(w, p.weightKg), 0)
  const base = Math.max(life + GOAL_ADJ[p.goal], o) // нижняя граница — ОО
  return {
    kcal: Math.round(base + train),
    maintenance: Math.round(life + train),
    bmr: Math.round(o),
    params: { version: NORM_FORMULA_VERSION, profile: p, workouts },
  }
}

export type DayStatus = 'surplus' | 'ok' | 'deficit'
export const STATUS_CORRIDOR = 200

/** Статус дня относительно нормы (БП-6). */
export function dayStatus(eaten: number, norm: number): DayStatus {
  const d = eaten - norm
  if (Math.abs(d) <= STATUS_CORRIDOR) return 'ok'
  return d > 0 ? 'surplus' : 'deficit'
}
