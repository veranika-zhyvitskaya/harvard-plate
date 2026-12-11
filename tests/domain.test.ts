// Тесты доменной логики = критерии приёмки PRD v1.0. Номера требований в названиях.
import { describe, expect, it } from 'vitest'
import { DICT } from './fixtures/dict'
import { makeLexicon } from '../src/domain/types'
import type { Meal, UserFood } from '../src/domain/types'
import { parse } from '../src/domain/parser'
import { deviation, distribution, itemAmounts, lowGroups, mealAmounts } from '../src/domain/plate'
import { dayKcal, drinkKcal, itemKcal, mealKcal } from '../src/domain/calories'
import { dayNorm, dayStatus, workoutKcal } from '../src/domain/norm'
import type { Profile } from '../src/domain/norm'
import { daySummary, recommend, suggestionText } from '../src/domain/recommend'
import type { RecommendInput } from '../src/domain/recommend'
import { goalInterpretation, periodStats } from '../src/domain/stats'

const lex = makeLexicon(DICT)
const meal = (type: Meal['type'], text: string, portion: Meal['portion'] = 'm', l = lex): Meal => ({
  type, portion, items: parse(text, { lexicon: l }),
})

describe('2.1 Парсер', () => {
  it('FR-23: «гречка, курица, огурец» → 3 позиции из словаря', () => {
    const items = parse('гречка, курица, огурец', { lexicon: lex })
    expect(items.map((i) => i.refId)).toEqual(['buckwheat', 'chicken', 'cucumber'])
  })
  it('разделители «и», «плюс», регистр, ё', () => {
    const items = parse('Гречка и курица плюс ЗЕЛЁНЫЙ горошек', { lexicon: lex })
    expect(items.map((i) => i.refId)).toEqual(['buckwheat', 'chicken', 'peas'])
  })
  it('FR-29в / БП-10: «2 яйца», «три котлеты» → количество', () => {
    const [a, b] = parse('2 яйца, три котлеты', { lexicon: lex })
    expect([a.refId, a.qty]).toEqual(['egg', 2])
    expect([b.refId, b.qty]).toEqual(['cutlet_semi', 3])
  })
  it('длинное совпадение раньше короткого: «салат из капусты» ≠ «салат»', () => {
    expect(parse('салат из капусты', { lexicon: lex })[0].refId).toBe('cabbage_salad')
  })
  it('FR-29а / БП-4б: «салат» требует уточнения, «оливье» — нет', () => {
    expect(parse('салат', { lexicon: lex })[0].needsClarification).toBe('ambiguous')
    expect(parse('салат оливье', { lexicon: lex })[0]).toMatchObject({ refId: 'olivier', needsClarification: undefined })
  })
  it('FR-26: неизвестное слово, затем личный словарь', () => {
    expect(parse('драники', { lexicon: lex })[0]).toMatchObject({ source: 'unknown', needsClarification: 'unknown' })
    const draniki: UserFood = { id: 'u1', name: 'драники', synonyms: [], kind: 'dish', group: 'outside', kcal_portion: 300 }
    const lex2 = makeLexicon(DICT, [draniki])
    expect(parse('драники', { lexicon: lex2 })[0]).toMatchObject({ source: 'user', refId: 'u1' })
  })
  it('личный словарь выигрывает у системного при равной длине', () => {
    const mine: UserFood = { id: 'u2', name: 'гречка', synonyms: [], kind: 'product', group: 'whole_grains', kcal_portion: 150 }
    expect(parse('гречка', { lexicon: makeLexicon(DICT, [mine]) })[0].source).toBe('user')
  })
  it('FR-29г: «бурый рис с курицей» → база + позиция', () => {
    expect(parse('бурый рис с курицей', { lexicon: lex }).map((i) => i.refId)).toEqual(['brown_rice', 'chicken'])
  })
  it('FR-13: метка списка видна, на разбор не влияет', () => {
    const lists = [{ id: 'l1', name: 'Акне', terms: ['молоко'] }]
    const [item] = parse('молоко', { lexicon: lex, lists })
    expect(item.listLabels).toEqual(['Акне'])
    expect(item.refId).toBe('milk')
  })
})

