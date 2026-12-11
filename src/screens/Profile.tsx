// Профиль и цели по макету (FR-02..05). Норма — примерная, без тренировок.
import { useEffect, useState } from 'react'
import { saveProfile, toDomainProfile } from '../data/profile'
import type { ProfileRow } from '../data/profile'
import { humanError, signOut } from '../data/auth'
import { pendingDrafts } from '../data/draft'

/** Перед выходом предупредить о несохранённом вводе: при выходе он удаляется с устройства. */
function confirmSignOut() {
  const drafts = pendingDrafts()
  if (drafts.length && !window.confirm(`Есть несохранённый ввод: ${drafts.join('; ')}. При выходе он удалится. Выйти?`)) return
  signOut()
}
import { dayNorm } from '../domain/norm'
import { AboutMeForm, GoalsForm } from '../components/ProfileForms'
import { ErrorBox } from '../components/ui'

const today = () => new Date().toISOString().slice(0, 10)

export function ProfileScreen(props: { profile: ProfileRow; onSaved: (p: ProfileRow) => void }) {
  const [draft, setDraft] = useState(props.profile)
  const [saved, setSaved] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => setDraft(props.profile), [props.profile])

  const change = (d: ProfileRow) => {
    setDraft(d)
    setSaved(false)
  }
  const p = toDomainProfile(draft)
  const norm = p ? dayNorm(p, [], today()).kcal : null

  async function save() {
    setBusy(true)
    setError(null)
    try {
      const { onboarding_done: _o, disclaimer_accepted_at: _d, ...rest } = draft
      void _o
      void _d
      await saveProfile(rest)
      props.onSaved(draft)
      setSaved(true)
    } catch (e) {
      setError(humanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="screen">
      <h1>Профиль и цели</h1>
      <section className="card stack">
        <h2>Обо мне</h2>
        <AboutMeForm value={draft} onChange={change} />
      </section>
      <section className="card stack">
        <h2>Цели</h2>
        <GoalsForm value={draft} onChange={change} />
        <div className="note">
          {norm != null ? (
            <>Норма без тренировок <strong>≈ {norm.toLocaleString('ru-RU')} ккал</strong> — примерная оценка.</>
          ) : (
            <>Заполните все поля «Обо мне» и цель, чтобы увидеть примерную норму.</>
          )}
        </div>
      </section>
      <ErrorBox error={error} />
      {!saved && (
        <button className="primary" disabled={busy} onClick={save}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
      )}
      <nav className="card links" aria-label="Мои данные">
        <a href="#/lists">Мои списки продуктов <span>›</span></a>
        <a href="#/my-foods">Мои продукты и блюда <span>›</span></a>
        <a href="#/about">О приложении и источниках <span>›</span></a>
      </nav>
      <button className="secondary" onClick={confirmSignOut}>Выйти</button>
    </main>
  )
}
