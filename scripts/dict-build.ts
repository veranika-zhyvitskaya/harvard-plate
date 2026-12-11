// Сборка словаря (задача 1.2): dictionary/src/*.csv → dictionary/dictionary.json.
// Калорийность продуктов — USDA FoodData Central, SR Legacy (CC0), по fdc_id.
// Калорийность блюд — расчёт по рецепту (доли по массе). Запуск: npm run dict:build
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CompositionPart, DictEntry, Flag, Group } from '../src/domain/types'

const ROOT = join(import.meta.dirname, '..')
const SRC = join(ROOT, 'dictionary', 'src')
const FDC_SOURCE = 'USDA FoodData Central, SR Legacy'

/** Простой разбор CSV: запятые, кавычки, удвоенные кавычки внутри. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c !== '')) rows.push(row)
  const [head, ...body] = rows
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])))
}

const read = (name: string) => parseCsv(readFileSync(join(SRC, name), 'utf-8'))
const list = (s: string) => s.split(';').map((x) => x.trim()).filter(Boolean)
const num = (s: string) => (s === '' ? undefined : Number(s))
const round1 = (x: number) => Math.round(x * 10) / 10

interface FdcItem { fdc_id: number; description: string; kcal_100g: number | null }
const fdc = new Map<number, FdcItem>(
  (JSON.parse(readFileSync(join(ROOT, 'data', 'fdc', 'sr_legacy_index.json'), 'utf-8')) as FdcItem[]).map((r) => [r.fdc_id, r]),
)

const errors: string[] = []
const out: DictEntry[] = []
/** Для расчёта блюд: ккал на 100 г и «плотность тарелки» (доля тарелки на 1 г). */
const kcal100 = new Map<string, number>()
const plateDensity = new Map<string, number>()
const groupOf = new Map<string, Group | undefined>()

function fdcKcal(id: string, at: string): number {
  const item = fdc.get(Number(id))
  if (!item) { errors.push(`${at}: fdc_id ${id} не найден в индексе`); return 0 }
  if (item.kcal_100g == null) { errors.push(`${at}: у fdc_id ${id} нет калорийности`); return 0 }
  return item.kcal_100g
}

// ── Продукты ──
for (const r of read('products.csv')) {
  const at = `products.csv: ${r.id}`
  const k = fdcKcal(r.fdc_id, at)
  const piece = num(r.piece_g)
  const grams = piece ?? num(r.portion_g)
  if (!grams) { errors.push(`${at}: нет ни portion_g, ни piece_g`); continue }
  const share = Number(r.plate_share)
  kcal100.set(r.id, k)
  plateDensity.set(r.id, share / grams)
  groupOf.set(r.id, r.group as Group)
  out.push({
    id: r.id,
    name: r.name,
    synonyms: list(r.synonyms),
    kind: 'product',
    group: r.group as Group,
    plate_share: share,
    portion_g: grams,
    kcal_100g: round1(k),
    kcal_portion: Math.round((k * grams) / 100),
    ...(piece ? { countable: true } : {}),
    flags: list(r.flags) as Flag[],
    recommendable: r.recommendable === '1',
    confidence: conf(r.confidence),
    source: `${FDC_SOURCE}, FDC ID ${r.fdc_id}`,
  })
}

// ── Напитки (нужны раньше блюд: вода входит в супы) ──
for (const r of read('drinks.csv')) {
  const at = `drinks.csv: ${r.id}`
  const manual = num(r.kcal_100ml)
  const k = manual ?? fdcKcal(r.fdc_id, at)
  kcal100.set(r.id, k) // плотность ≈ 1 г/мл ⚠️
  plateDensity.set(r.id, 0)
  out.push({
    id: r.id,
    name: r.name,
    synonyms: list(r.synonyms),
    kind: 'drink',
    kcal_100ml: round1(k),
    flags: list(r.flags) as Flag[],
    confidence: conf(r.confidence),
    source: manual != null ? 'оценка по типичному рецепту (без внешнего источника)' : `${FDC_SOURCE}, FDC ID ${r.fdc_id}`,
  })
}

// ── Блюда: в порядке файла, блюдо может ссылаться на блюдо выше ──
for (const r of read('dishes.csv')) {
  const at = `dishes.csv: ${r.id}`
  const base = { id: r.id, name: r.name, synonyms: list(r.synonyms), kind: 'dish' as const, confidence: conf(r.confidence) }
  if (list(r.flags).includes('ambiguous')) {
    out.push({ ...base, ambiguous: true, source: 'требует уточнения (БП-4б)' })
    continue
  }
  const recipe = list(r.recipe).map((p) => {
    const [id, share] = p.split(':')
    return { id: id.trim(), share: Number(share) }
  })
  const sum = recipe.reduce((s, p) => s + p.share, 0)
  if (Math.abs(sum - 1) > 0.01) errors.push(`${at}: доли рецепта в сумме ${sum.toFixed(2)}`)
  let k = 0
  for (const p of recipe) {
    if (!kcal100.has(p.id)) errors.push(`${at}: в рецепте неизвестный id ${p.id} (или он ниже по файлу)`)
    k += p.share * (kcal100.get(p.id) ?? 0)
  }
  // Состав для тарелки: вес ингредиента × его «плотность тарелки». Масло, соль, вода в тарелку не идут.
  const weights = recipe.map((p) => ({ id: p.id, w: p.share * (plateDensity.get(p.id) ?? 0) }))
  const total = weights.reduce((s, x) => s + x.w, 0)
  const composition: CompositionPart[] = total > 0
    ? weights.filter((x) => x.w > 0).map((x) => ({ id: x.id, share: Math.round((x.w / total) * 1000) / 1000 }))
    : []
  fixRounding(composition)
  const piece = num(r.piece_g)
  const grams = piece ?? num(r.portion_g)
  if (!grams) { errors.push(`${at}: нет ни portion_g, ни piece_g`); continue }
  const share = Number(r.plate_share)
  kcal100.set(r.id, k)
  plateDensity.set(r.id, share / grams)
  out.push({
    ...base,
    plate_share: share,
    portion_g: grams,
    kcal_100g: round1(k),
    kcal_portion: Math.round((k * grams) / 100),
    ...(piece ? { countable: true } : {}),
    composition,
    flags: list(r.flags) as Flag[],
    recommendable: r.recommendable === '1',
    source: `расчёт по рецепту; калорийность ингредиентов — ${FDC_SOURCE}`,
  })
}

function conf(c: string): DictEntry['confidence'] {
  return c === 'h' ? 'high' : c === 'l' ? 'low' : 'medium'
}

/** Доли после округления в сумме ровно 1: остаток — самой большой доле. */
function fixRounding(parts: CompositionPart[]) {
  if (!parts.length) return
  const diff = 1 - parts.reduce((s, p) => s + p.share, 0)
  const max = parts.reduce((a, b) => (b.share > a.share ? b : a))
  max.share = Math.round((max.share + diff) * 1000) / 1000
}

if (errors.length) {
  for (const e of errors) console.error('✗ ' + e)
  process.exit(1)
}
writeFileSync(join(ROOT, 'dictionary', 'dictionary.json'), JSON.stringify(out, null, 2) + '\n')
const by = (k: DictEntry['kind']) => out.filter((e) => e.kind === k).length
console.log(`✓ Собрано: продуктов ${by('product')}, блюд ${by('dish')}, напитков ${by('drink')}.`)
