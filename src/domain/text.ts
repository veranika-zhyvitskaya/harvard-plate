// Нормализация русского текста для сопоставления со словарём (tech-spec, раздел 6).
// Упрощённая: без морфологии, отрезаем одно типичное окончание. Риск Т1.

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9,;\n.\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const ENDINGS = [
  'ями', 'ами', 'его', 'ого', 'ему', 'ому', 'ыми', 'ими', 'ией',
  'ия', 'ья', 'ье', 'ьи', 'ов', 'ев', 'ей', 'ой', 'ий', 'ый', 'ая', 'яя', 'ое', 'ее', 'ую', 'юю',
  'ам', 'ям', 'ах', 'ях', 'ом', 'ем',
  'ы', 'и', 'а', 'я', 'о', 'е', 'у', 'ю', 'ь', 'й',
]

/** Несклоняемые слова, которые упрощённый стеммер портит («салями» → «сал» = «сало»). */
const NO_STEM = new Set(['салями', 'киви', 'кофе', 'какао', 'кешью', 'авокадо', 'манго', 'смузи', 'суши', 'харчо', 'рагу', 'эдамаме', 'тофу', 'киноа', 'песто', 'хачапури', 'поке', 'латте'])

/** Отрезает самое длинное подходящее окончание, если остаётся ≥ 3 букв. */
export function stem(word: string): string {
  if (NO_STEM.has(word)) return word
  for (const end of ENDINGS) {
    if (word.length - end.length >= 3 && word.endsWith(end)) return word.slice(0, -end.length)
  }
  return word
}

export function stemWords(phrase: string): string[] {
  return normalize(phrase)
    .split(/[\s-]+/)
    .filter(Boolean)
    .map(stem)
}

/** «1», «два», «пару», «пол» → число; иначе null. */
const NUMBER_WORDS: Record<string, number> = {
  один: 1, одна: 1, одно: 1, одну: 1,
  два: 2, две: 2, пару: 2, пара: 2,
  три: 3, четыре: 4, пять: 5, шесть: 6,
  пол: 0.5, половина: 0.5, половинку: 0.5,
}

export function parseQuantity(word: string): number | null {
  const w = word.replace(',', '.')
  if (/^\d+(\.\d+)?$/.test(w)) return Number(w)
  return NUMBER_WORDS[w] ?? null
}
