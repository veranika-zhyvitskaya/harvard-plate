// Вход (FR-01). Регистрации нет — аккаунт создаётся в панели Supabase (задача 3.1).
import { useState } from 'react'
import { humanError, signIn } from '../data/auth'
import { ErrorBox, Field } from '../components/ui'

export function LoginScreen() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(email, password)
    } catch (err) {
      setError(humanError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="screen" style={{ justifyContent: 'center' }}>
      <h1 style={{ fontSize: 28 }}>Гарвард Плэйт</h1>
      <p className="muted" style={{ marginTop: 0 }}>Дневник сбалансированного питания</p>
      <form className="card stack" onSubmit={submit}>
        <Field label="Email">
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Пароль">
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <ErrorBox error={error} />
        <button className="primary" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
      </form>
    </main>
  )
}
