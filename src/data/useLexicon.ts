// Словарь для разбора: системный (встроен в сборку) + личные продукты и списки пользователя.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { DICTIONARY } from '../dictionary'
import { makeLexicon } from '../domain/types'
import type { Lexicon, UserFood, UserList } from '../domain/types'
import { loadUserFoods } from './diary'
import { loadLists } from './lists'
import { humanError } from './auth'

export interface LexiconState {
  lex: Lexicon
  lists: UserList[]
  foods: UserFood[]
  ready: boolean
  error: string | null
  reload: () => void
  /** Добавить или заменить личный продукт без перезагрузки. */
  putFood: (f: UserFood) => void
  dropFood: (id: string) => void
}

export function useLexicon(userId: string | undefined): LexiconState {
  const [foods, setFoods] = useState<UserFood[]>([])
  const [lists, setLists] = useState<UserList[]>([])
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lex = useMemo(() => makeLexicon(DICTIONARY, foods), [foods])

  const reload = useCallback(() => {
    if (!userId) return
    Promise.all([loadUserFoods(), loadLists()])
      .then(([f, l]) => {
        setFoods(f)
        setLists(l)
        setError(null)
        setReady(true)
      })
      .catch((e) => {
        // Без личных данных разбор всё равно работает по системному словарю.
        setError(humanError(e))
        setReady(true)
      })
  }, [userId])

  useEffect(reload, [reload])

  const putFood = useCallback((f: UserFood) => setFoods((prev) => [...prev.filter((x) => x.id !== f.id), f]), [])
  const dropFood = useCallback((id: string) => setFoods((prev) => prev.filter((x) => x.id !== id)), [])
  return { lex, lists, foods, ready, error, reload, putFood, dropFood }
}
