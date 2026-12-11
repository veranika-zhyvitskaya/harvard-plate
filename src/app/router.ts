// Hash-роутинг: GitHub Pages не умеет отдавать SPA-маршруты (tech-spec, раздел 2).
import { useEffect, useState } from 'react'

export function currentRoute(): string {
  const h = window.location.hash.replace(/^#/, '')
  return h || '/today'
}

export function useRoute(): string {
  const [route, setRoute] = useState(currentRoute)
  useEffect(() => {
    const on = () => setRoute(currentRoute())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
