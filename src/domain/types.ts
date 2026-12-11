// Общие типы доменной логики. Без UI и сети — только данные.

/** Группы тарелки (БП-1). Напитки в тарелку не входят. */
export type Group = 'vegetables' | 'fruits' | 'whole_grains' | 'protein' | 'outside'
export const GROUPS: Group[] = ['vegetables', 'fruits', 'whole_grains', 'protein', 'outside']

/** Эталон, % тарелки (БП-1, решение владельца 30/20/25/25/0). Единственное место, где он задан. */
export const TARGET: Record<Group, number> = {
  vegetables: 30,
  fruits: 20,
  whole_grains: 25,
  protein: 25,
  outside: 0,
}

export const GROUP_LABEL: Record<Group, string> = {
  vegetables: 'Овощи',
  fruits: 'Фрукты',
  whole_grains: 'Цельнозерновые',
  protein: 'Белок',
  outside: 'Вне тарелки',
}

export type Flag = 'sweet' | 'healthy_fat' | 'processed' | 'alcohol' | 'fried'

export type Portion = 's' | 'm' | 'l'
/** Множители порций (БП-3). */
export const PORTION_MULT: Record<Portion, number> = { s: 0.6, m: 1.0, l: 1.5 }

export type Confidence = 'high' | 'medium' | 'low'

/** Состав блюда: доли по ингредиентам словаря, в сумме 1 (БП-4а). */
export interface CompositionPart {
  id: string
  share: number
}

/** Запись системного словаря (tech-spec, раздел 5.1). */
export interface DictEntry {
  id: string
  name: string
  synonyms: string[]
  kind: 'product' | 'dish' | 'drink'
  /** Для product. У dish группа берётся из состава; у drink — нет. */
  group?: Group
  /** Доля тарелки за обычную порцию (0–1). Для штучных — за 1 шт. */
  plate_share?: number
  portion_g?: number
  kcal_100g?: number
  /** ккал за обычную порцию (или за 1 шт. у штучных). */
  kcal_portion?: number
  countable?: boolean
  composition?: CompositionPart[]
  /** «салат», «суп»: без уточнения не разбирается (БП-4б). */
  ambiguous?: boolean
  /** Для напитков: ккал на 100 мл. */
  kcal_100ml?: number
  flags?: Flag[]
  /** Можно предлагать в рекомендациях (FR-50). */
  recommendable?: boolean
  confidence?: Confidence
  source?: string
}

/** Личный продукт или блюдо (таблица user_foods). */
export interface UserFood {
  id: string
  name: string
  synonyms: string[]
  kind: 'product' | 'dish'
  group?: Group
  composition?: CompositionPart[]
  /** ккал за обычную порцию; null — оценка по составу (БП-4). */
  kcal_portion: number | null
  countable?: boolean
  flags?: Flag[]
}

export interface UserList {
  id: string
  name: string
  terms: string[]
}

/** Позиция после разбора (tech-spec, раздел 6). */
export interface ParsedItem {
  label: string
  source: 'dict' | 'user' | 'unknown'
  refId?: string
  qty?: number
  needsClarification?: 'ambiguous' | 'unknown'
  /** Названия списков пользователя, где встречается продукт (FR-13). Только метки. */
  listLabels: string[]
  /** Переопределения пользователя (FR-24, FR-25). */
  portionOverride?: Portion
  groupOverride?: Group
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack'
export const MAIN_MEALS: MealType[] = ['breakfast', 'lunch', 'dinner']

export interface Meal {
  type: MealType
  portion: Portion
  items: ParsedItem[]
}

export type Measure = 'glass' | 'mug' | 'bottle'
/** Меры напитков, мл (FR-37). */
export const MEASURE_ML: Record<Measure, number> = { glass: 250, mug: 300, bottle: 600 }

export interface DrinkEntry {
  drinkId: string
  measure: Measure
  count: number
}

/** Словари, доступные расчётам. */
export interface Lexicon {
  dict: Map<string, DictEntry>
  userFoods: Map<string, UserFood>
}

export function makeLexicon(dict: DictEntry[], userFoods: UserFood[] = []): Lexicon {
  return {
    dict: new Map(dict.map((e) => [e.id, e])),
    userFoods: new Map(userFoods.map((u) => [u.id, u])),
  }
}