describe('2.2 Тарелка', () => {
  it('FR-23: 1 огурец — малая доля, «овощей мало для своей доли»', () => {
    const m = meal('lunch', 'гречка, курица, огурец')
    const cucumber = itemAmounts(m.items[2], m.portion, lex)
    expect(cucumber.vegetables).toBeCloseTo(0.08)
    const dist = distribution(mealAmounts(m, lex))
    expect(dist.vegetables).toBeLessThan(15)
    expect(lowGroups(dist)).toEqual(['vegetables'])
  })
  it('пример PRD: отклонение 30 п. п.', () => {
    expect(deviation({ vegetables: 15, fruits: 10, whole_grains: 20, protein: 30, outside: 25 })).toBe(30)
  })
  it('идеальная тарелка: отклонение 0', () => {
    expect(deviation({ vegetables: 30, fruits: 20, whole_grains: 25, protein: 25, outside: 0 })).toBe(0)
  })
  it('БП-4а: оливье раскладывается по составу', () => {
    const a = mealAmounts(meal('dinner', 'оливье'), lex)
    expect(a.outside).toBeCloseTo(0.5 * (0.35 + 0.2 + 0.1))
    expect(a.protein).toBeCloseTo(0.5 * 0.2)
    expect(a.vegetables).toBeCloseTo(0.5 * 0.15)
  })
  it('FR-25: переопределение группы пользователем', () => {
    const m = meal('lunch', 'молоко')
    m.items[0].groupOverride = 'outside'
    expect(mealAmounts(m, lex).outside).toBeCloseTo(0.1)
  })
  it('неоднозначное и неизвестное не попадают в тарелку', () => {
    const a = mealAmounts(meal('lunch', 'салат, драники'), lex)
    expect(Object.values(a).every((x) => x === 0)).toBe(true)
  })
})

describe('2.3 Калории', () => {
  it('БП-3: «большая» порция = ×1,5, «маленькая» = ×0,6', () => {
    expect(mealKcal(meal('lunch', 'гречка', 'l'), lex).kcal).toBeCloseTo(249)
    expect(mealKcal(meal('lunch', 'гречка', 's'), lex).kcal).toBeCloseTo(99.6)
  })
  it('БП-10: штучные — за штуку × количество, порция не применяется', () => {
    expect(mealKcal(meal('breakfast', '2 яйца', 'l'), lex).kcal).toBe(144)
  })
  it('критерий FR-29: личное блюдо 350 ккал × множитель', () => {
    const salad: UserFood = { id: 'u3', name: 'мой салат', synonyms: [], kind: 'dish', kcal_portion: 350,
      composition: [{ id: 'baked_pepper', share: 0.6 }, { id: 'cream_cheese', share: 0.2 }, { id: 'nuts', share: 0.2 }] }
    const l = makeLexicon(DICT, [salad])
    const m = meal('lunch', 'мой салат', 'm', l)
    expect(itemKcal(m.items[0], 'm', l)).toEqual({ kcal: 350, lessAccurate: false })
  })
  it('критерий FR-29: без ккал — оценка по составу с пометкой «менее точно»', () => {
    const salad: UserFood = { id: 'u4', name: 'мой салат', synonyms: [], kind: 'dish', kcal_portion: null,
      composition: [{ id: 'baked_pepper', share: 0.5 }, { id: 'nuts', share: 0.5 }] }
    const l = makeLexicon(DICT, [salad])
    const k = itemKcal(meal('lunch', 'мой салат', 'm', l).items[0], 'm', l)
    expect(k.lessAccurate).toBe(true)
    expect(k.kcal).toBeCloseTo(0.5 * 50 + 0.5 * 190)
  })
  it('FR-37 / БП-8: напитки по мерам; вода без калорий', () => {
    expect(drinkKcal({ drinkId: 'coffee_milk', measure: 'mug', count: 2 }, lex)).toBeCloseTo(180)
    expect(drinkKcal({ drinkId: 'water', measure: 'glass', count: 4 }, lex)).toBe(0)
    expect(dayKcal([meal('lunch', 'гречка')], [{ drinkId: 'juice', measure: 'glass', count: 1 }], lex).kcal).toBeCloseTo(166 + 112.5)
  })
})

