// Вход и сессия (FR-01). Регистрации в приложении нет: аккаунт владельца создаётся в панели Supabase.
import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

export function useSession(): { session: Session | null; loading: boolean } {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  return { session, loading }
}

/** Понятные сообщения вместо технических (БП-7: без давления, по-русски). */
export function humanError(e: unknown): string {
  // Ошибки Supabase (PostgrestError) — не Error, но с полем message.
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  if (/user_foods_name/i.test(msg)) return 'Продукт или блюдо с таким названием у вас уже есть. Выберите другое название или исправьте существующее в «Мои продукты и блюда».'
  if (/meals_one_main_per_day|duplicate key/i.test(msg)) return 'Этот приём пищи за день уже записан. Откройте его из списка и допишите.'
  if (/invalid login credentials/i.test(msg)) return 'Неверный email или пароль.'
  if (/email not confirmed/i.test(msg)) return 'Почта не подтверждена. Подтвердите её в панели Supabase.'
  if (/failed to fetch|network/i.test(msg)) return 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.'
  if (/permission denied/i.test(msg)) return 'Нет доступа к данным. Проверьте, что миграции 001–002 выполнены.'
  return msg
}

export async function signIn(email: string, password: string) {
  if (!supabase) throw new Error('Supabase не настроен')
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw error
}

export async function signOut() {
  await supabase?.auth.signOut()
  // Личные данные на устройстве (кэш профиля, черновики) после выхода не нужны.
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('hp:')).forEach((k) => localStorage.removeItem(k))
  } catch {
    /* нет хранилища */
  }
}
