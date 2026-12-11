// Задачи 4.1–4.2: сводка дня, связь с таблицей meal_items, черновик, уточнения.
import { beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeLexicon } from '../src/domain/types'
import type { DictEntry, Meal } from '../src/domain/types'
import { parse } from '../src/domain/parser'
import {
  addDays, clarifyOptions, dayTitle, dayView, defaultMealType, itemGroupLabel, itemToRow, mealSummary, rowToItem, sortMeals,
} from '../src/domain/day'
import { clearDraft, draftKey, readDraft, writeDraft } from '../src/data/draft'

const DICT = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'dictionary', 'dictionary.json'), 'utf-8')) as DictEntry[]
const lex = makeLexicon(DICT)
const meal = (type: Meal['type'], text: string, portion: Meal['portion'] = 'm'): Meal => ({ type, portion, items: parse(text, { lexicon: lex }) })

describe('4.1 Сегодня: даты и сводка', () => {
  it('addDays переходит через месяц и год', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('заголовок: Сегодня / Вчера / день недели', () => {
    expect(dayTitle('2026-12-11', '2026-12-11')).toBe('Сегодня')
    expect(dayTitle('2026-12-10', '2026-12-11')).toBe('Вчера')
    expect(dayTitle('2026-12-07', '2026-12-11')).toBe('Понедельник')
  })
  it('приём пищи по умолчанию — по времени суток', () => {
    expect([8, 13, 17, 20].map(defaultMealType)).toEqual(['breakfast', 'lunch', 'snack', 'dinner'])
  })
  it('пустой день: отклонения нет, калорий 0', () => {
    const v = dayView([], [], lex)
    expect(v.plate.deviation).toBeNull()
    expect(v.kcal).toBe(0)
    expect(v.mealsCount).toBe(0)
  })
  it('FR-40: тарелка дня складывается из всех приёмов пищи', () => {
    const v = dayView([meal('breakfast', 'овсянка, банан'), meal('lunch', 'гречка, куриная грудка, огурец, помидор')], [], lex)
    expect(v.plate.deviation).not.toBeNull()
    expect(v.plate.dist.fruits).toBeGreaterThan(0)
    expect(v.plate.dist.vegetables).toBeGreaterThan(0)
    expect(v.kcal).toBeGreaterThan(500)
    expect(v.mealsCount).toBe(2)
  })
  it('метка «полезные жиры» — по флагу продукта', () => {
    expect(dayView([meal('snack', 'грецкие орехи')], [], lex).hasHealthyFat).toBe(true)
    expect(dayView([meal('snack', 'банан')], [], lex).hasHealthyFat).toBe(false)
  })
  it('порядок приёмов пищи: завтрак, обед, перекусы по времени, ужин', () => {
    const s = sortMeals([
      { type: 'dinner', createdAt: '3' }, { type: 'snack', createdAt: '2' }, { type: 'breakfast', createdAt: '9' }, { type: 'snack', createdAt: '1' },
    ] as { type: Meal['type']; createdAt: string }[])
    expect(s.map((m) => m.type + m.createdAt)).toEqual(['breakfast9', 'snack1', 'snack2', 'dinner3'])
  })
  it('строка приёма пищи: «Гречка, 3 котлеты»', () => {
    expect(mealSummary(meal('lunch', 'гречка, 3 котлеты'))).toBe('Гречка, 3 котлеты')
  })
})

describe('4.2 Ввод: сохранение и восстановление позиций', () => {
  it('позиция → строка meal_items → позиция без потерь', () => {
    const items = parse('2 яйца, салат, абракадабра', { lexicon: lex })
    items[0].portionOverride = 'l'
    const back = items.map((it, i) => rowToItem(itemToRow(it, i), lex))
    expect(back.map((b) => [b.refId, b.qty, b.portionOverride, b.needsClarification])).toEqual([
      ['egg', 2, 'l', undefined],
      ['salad', undefined, undefined, 'ambiguous'],
      [undefined, undefined, undefined, 'unknown'],
    ])
  })
  it('метки списков восстанавливаются при загрузке (FR-13)', () => {
    const row = itemToRow(parse('сыр', { lexicon: lex })[0], 0)
    const item = rowToItem(row, lex, [{ id: 'l1', name: 'Акне', terms: ['сыр', 'молоко'] }])
    expect(item.listLabels).toEqual(['Акне'])
  })
  it('БП-4б: «салат» предлагает варианты салатов, «суп» — супы', () => {
    const salads = clarifyOptions('salad', lex).map((o) => o.id)
    expect(salads).toContain('greek_salad')
    expect(salads).toContain('olivier')
    expect(salads).not.toContain('salad')
    expect(clarifyOptions('soup', lex).map((o) => o.id)).toContain('borscht')
  })
  it('подпись группы: продукт — его группа, смешанное блюдо — «блюдо: …»', () => {
    const [buckwheat, borscht] = parse('гречка, борщ', { lexicon: lex })
    expect(itemGroupLabel(buckwheat, lex).label).toBe('Цельнозерновые')
    expect(itemGroupLabel(borscht, lex).label).toMatch(/^блюдо: /)
  })
})

describe('4.2 Черновик в localStorage', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    ;(globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    }
  })
  it('пишется, читается и очищается; пустой ввод не хранится', () => {
    const k = draftKey('2026-12-11', 'lunch')
    writeDraft(k, { text: 'гречка', items: [], portion: 'm' })
    expect(readDraft(k)?.text).toBe('гречка')
    clearDraft(k)
    expect(readDraft(k)).toBeNull()
    writeDraft(k, { text: '  ', items: [], portion: 'm' })
    expect(readDraft(k)).toBeNull()
  })
  it('битый JSON не роняет экран', () => {
    localStorage.setItem('x', '{oops')
    expect(readDraft('x')).toBeNull()
  })
})
