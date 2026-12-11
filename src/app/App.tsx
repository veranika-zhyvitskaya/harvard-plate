import { useEffect, useState } from 'react'
import { splitRoute, useRoute } from './router'
import { TodayScreen } from '../screens/Today'
import { StatsScreen } from '../screens/Stats'
import { ProfileScreen } from '../screens/Profile'
import { LoginScreen } from '../screens/Login'
import { OnboardingScreen } from '../screens/Onboarding'
import { ListsScreen } from '../screens/Lists'
import { AboutScreen } from '../screens/About'
import { MealEntryScreen } from '../screens/MealEntry'
import { useLexicon } from '../data/useLexicon'
import { isConfigured } from '../data/supabase'
import { humanError, useSession } from '../data/auth'
import { loadProfile } from '../data/profile'
import type { ProfileRow } from '../data/profile'

const TABS = [
  { href: '#/today', path: '/today', label: 'Сегодня', icon: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /></> },
  { href: '#/stats', path: '/stats', label: 'Статистика', icon: <path d="M5 19V11M12 19V5M19 19v-6" /> },
  { href: '#/profile', path: '/profile', label: 'Профиль', icon: <><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" /></> },
]

export function App() {
  const route = useRoute()
  const { session, loading } = useSession()
  const [profile, setProfile] = useState<ProfileRow | null>(null)
  const [error, setError] = useState<string | null>(null)
  const lexicon = useLexicon(profile?.onboarding_done ? session?.user.id : undefined)

  useEffect(() => {
    setProfile(null)
    if (!session) return
    const cacheKey = `hp:profile:${session.user.id}`
    // Профиль кэшируется на устройстве: без сети приложение открывается, а ввод сохраняется черновиком.
    let cached: ProfileRow | null = null
    try { cached = JSON.parse(localStorage.getItem(cacheKey) ?? 'null') } catch { cached = null }
    if (cached) setProfile(cached)
    loadProfile()
      .then((p) => {
        setProfile(p)
        try { localStorage.setItem(cacheKey, JSON.stringify(p)) } catch { /* нет хранилища */ }
      })
      .catch((e) => { if (!cached) setError(humanError(e)) })
  }, [session?.user.id])

  if (!isConfigured) {
    return (
      <div className="app">
        <div role="alert" className="card" style={{ margin: 16, background: '#fbeee2' }}>
          Не заданы адрес и ключ Supabase. Добавьте секреты VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY в настройках репозитория.
        </div>
      </div>
    )
  }
  if (loading) return <div className="app"><main className="screen muted">Загружаем…</main></div>
  if (!session) return <div className="app"><LoginScreen /></div>
  if (error) return <div className="app"><main className="screen"><div role="alert" className="error">{error}</div></main></div>
  if (!profile) return <div className="app"><main className="screen muted">Загружаем профиль…</main></div>
  if (!profile.onboarding_done) return <div className="app"><OnboardingScreen profile={profile} onDone={setProfile} /></div>

  const { path, params } = splitRoute(route)
  let screen
  if (route.startsWith('/stats')) screen = <StatsScreen />
  else if (route.startsWith('/profile')) screen = <ProfileScreen profile={profile} onSaved={(p) => { setProfile(p); try { localStorage.setItem(`hp:profile:${session.user.id}`, JSON.stringify(p)) } catch { /* нет хранилища */ } }} />
  else if (route.startsWith('/lists')) screen = <ListsScreen />
  else if (route.startsWith('/about')) screen = <AboutScreen />
  else if (route.startsWith('/my-foods'))
    screen = (
      <main className="screen">
        <div className="row"><a href="#/profile" aria-label="Назад" className="back">‹</a><h1>Мои продукты и блюда</h1></div>
        <section className="card muted">Появится в задаче 4.3.</section>
      </main>
    )
  else if (path === '/meal')
    screen = <MealEntryScreen key={route} lexicon={lexicon} date={params.get('date') ?? undefined} type={params.get('type') ?? undefined} id={params.get('id') ?? undefined} />
  else screen = <TodayScreen key={route} profile={profile} lexicon={lexicon} date={params.get('date') ?? undefined} />

  const tab = ['/lists', '/about', '/my-foods'].some((p) => route.startsWith(p)) ? '/profile' : path === '/meal' ? '/today' : route
  return (
    <div className="app">
      {screen}
      <nav className="tabbar" aria-label="Основная навигация">
        {TABS.map((t) => (
          <a key={t.path} href={t.href} aria-current={tab.startsWith(t.path) ? 'page' : undefined}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{t.icon}</svg>
            {t.label}
          </a>
        ))}
      </nav>
    </div>
  )
}
