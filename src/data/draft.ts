// Черновик ввода в localStorage (задача 4.2, NFR «без сети»): текст не теряется при ошибке сети или закрытии вкладки.
import type { ParsedItem, Portion } from '../domain/types'

export interface Draft {
  text: string
  items: ParsedItem[]
  portion: Portion
  savedAt: string
}

const PREFIX = 'hp:draft:'
export const draftKey = (date: string, key: string) => `${PREFIX}${date}:${key}`

export function readDraft(key: string): Draft | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const d = JSON.parse(raw) as Draft
    return typeof d.text === 'string' && Array.isArray(d.items) ? d : null
  } catch {
    return null
  }
}

export function writeDraft(key: string, d: Omit<Draft, 'savedAt'>) {
  try {
    if (!d.text.trim() && !d.items.length) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify({ ...d, savedAt: new Date().toISOString() }))
  } catch {
    /* хранилище недоступно (приватный режим) — работаем без черновика */
  }
}

export function clearDraft(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    /* нет хранилища */
  }
}
