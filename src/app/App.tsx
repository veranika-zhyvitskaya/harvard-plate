import { useRoute } from './router'
import { TodayScreen } from '../screens/Today'
import { StatsScreen } from '../screens/Stats'
import { ProfileScreen } from '../screens/Profile'
import { isConfigured } from '../data/supabase'

const TABS = [
  { href: '#/today', path: '/today', label: 'Сегодня', icon: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /></> },
  { href: '#/stats', path: '/stats', label: 'Статистика', icon: <path d="M5 19V11M12 19V5M19 19v-6" /> },
  { href: '#/profile', path: '/profile', label: 'Профиль', icon: <><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" /></> },
]

export function App() {
  const route = useRoute()
  const screen = route.startsWith('/stats') ? <StatsScreen /> : route.startsWith('/profile') ? <ProfileScreen /> : <TodayScreen />

  return (
    <div className="app">
      {!isConfigured && (
        <div role="alert" className="card" style={{ margin: 16, background: '#fbeee2' }}>
          Не заданы адрес и ключ Supabase. Добавьте секреты VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY в настройках репозитория.
        </div>
      )}
      {screen}
      <nav className="tabbar" aria-label="Основная навигация">
        {TABS.map((t) => (
          <a key={t.path} href={t.href} aria-current={route.startsWith(t.path) ? 'page' : undefined}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{t.icon}</svg>
            {t.label}
          </a>
        ))}
      </nav>
    </div>
  )
}
