// Экран «Сегодня» (задача 4.1; FR-40–42): тарелка дня, калории и норма, метки, приёмы пищи, «+».
import { useEffect, useState } from 'react'
import type { ProfileRow } from '../data/profile'
import { toDomainProfile } from '../data/profile'
import { ensureNorm, loadDay } from '../data/diary'
import type { DayData, NormRow } from '../data/diary'
import { humanError } from '../data/auth'
import type { LexiconState } from '../data/useLexicon'
import { MAIN_MEALS } from '../domain/types'
import type { MealType } from '../domain/types'
import { addDays, dateLabel, dayTitle, dayView, defaultMealType, MEAL_LABEL, mealSummary, todayISO } from '../domain/day'
import { waterGlasses } from '../domain/calories'
import { WORKOUT_LABEL } from '../domain/norm'
import { PlateDonut, PlateLegend } from '../components/PlateDonut'
import { ErrorBox } from '../components/ui'

const DURATION: Record<number, string> = { 30: '30 мин', 60: '1 ч', 90: '1,5 ч', 120: '2 ч' }
const INTENSITY: Record<string, string> = { low: 'лёгкая', mid: 'средняя', high: 'высокая' }

export function mealHref(date: string, opts: { type?: MealType; id?: string }) {
  const p = new URLSearchParams({ date })
  if (opts.id) p.set('id', opts.id)
  if (opts.type) p.set('type', opts.type)
  return `#/meal?${p}`
}

export function TodayScreen(props: { profile: ProfileRow; lexicon: LexiconState; date?: string }) {
  const today = todayISO()
  const date = props.date && /^\d{4}-\d{2}-\d{2}$/.test(props.date) && props.date <= today ? props.date : today
  const { lex, lists, ready } = props.lexicon
  const [day, setDay] = useState<DayData | null>(null)
  const [norm, setNorm] = useState<NormRow | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!ready) return
    let alive = true
    setDay(null)
    setError(null)
    const profile = toDomainProfile(props.profile)
    loadDay(date, lex, lists)
      .then(async (d) => {
        if (!alive) return
        setDay(d)
        if (profile) {
          const n = await ensureNorm(d, profile)
          if (alive) setNorm(n)
        }
      })
      .catch((e) => alive && setError(humanError(e)))
    return () => {
      alive = false
    }
  }, [date, ready, lex, lists, props.profile])

  const view = day ? dayView(day.meals, day.drinks, lex) : null
  const water = day ? waterGlasses(day.drinks) : 0
  const percent = view && norm ? Math.min(100, (view.kcal / norm.kcal) * 100) : 0
  const addType = date === today ? defaultMealType(new Date().getHours()) : nextMissing(day)

  return (
    <main className="screen today">
      <header className="day-header">
        <a className="icon-btn" href={`#/today?date=${addDays(date, -1)}`} aria-label="Предыдущий день">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </a>
        <div className="day-title">
          <h1>{dayTitle(date, today)}</h1>
          <div className="muted">{dateLabel(date)}</div>
        </div>
        {date < today ? (
          <a className="icon-btn" href={`#/today?date=${addDays(date, 1)}`} aria-label="Следующий день">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </a>
        ) : (
          <span className="icon-btn" aria-hidden="true" />
        )}
      </header>

      <ErrorBox error={error} />
      {!day && !error && <div className="muted">Загружаем день…</div>}

      {day && view && (
        <>
          <section className="card plate-card" aria-label="Тарелка дня">
            <PlateDonut dist={view.plate.dist} deviation={view.plate.deviation} />
            <PlateLegend dist={view.plate.dist} empty={view.plate.deviation == null} />
          </section>

          <section className="card stack-sm" aria-label="Калории дня">
            <div className="kcal-line">
              <span className="muted">Калории</span>
              <span>
                <strong className="kcal-big">{view.kcal.toLocaleString('ru-RU')}</strong>
                {norm ? <> из ~{norm.kcal.toLocaleString('ru-RU')} ккал</> : ' ккал'}
              </span>
            </div>
            {norm && (
              <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={norm.kcal} aria-valuenow={view.kcal} aria-label="Калории от нормы">
                <div style={{ width: `${percent}%` }} />
              </div>
            )}
            {view.lessAccurate && <div className="muted">Часть калорий оценена по составу — менее точно.</div>}
            <div className="tags">
              {day.workouts.map((w, i) => (
                <span key={i} className="tag tag-green">{WORKOUT_LABEL[w.type]} · {DURATION[w.durationMin] ?? `${w.durationMin} мин`} · {INTENSITY[w.intensity]}</span>
              ))}
              {view.mealsCount > 0 && <span className="tag tag-yellow">Полезные жиры: {view.hasHealthyFat ? 'есть' : 'нет'}</span>}
              {water > 0 && <span className="tag tag-blue">Вода: {formatGlasses(water)}</span>}
            </div>
          </section>

          <section className="card meals" aria-label="Приёмы пищи">
            {mealRows(day).map((r) =>
              r.meal ? (
                <a key={r.meal.id} className="meal-row" href={mealHref(date, { id: r.meal.id })}>
                  <span className="meal-type">{MEAL_LABEL[r.meal.type]}</span>
                  <span className="meal-text">{mealSummary(r.meal) || <span className="muted">пусто</span>}</span>
                </a>
              ) : (
                <a key={r.type} className="meal-row" href={mealHref(date, { type: r.type })}>
                  <span className="meal-type">{MEAL_LABEL[r.type]}</span>
                  <span className="meal-text faint">ещё не записан</span>
                </a>
              ),
            )}
          </section>
        </>
      )}

      <a className="fab" href={mealHref(date, { type: addType })} aria-label="Добавить приём пищи">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </a>
    </main>
  )
}

/** Завтрак, обед, перекусы, ужин; незаписанные основные — строкой «ещё не записан». */
function mealRows(day: DayData): ({ meal: DayData['meals'][number]; type?: undefined } | { meal?: undefined; type: MealType })[] {
  const rows: ({ meal: DayData['meals'][number]; type?: undefined } | { meal?: undefined; type: MealType })[] = []
  for (const t of ['breakfast', 'lunch', 'snack', 'dinner'] as MealType[]) {
    const ms = day.meals.filter((m) => m.type === t)
    if (ms.length) ms.forEach((m) => rows.push({ meal: m }))
    else if (t !== 'snack') rows.push({ type: t })
  }
  return rows
}

function nextMissing(day: DayData | null): MealType {
  return MAIN_MEALS.find((t) => !day?.meals.some((m) => m.type === t)) ?? 'snack'
}

function formatGlasses(n: number): string {
  const r = Math.round(n * 10) / 10
  const s = String(r).replace('.', ',')
  const k = Math.floor(r)
  if (r !== k) return `${s} стакана`
  if (k % 10 === 1 && k % 100 !== 11) return `${s} стакан`
  if ([2, 3, 4].includes(k % 10) && ![12, 13, 14].includes(k % 100)) return `${s} стакана`
  return `${s} стаканов`
}
