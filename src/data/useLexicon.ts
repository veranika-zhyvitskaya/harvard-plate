// Словарь для разбора: системный (встроен в сборку) + личные продукты и списки пользователя.
import { useCallback, useEffect, useState } from 'react'
import { DICTIONARY } from '../dictionary'
import { makeLexicon } from '../domain/types'
import type { Lexicon, UserList } from '../domain/types'
import { loadUserFoods } from './diary'
import { loadLists } from './lists'
import { humanError } from './auth'

export interface LexiconState {
  lex: Lexicon
  lists: UserList[]
  ready: boolean
  error: string | null
  reload: () => void
}

const BASE = makeLexicon(DICTIONARY)

export function useLexicon(userId: string | undefined): LexiconState {
  const [lex, setLex] = useState<Lexicon>(BASE)
  const [lists, setLists] = useState<UserList[]>([])
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => {
    if (!userId) return
    Promise.all([loadUserFoods(), loadLists()])
      .then(([foods, l]) => {
        setLex(makeLexicon(DICTIONARY, foods))
        setLists(l)
        setReady(true)
      })
      .catch((e) => {
        // Без личных данных разбор всё равно работает по системному словарю.
        setError(humanError(e))
        setReady(true)
      })
  }, [userId])

  useEffect(reload, [reload])
  return { lex, lists, ready, error, reload }
}
