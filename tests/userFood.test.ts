// Задача 4.3: личные продукты и блюда — критерии приёмки FR-26, FR-29, FR-29а.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeLexicon } from '../src/domain/types'
import type { DictEntry, Meal, UserFood } from '../src/domain/types'
import { parse } from '../src/domain/parser'
import { buildRow, compositionFromText, emptyInput, parseKcal, toInput } from '../src/domain/userFood'
import { clarifyOptions, dayView, mealView } from '../src/domain/day'
import { mealKcal } from '../src/domain/calories'

const DICT = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'dictionary', 'dictionary.json'), 'utf-8')) as DictEntry[]
const base = makeLexicon(DICT)

function food(id: string, input: Partial<ReturnType<typeof emptyInput>>): UserFood {
  const { row, error } = buildRow({ ...emptyInput(), ...input }, base)
  if (!row) throw new Error(error)
  return { id, ...row, group: row.group ?? undefined, composition: row.composition ?? undefined }
}

const mySalad = food('u1', {
  name: 'Мой салат', kind: 'dish', compositionText: 'запечённая свёкла, руккола, творожный сыр, орехи, льняное масло', kcal: '350',
})
const lex = makeLexicon(DICT, [mySalad])
const meal = (text: string, portion: Meal['portion'] = 'm', l = lex): Meal => ({ type: 'lunch', portion, items: parse(text, { lexicon: l }) })

describe('4.3 FR-29: личное блюдо', () => {
  it('состав разбирается словарём, доли поровну', () => {
    expect(mySalad.composition!.map((p) => p.id)).toEqual(['beet', 'arugula', 'cream_cheese', 'nuts', 'flaxseed_oil'])
    expect(mySalad.composition!.every((p) => p.share === 0.2)).toBe(true)
  })
  it('«мой салат» распознаётся как личное блюдо', () => {
    const [it0] = parse('мой салат', { lexicon: lex })
    expect([it0.source, it0.refId, it0.needsClarification]).toEqual(['user', 'u1', undefined])
  })
  it('приёмка: овощи и белок на тарелке, масло места не занимает, «полезные жиры: есть»', () => {
    const v = dayView([meal('мой салат')], [], lex)
    expect(Math.round(v.plate.dist.vegetables)).toBe(50)
    expect(Math.round(v.plate.dist.protein)).toBe(50)
    expect(v.plate.dist.outside).toBe(0)
    expect(v.hasHealthyFat).toBe(true)
  })
  it('приёмка: в калории идёт 350 × множитель порции', () => {
    expect(mealKcal(meal('мой салат', 'm'), lex)).toEqual({ kcal: 350, lessAccurate: false })
    expect(mealKcal(meal('мой салат', 'l'), lex).kcal).toBe(525)
  })
  it('приёмка: без калорийности — оценка по составу, помечается «менее точно»', () => {
    const noKcal = food('u2', { name: 'мой салат', kind: 'dish', compositionText: 'свёкла, руккола, творожный сыр' })
    const k = mealKcal(meal('мой салат', 'm', makeLexicon(DICT, [noKcal])), makeLexicon(DICT, [noKcal]))
    expect(k.lessAccurate).toBe(true)
    expect(k.kcal).toBeGreaterThan(30)
  })
})

describe('4.3 FR-26: описать нераспознанное слово', () => {
  const cutlet = food('u3', { name: 'бабушкины котлеты', synonyms: 'котлеты бабушки', kind: 'product', group: 'protein', countable: true, kcal: '180', flags: ['processed'] })
  const l2 = makeLexicon(DICT, [cutlet])
  it('до описания слово неизвестно, после — распознаётся автоматически', () => {
    expect(parse('бабушкины котлеты', { lexicon: base })[0].source).not.toBe('user')
    expect(parse('2 бабушкины котлеты', { lexicon: l2 })[0]).toMatchObject({ source: 'user', refId: 'u3', qty: 2 })
  })
  it('штучный личный продукт: калории за штуку × количество, доля тарелки за штуку', () => {
    const m = meal('2 бабушкины котлеты', 'l', l2)
    expect(mealKcal(m, l2).kcal).toBe(360)
    expect(mealView(m, l2).plate.dist.protein).toBe(100)
  })
  it('продукт без калорийности — оценка по типичной порции группы', () => {
    const veg = food('u4', { name: 'стручки', kind: 'product', group: 'vegetables' })
    const l3 = makeLexicon(DICT, [veg])
    expect(mealKcal(meal('стручки', 'm', l3), l3)).toEqual({ kcal: 40, lessAccurate: true })
  })
})

describe('4.3 Проверки формы', () => {
  it('без названия, группы или состава — понятная ошибка', () => {
    expect(buildRow(emptyInput(), base).error).toMatch(/название/)
    expect(buildRow({ ...emptyInput('x') }, base).error).toMatch(/группу/)
    expect(buildRow({ ...emptyInput('x'), kind: 'dish', compositionText: 'абырвалг' }, base).error).toMatch(/Перечислите/)
  })
  it('калорийность: «350,5» → 350.5, пусто → null, «много» → ошибка', () => {
    expect(parseKcal('350,5')).toBe(350.5)
    expect(parseKcal('')).toBeNull()
    expect(parseKcal('много')).toBe('invalid')
    expect(buildRow({ ...emptyInput('x'), group: 'fruits', kcal: 'много' }, base).error).toMatch(/Калорийность/)
  })
  it('незнакомые и неоднозначные слова в составе пропускаются и называются', () => {
    const c = compositionFromText('свёкла, салат, абырвалг', base)
    expect(c.parts.map((p) => p.id)).toEqual(['beet'])
    expect(c.skipped).toEqual(['салат', 'абырвалг'])
  })
  it('форма редактирования восстанавливает введённое', () => {
    const i = toInput(mySalad, lex)
    expect(i.compositionText).toBe('свёкла, руккола, творожный сыр, орехи, льняное масло')
    expect(i.kcal).toBe('350')
  })
})

describe('4.3 FR-29а: «салат» — сначала свои блюда', () => {
  it('«мой салат» первым в вариантах уточнения', () => {
    const o = clarifyOptions('salad', lex)
    expect(o[0]).toEqual({ id: 'u1', name: 'мой салат', source: 'user' })
    expect(o.some((x) => x.id === 'greek_salad')).toBe(true)
  })
})
