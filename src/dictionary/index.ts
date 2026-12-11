// Словарь собирается в приложение при сборке (tech-spec, раздел 1): разбор работает без сети.
import type { DictEntry } from '../domain/types'

const files = import.meta.glob<DictEntry[]>('../../dictionary/*.json', { eager: true, import: 'default' })

export const DICTIONARY: DictEntry[] = Object.values(files).flat()
