// Проверка словаря (задача 1.1): схема, ссылки состава, дубли синонимов, арифметика калорий.
// Запуск: npm run dict:check
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { GROUPS } from '../src/domain/types'
import type { DictEntry } from '../src/domain/types'
import { stemWords } from '../src/domain/text'

const DIR = join(import.meta.dirname, '..', 'dictionary')
const FLAGS = new Set(['sweet', 'healthy_fat', 'processed', 'alcohol', 'fried'])
const errors: string[] = []
const warnings: string[] = []

const entries: DictEntry[] = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .flatMap((f) => JSON.parse(readFileSync(join(DIR, f), 'utf-8')) as DictEntry[])

const byId = new Map<string, DictEntry>()
for (const e of entries) {
  const at = `«${e.name ?? '?'}» (${e.id ?? 'без id'})`
  if (!e.id || !/^[a-z0-9_]+$/.test(e.id)) errors.push(`${at}: id должен быть латиницей в нижнем регистре`)
  if (byId.has(e.id)) errors.push(`${at}: повтор id`)
  byId.set(e.id, e)
  if (!e.name) errors.push(`${at}: нет name`)
  if (!Array.isArray(e.synonyms)) errors.push(`${at}: synonyms должен быть списком`)
  for (const f of e.flags ?? []) if (!FLAGS.has(f)) errors.push(`${at}: неизвестный флаг ${f}`)

  if (e.kind === 'drink') {
    if (typeof e.kcal_100ml !== 'number') errors.push(`${at}: у напитка нет kcal_100ml`)
    continue
  }
  if (e.ambiguous) continue
  if (e.kind === 'product' && !GROUPS.includes(e.group!)) errors.push(`${at}: неверная группа ${e.group}`)
  if (e.kind === 'dish' && !e.composition?.length && !e.group) errors.push(`${at}: у блюда нет ни состава, ни группы`)
  // 0 — масла, соусы, сахар: калории есть, места на тарелке нет.
  if (typeof e.plate_share !== 'number' || e.plate_share < 0 || e.plate_share > 1)
    errors.push(`${at}: plate_share должен быть в [0; 1]`)
  if (typeof e.kcal_portion !== 'number' || e.kcal_portion < 0) errors.push(`${at}: нет kcal_portion`)
  if (e.kcal_100g != null && e.portion_g != null && e.kcal_portion != null) {
    const expected = (e.kcal_100g * e.portion_g) / 100
    if (Math.abs(expected - e.kcal_portion) > Math.max(2, expected * 0.02))
      errors.push(`${at}: kcal_portion ${e.kcal_portion} ≠ kcal_100g × portion_g / 100 = ${expected.toFixed(1)}`)
  }
  if (!e.confidence) warnings.push(`${at}: не указан уровень уверенности`)
}

for (const e of entries) {
  if (!e.composition) continue
  const sum = e.composition.reduce((s, p) => s + p.share, 0)
  if (Math.abs(sum - 1) > 0.01) errors.push(`«${e.name}»: доли состава в сумме ${sum.toFixed(2)}, а не 1`)
  for (const p of e.composition) if (!byId.has(p.id)) errors.push(`«${e.name}»: в составе неизвестный id ${p.id}`)
}

// Дубли синонимов после нормализации: одно слово не должно вести к двум записям.
const seen = new Map<string, string>()
for (const e of entries) {
  for (const n of [e.name, ...e.synonyms]) {
    // Напитки разбираются отдельно от еды, поэтому «молоко»-напиток и «молоко»-продукт не конфликтуют.
    const key = (e.kind === 'drink' ? 'drink:' : 'food:') + stemWords(n).join(' ')
    const prev = seen.get(key)
    if (prev && prev !== e.id) errors.push(`синоним «${n}» ведёт и к ${prev}, и к ${e.id}`)
    seen.set(key, e.id)
  }
}

const low = entries.filter((e) => e.confidence === 'low').length
console.log(`Словарь: ${entries.length} записей (низкая уверенность: ${low}).`)
for (const w of warnings) console.warn('⚠ ' + w)
if (errors.length) {
  for (const e of errors) console.error('✗ ' + e)
  console.error(`Ошибок: ${errors.length}`)
  process.exit(1)
}
console.log('✓ Ошибок нет.')
