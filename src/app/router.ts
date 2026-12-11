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

/** «/meal?date=2026-12-11&type=lunch» → путь и параметры. */
export function splitRoute(route: string): { path: string; params: URLSearchParams } {
  const i = route.indexOf('?')
  return i < 0 ? { path: route, params: new URLSearchParams() } : { path: route.slice(0, i), params: new URLSearchParams(route.slice(i + 1)) }
}

export function go(hash: string) {
  window.location.hash = hash
}
