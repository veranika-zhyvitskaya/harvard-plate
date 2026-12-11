// Формы «Обо мне» и «Цели» — общие для онбординга и экрана профиля (FR-02..04).
import type { ProfileRow } from '../data/profile'
import type { ExtraGoal } from '../domain/recommend'
import { Chip, Field, Segmented } from './ui'

export type Draft = ProfileRow

const num = (v: string): number | null => {
  const n = Number(v.replace(',', '.'))
  return v.trim() === '' || Number.isNaN(n) ? null : n
}

export function AboutMeForm(props: { value: Draft; onChange: (d: Draft) => void }) {
  const v = props.value
  const set = (patch: Partial<Draft>) => props.onChange({ ...v, ...patch })
  return (
    <div className="stack">
      <div className="grid2">
        <Field label="Пол">
          <select value={v.sex ?? ''} onChange={(e) => set({ sex: (e.target.value || null) as Draft['sex'] })}>
            <option value="">—</option>
            <option value="f">Женский</option>
            <option value="m">Мужской</option>
          </select>
        </Field>
        <Field label="Дата рождения">
          <input type="date" value={v.birth_date ?? ''} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set({ birth_date: e.target.value || null })} />
        </Field>
        <Field label="Рост, см">
          <input inputMode="numeric" value={v.height_cm ?? ''} onChange={(e) => set({ height_cm: num(e.target.value) })} />
        </Field>
        <Field label="Вес, кг">
          <input inputMode="decimal" value={v.weight_kg ?? ''} onChange={(e) => set({ weight_kg: num(e.target.value) })} />
        </Field>
      </div>
      <div className="muted">Активность в обычной жизни, без тренировок</div>
      <Segmented
        label="Активность"
        value={v.activity}
        onChange={(activity) => set({ activity })}
        options={[
          { value: 'low', label: 'Сижу' },
          { value: 'mid', label: 'Часть дня на ногах' },
          { value: 'high', label: 'Весь день в движении' },
        ]}
      />
    </div>
  )
}

const EXTRA: { value: ExtraGoal; label: string }[] = [
  { value: 'less_sweet', label: 'Снизить сладкое' },
  { value: 'more_fats', label: 'Больше полезных жиров' },
  { value: 'more_veg', label: 'Больше овощей' },
]

export function GoalsForm(props: { value: Draft; onChange: (d: Draft) => void }) {
  const v = props.value
  const toggle = (g: ExtraGoal) =>
    props.onChange({ ...v, extra_goals: v.extra_goals.includes(g) ? v.extra_goals.filter((x) => x !== g) : [...v.extra_goals, g] })
  return (
    <div className="stack">
      <Segmented
        label="Основная цель"
        value={v.goal}
        onChange={(goal) => props.onChange({ ...v, goal })}
        options={[
          { value: 'gain', label: 'Набрать' },
          { value: 'keep', label: 'Поддерживать' },
          { value: 'lose', label: 'Сбросить' },
        ]}
      />
      <div className="chips">
        {EXTRA.map((e) => (
          <Chip key={e.value} pressed={v.extra_goals.includes(e.value)} onClick={() => toggle(e.value)}>
            {e.label}
          </Chip>
        ))}
      </div>
    </div>
  )
}
