// Задача 1.2: разбор типичных фраз настоящим словарём (dictionary/dictionary.json).
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeLexicon } from '../src/domain/types'
import type { DictEntry, Meal } from '../src/domain/types'
import { parse } from '../src/domain/parser'
import { distribution, mealAmounts } from '../src/domain/plate'
import { mealKcal } from '../src/domain/calories'

const DICT = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'dictionary', 'dictionary.json'), 'utf-8')) as DictEntry[]
const lex = makeLexicon(DICT)
const ids = (text: string) => parse(text, { lexicon: lex }).map((i) => i.refId ?? `?${i.label}`)

describe('1.2 Словарь: разбор фраз', () => {
  it('название целиком раньше разбиения по «с»: «бутерброд с сыром» — одно блюдо', () => {
    expect(ids('бутерброд с сыром')).toEqual(['cheese_sandwich'])
  })
  it('«гречка с курицей» — нет такого блюда, значит две позиции', () => {
    expect(ids('гречка с курицей')).toEqual(['buckwheat', 'chicken'])
  })
  it('«салат из огурцов и помидоров» не режется по «и»', () => {
    expect(ids('салат из огурцов и помидоров')).toEqual(['cucumber_tomato_salad'])
  })
  it('«огурец и помидор» — по-прежнему две позиции', () => {
    expect(ids('огурец и помидор')).toEqual(['cucumber', 'tomato'])
  })
  it('БП-4б: «салат» и «суп» требуют уточнения', () => {
    const items = parse('салат, суп', { lexicon: lex })
    expect(items.map((i) => i.needsClarification)).toEqual(['ambiguous', 'ambiguous'])
  })
  it('типичный завтрак: овсянка, банан, 2 яйца', () => {
    expect(ids('овсянка, банан, 2 яйца')).toEqual(['oatmeal', 'banana', 'egg'])
  })
  it('типичный обед: борщ, хлеб, куриная грудка с брокколи', () => {
    expect(ids('борщ, хлеб, куриная грудка с брокколи')).toEqual(['borscht', 'bread', 'chicken_breast', 'broccoli'])
  })
  it('«рис» — белый (вне тарелки), «бурый рис» — цельнозерновой', () => {
    expect(ids('рис, бурый рис')).toEqual(['white_rice', 'brown_rice'])
  })
  it('белорусская кухня и несклоняемые слова: колдуны, мачанка, сало, салями', () => {
    expect(ids('3 колдуна, мачанка, сало, салями')).toEqual(['kolduny', 'machanka', 'salo', 'salami'])
  })
  it('сравнительный ужин: рыба с овощами ближе к эталону, чем пельмени', () => {
    const m = (text: string): Meal => ({ type: 'dinner', portion: 'm', items: parse(text, { lexicon: lex }) })
    const fish = distribution(mealAmounts(m('рыба с овощами, бурый рис'), lex))
    const dumplings = distribution(mealAmounts(m('пельмени, сметана'), lex))
    expect(fish.vegetables).toBeGreaterThanOrEqual(20)
    expect(dumplings.vegetables).toBeLessThan(5)
    expect(mealKcal(m('пельмени'), lex).kcal).toBeGreaterThan(400)
  })
})
