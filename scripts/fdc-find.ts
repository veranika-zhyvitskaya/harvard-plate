// Поиск по индексу FoodData Central (SR Legacy) для наполнения словаря (задача 1.2).
// Запуск: npm run fdc:find -- "buckwheat cooked"
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

interface FdcRow {
  fdc_id: number
  description: string
  category: string
  kcal_100g: number | null
  portions: { desc: string; g: number }[]
}

const rows: FdcRow[] = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'data', 'fdc', 'sr_legacy_index.json'), 'utf-8'))
const words = process.argv.slice(2).join(' ').toLowerCase().split(/\s+/).filter(Boolean)
const hits = rows.filter((r) => words.every((w) => r.description.toLowerCase().includes(w))).slice(0, 25)
for (const r of hits) {
  const p = r.portions.slice(0, 2).map((x) => `${x.desc}=${x.g}г`).join('; ')
  console.log(`${r.fdc_id}\t${r.kcal_100g} ккал/100г\t${r.description}${p ? `\t[${p}]` : ''}`)
}
if (!hits.length) console.log('Ничего не найдено.')