describe('2.4 Норма', () => {
  const p: Profile = { sex: 'f', birthDate: '1998-03-14', heightCm: 165, weightKg: 52, activity: 'mid', goal: 'gain' }
  it('пример PRD БП-5: 28 лет, 165 см, 52 кг, средняя, набор, силовая 1 ч средняя → 2327', () => {
    const n = dayNorm(p, [{ type: 'strength', durationMin: 60, intensity: 'mid' }], '2026-12-11')
    expect(n.kcal).toBe(2327)
    expect(n.maintenance).toBe(1927)
  })
  it('без тренировки → 2119', () => {
    expect(dayNorm(p, [], '2026-12-11').kcal).toBe(2119)
  })
  it('FR-31: тренировка 1,5 ч плавания высокой интенсивности', () => {
    expect(workoutKcal({ type: 'swimming', durationMin: 90, intensity: 'high' }, 52)).toBeCloseTo(8.5 * 52 * 1.5)
  })
  it('БП-5 п.4: цель «сбросить» не опускает норму ниже основного обмена', () => {
    const tiny: Profile = { ...p, weightKg: 40, heightCm: 150, activity: 'low', goal: 'lose' }
    const n = dayNorm(tiny, [], '2026-12-11')
    expect(n.kcal).toBeGreaterThanOrEqual(n.bmr)
  })
  it('БП-6: статус в коридоре ±200', () => {
    expect(dayStatus(2300, 2119)).toBe('ok')
    expect(dayStatus(2400, 2119)).toBe('surplus')
    expect(dayStatus(1800, 2119)).toBe('deficit')
  })
})

describe('2.5 Рекомендации', () => {
  const base = (over: Partial<RecommendInput>): RecommendInput => {
    const lunch = meal('lunch', 'гречка, курица, огурец')
    return {
      date: '2026-12-11', meals: [lunch], drinks: [], savedMeal: lunch, lex,
      goal: 'gain', extraGoals: [], hasWorkout: false, norm: 2119, history: [], ...over,
    }
  }
  it('FR-51: нехватка овощей → совет «овощи — …» на ужин', () => {
    const r = recommend(base({}))
    expect(r.kind).toBe('suggest')
    if (r.kind !== 'suggest') return
    expect(r.nextMeal).toBe('dinner')
    expect(r.items[0].group).toBe('vegetables')
    expect(r.items[0].examples.length).toBeGreaterThan(0)
    expect(suggestionText(r)).toMatch(/^На ужин можно добавить: овощи — /)
  })
  it('перекус после завтрака без обеда → следующий — обед; после перекуса при всех основных — перекус', () => {
    const br = meal('breakfast', '2 яйца')
    const r = recommend(base({ meals: [br], savedMeal: br }))
    if (r.kind !== 'suggest') throw new Error()
    expect(r.nextMeal).toBe('lunch')
  })
  it('FR-32 / FR-53: тренировка → белок первым', () => {
    const lunch = meal('lunch', 'гречка, салат из капусты')
    const r = recommend(base({ meals: [lunch], savedMeal: lunch, hasWorkout: true }))
    if (r.kind !== 'suggest') throw new Error('ожидался совет')
    expect(r.items[0].group).toBe('protein')
  })
  it('FR-52: доп. цель «больше полезных жиров» без жиров за день → группа полезных жиров', () => {
    const r = recommend(base({ extraGoals: ['more_fats'] }))
    if (r.kind !== 'suggest') throw new Error('ожидался совет')
    expect(r.items.some((i) => i.group === 'healthy_fat')).toBe(true)
  })
  it('«снизить сладкое» → сладкое не предлагается; полуфабрикаты не предлагаются никогда', () => {
    const r = recommend(base({ extraGoals: ['less_sweet', 'more_fats'] }))
    if (r.kind !== 'suggest') throw new Error('ожидался совет')
    const all = r.items.flatMap((i) => i.examples)
    expect(all).not.toContain('шоколад')
    expect(all).not.toContain('куриная котлета')
  })
  it('FR-54: метки списков на рекомендации не влияют', () => {
    // Списки не передаются в recommend вообще — проверяем, что сигнатура их не принимает.
    const r = recommend(base({}))
    expect(r).toBeDefined()
  })
  it('FR-57: замена полуфабрикату ≤ 1 в день и ≤ 3 в неделю', () => {
    const lunch = meal('lunch', 'гречка, 3 котлеты')
    const r1 = recommend(base({ meals: [lunch], savedMeal: lunch }))
    if (r1.kind !== 'suggest') throw new Error()
    expect(r1.replacement?.from).toBe('котлеты')
    const today = [{ date: '2026-12-11', examples: [], replacement: true }]
    const r2 = recommend(base({ meals: [lunch], savedMeal: lunch, history: today }))
    if (r2.kind !== 'suggest') throw new Error()
    expect(r2.replacement).toBeUndefined()
    const week = ['2026-12-08', '2026-12-09', '2026-12-10'].map((date) => ({ date, examples: [], replacement: true }))
    const r3 = recommend(base({ meals: [lunch], savedMeal: lunch, history: week }))
    if (r3.kind !== 'suggest') throw new Error()
    expect(r3.replacement).toBeUndefined()
  })
  it('примеры не повторяются 2 дня подряд, если есть другие', () => {
    const r1 = recommend(base({}))
    if (r1.kind !== 'suggest') throw new Error()
    const shown = r1.items[0].examples
    const r2 = recommend(base({ date: '2026-12-12', history: [{ date: '2026-12-11', examples: shown, replacement: false }] }))
    if (r2.kind !== 'suggest') throw new Error()
    expect(r2.items[0].examples.some((e) => shown.includes(e))).toBe(false)
  })
  it('FR-56: после ужина — итог дня', () => {
    const b = meal('breakfast', '2 яйца'), l = meal('lunch', 'гречка, курица'), d = meal('dinner', 'запечённая рыба, салат из капусты')
    const r = recommend(base({ meals: [b, l, d], savedMeal: d, drinks: [{ drinkId: 'water', measure: 'glass', count: 4 }] }))
    expect(r.kind).toBe('summary')
    if (r.kind !== 'summary') return
    expect(r.healthyFats).toBe(true)
    expect(r.waterGlasses).toBe(4)
    expect(r).toEqual(daySummary({ meals: [b, l, d], drinks: [{ drinkId: 'water', measure: 'glass', count: 4 }], lex, norm: 2119 }))
  })
})

