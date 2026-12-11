// Онбординг: 3 пропускаемых шага + дисклеймер (FR-06, FR-07).
import { useState } from 'react'
import { saveProfile } from '../data/profile'
import type { ProfileRow } from '../data/profile'
import { addTerms, createList } from '../data/lists'
import { humanError } from '../data/auth'
import { AboutMeForm, GoalsForm } from '../components/ProfileForms'
import { ErrorBox, Field, MicButton } from '../components/ui'

export function OnboardingScreen(props: { profile: ProfileRow; onDone: (p: ProfileRow) => void }) {
  const [step, setStep] = useState(1)
  const [draft, setDraft] = useState<ProfileRow>(props.profile)
  const [listName, setListName] = useState('Акне')
  const [terms, setTerms] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function next(save: boolean) {
    setBusy(true)
    setError(null)
    try {
      if (step === 1) {
        const patch = { disclaimer_accepted_at: new Date().toISOString(), ...(save ? pickAbout(draft) : {}) }
        await saveProfile(patch)
      }
      if (step === 2 && save) await saveProfile({ goal: draft.goal, extra_goals: draft.extra_goals })
      if (step === 3) {
        if (save && listName.trim() && terms.trim()) {
          const id = await createList(listName)
          await addTerms(id, terms)
        }
        await saveProfile({ onboarding_done: true })
        props.onDone({ ...draft, onboarding_done: true })
        return
      }
      setStep(step + 1)
    } catch (e) {
      setError(humanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="screen">
      <div className="muted">Шаг {step} из 3</div>
      {step === 1 && (
        <>
          <h1>Обо мне</h1>
          <section className="card" style={{ background: 'var(--accent-soft)' }}>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}>
              Приложение даёт общие рекомендации по балансу питания и примерную оценку калорий. Оно не заменяет врача или диетолога.
            </p>
          </section>
          <p className="muted" style={{ margin: 0 }}>Нужно, чтобы рассчитать примерную норму калорий. Вес в дневнике не записывается.</p>
          <section className="card"><AboutMeForm value={draft} onChange={setDraft} /></section>
        </>
      )}
      {step === 2 && (
        <>
          <h1>Цели</h1>
          <p className="muted" style={{ margin: 0 }}>Без чисел и сроков — только направление.</p>
          <section className="card"><GoalsForm value={draft} onChange={setDraft} /></section>
        </>
      )}
      {step === 3 && (
        <>
          <h1>Мои списки продуктов</h1>
          <p className="muted" style={{ margin: 0 }}>
            Например, «Акне» или «Не люблю». Название списка будет видно рядом с продуктом, когда вы его запишете. На советы списки не влияют.
          </p>
          <section className="card stack">
            <Field label="Название списка">
              <input value={listName} onChange={(e) => setListName(e.target.value)} />
            </Field>
            <Field label="Продукты через запятую">
              <div className="row">
                <input value={terms} placeholder="молоко, шоколад" onChange={(e) => setTerms(e.target.value)} />
                <MicButton onText={(t) => setTerms(t)} />
              </div>
            </Field>
          </section>
        </>
      )}
      <ErrorBox error={error} />
      <div className="row" style={{ marginTop: 'auto' }}>
        <button className="secondary" disabled={busy} onClick={() => next(false)}>Пропустить</button>
        <button className="primary" style={{ flex: 1 }} disabled={busy} onClick={() => next(true)}>
          {step === 3 ? 'Готово' : 'Дальше'}
        </button>
      </div>
    </main>
  )
}

function pickAbout(d: ProfileRow): Partial<ProfileRow> {
  return { sex: d.sex, birth_date: d.birth_date, height_cm: d.height_cm, weight_kg: d.weight_kg, activity: d.activity }
}