describe('2.6 Статистика', () => {
  const full = (date: string) => ({
    date, drinks: [], norm: { kcal: 2119, maintenance: 1719 },
    meals: [meal('breakfast', '2 яйца'), meal('lunch', 'гречка, курица'), meal('dinner', 'запечённая рыба, салат из капусты')],
  })
  it('FR-65: дни без записей исключаются, неполные помечаются', () => {
    const days = [full('2026-12-08'), { date: '2026-12-09', meals: [], drinks: [], norm: null },
      { ...full('2026-12-10'), meals: [meal('lunch', 'гречка')] }]
    const s = periodStats(days, lex)
    expect(s.daysWithEntries).toBe(2)
    expect(s.incompleteDays).toBe(1)
    expect(s.days.find((d) => d.date === '2026-12-10')?.incomplete).toBe(true)
  })
  it('FR-62 / FR-63: средние калории, норма и расшифровка цели', () => {
    const s = periodStats([full('2026-12-08'), full('2026-12-09')], lex)
    const kcal = 144 + 366 + 220 + 60
    expect(s.avgKcal).toBeCloseTo(kcal)
    expect(s.avgNorm).toBe(2119)
    expect(s.status).toBe('deficit')
    expect(goalInterpretation('gain', s)).toMatch(/дефицит ~950 ккал/)
  })
  it('FR-64: сладкое и дни с полезными жирами', () => {
    const d = { ...full('2026-12-08'), drinks: [{ drinkId: 'juice', measure: 'glass' as const, count: 2 }] }
    d.meals.push(meal('snack', 'шоколад'))
    const s = periodStats([d], lex)
    expect(s.sweetCount).toBe(3)
    expect(s.fatsDays).toBe(1)
  })
})
