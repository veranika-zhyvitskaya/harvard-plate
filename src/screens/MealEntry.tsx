// Ввод приёма пищи (задача 4.2; FR-20–25, 22а, 22б): голос или текст → правка → разбор → порция → сохранить.
// Черновик живёт в localStorage, пока приём пищи не сохранён (NFR «без сети»).
import { useEffect, useMemo, useRef, useState } from 'react'
import type { LexiconState } from '../data/useLexicon'
import { deleteMeal, loadDay, saveMeal } from '../data/diary'
import { clearDraft, draftKey, readDraft, writeDraft } from '../data/draft'
import { humanError } from '../data/auth'
import { parse } from '../domain/parser'
import { MAIN_MEALS } from '../domain/types'
import type { MealType, ParsedItem, Portion } from '../domain/types'
import {
  clarifyOptions, dateLabel, defaultMealType, itemGroupLabel, MEAL_ACC, MEAL_LABEL, mealView, todayISO,
} from '../domain/day'
import { emptyInput } from '../domain/userFood'
import { UserFoodForm } from '../components/UserFoodForm'
import type { StoredMeal } from '../domain/day'
import { PlateDonut, GROUP_COLOR } from '../components/PlateDonut'
import { ErrorBox, MicButton, Segmented } from '../components/ui'
import { go } from '../app/router'

const PORTIONS: { value: Portion; label: string }[] = [
  { value: 's', label: 'Маленькая' },
  { value: 'm', label: 'Обычная' },
  { value: 'l', label: 'Большая' },
]
const TYPES: { value: MealType; label: string }[] = [
  { value: 'breakfast', label: 'Завтрак' },
  { value: 'lunch', label: 'Обед' },
  { value: 'snack', label: 'Перекус' },
  { value: 'dinner', label: 'Ужин' },
]

export function MealEntryScreen(props: { lexicon: LexiconState; date?: string; type?: string; id?: string }) {
  const { lex, lists, ready } = props.lexicon
  const today = todayISO()
  const date = props.date && /^\d{4}-\d{2}-\d{2}$/.test(props.date) && props.date <= today ? props.date : today
  const back = `#/today?date=${date}`

  const [dayMeals, setDayMeals] = useState<StoredMeal[] | null>(null)
  const [meal, setMeal] = useState<StoredMeal | null>(null)
  const [type, setType] = useState<MealType>(isMealType(props.type) ? props.type : defaultMealType(new Date().getHours()))
  const [text, setText] = useState('')
  const [rawText, setRawText] = useState('')
  const [items, setItems] = useState<ParsedItem[]>([])
  const [portion, setPortion] = useState<Portion>('m')
  const [open, setOpen] = useState<number | null>(null)
  const [restored, setRestored] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const speechBase = useRef('')

  const key = draftKey(date, meal?.id ?? type)

  // Загрузка дня: открыть существующий приём пищи (по id или по типу) и восстановить черновик.
  useEffect(() => {
    if (!ready) return
    let alive = true
    loadDay(date, lex, lists)
      .then((d) => {
        if (!alive) return
        setDayMeals(d.meals)
        const existing = props.id
          ? d.meals.find((m) => m.id === props.id) ?? null
          : MAIN_MEALS.includes(type) ? d.meals.find((m) => m.type === type) ?? null : null
        applyMeal(existing, existing?.type ?? type)
      })
      .catch((e) => {
        if (!alive) return
        // Без сети: работаем с черновиком, сохранить можно будет позже.
        setDayMeals([])
        setError(humanError(e))
        applyMeal(null, type)
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, date, props.id])

  function applyMeal(m: StoredMeal | null, t: MealType, carry: ParsedItem[] = []) {
    setMeal(m)
    setType(t)
    setItems([...(m?.items ?? []), ...carry])
    setPortion(m?.portion ?? 'm')
    setRawText(m?.rawText ?? '')
    const d = readDraft(draftKey(date, m?.id ?? t))
    if (d) {
      setText(d.text)
      setItems(d.items)
      setPortion(d.portion)
      setRestored(true)
    } else {
      setRestored(false)
    }
  }

  // Черновик пишется при каждом изменении.
  const dirty = text.trim() !== '' || items.length !== (meal?.items.length ?? 0) || JSON.stringify(items) !== JSON.stringify(meal?.items ?? []) || portion !== (meal?.portion ?? 'm')
  useEffect(() => {
    if (dayMeals === null) return
    if (dirty) writeDraft(key, { text, items, portion })
    else clearDraft(key)
  }, [dayMeals, key, text, items, portion, dirty])

  function changeType(t: MealType) {
    if (meal || t === type) return
    // Основной приём пищи бывает один в день (FR-21): если он уже записан — дописываем в него.
    const existing = MAIN_MEALS.includes(t) ? dayMeals?.find((m) => m.type === t) ?? null : null
    clearDraft(key)
    if (existing) applyMeal(existing, t, items)
    else setType(t)
  }

  function doParse() {
    const t = text.trim()
    if (!t) return
    const parsed = parse(t, { lexicon: lex, lists })
    setItems((prev) => [...prev, ...parsed])
    setRawText((prev) => (prev ? `${prev}, ${t}` : t))
    setText('')
    setOpen(null)
  }

  function update(i: number, patch: Partial<ParsedItem> | null) {
    setItems((prev) => (patch === null ? prev.filter((_, k) => k !== i) : prev.map((it, k) => (k === i ? { ...it, ...patch } : it))))
    if (patch === null) setOpen(null)
  }

  /** «Салат» → «огурцы, помидоры, масло» (FR-29а): одна позиция заменяется разбором. */
  function replaceWith(i: number, text: string) {
    const parsed = parse(text, { lexicon: lex, lists }).filter((p) => p.refId !== items[i].refId)
    if (!parsed.length) return
    setItems((prev) => [...prev.slice(0, i), ...parsed, ...prev.slice(i + 1)])
    setOpen(null)
  }

  /** Описанное слово (FR-26) становится личным продуктом в этой позиции и в нераспознанных с тем же словом. */
  function described(i: number, foodId: string) {
    const label = items[i].label
    setItems((prev) => prev.map((it, k) => (k === i || (it.source === 'unknown' && it.label === label)
      ? { ...it, source: 'user', refId: foodId, needsClarification: undefined, portionOverride: undefined } : it)))
    setOpen(null)
  }

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await saveMeal({ id: meal?.id, date, type, portion, rawText, items })
      clearDraft(key)
      go(back)
    } catch (e) {
      setError(`${humanError(e)} Введённое сохранено на этом устройстве — можно повторить позже.`)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!meal || !window.confirm(`Удалить ${MEAL_ACC[meal.type]} целиком?`)) return
    setBusy(true)
    try {
      await deleteMeal(meal.id)
      clearDraft(key)
      go(back)
    } catch (e) {
      setError(humanError(e))
      setBusy(false)
    }
  }

  const view = useMemo(() => mealView({ type, portion, items }, lex), [type, portion, items, lex])
  const lowVeg = MAIN_MEALS.includes(type) && view.plate.low.includes('vegetables')
  const pending = text.trim() !== ''

  return (
    <main className="screen entry">
      <header className="row">
        <a href={back} aria-label="Назад" className="back">‹</a>
        <div style={{ flex: 1 }}>
          <h1>{meal ? MEAL_LABEL[meal.type] : 'Что вы съели?'}</h1>
          <div className="muted">{dateLabel(date)}</div>
        </div>
        {meal && <button type="button" className="link-btn danger" onClick={remove} disabled={busy}>Удалить</button>}
      </header>

      {!meal && <Segmented label="Приём пищи" value={type} options={TYPES} onChange={changeType} />}

      {dayMeals === null && <div className="muted">Загружаем…</div>}
      {restored && (
        <div className="note row">
          <span style={{ flex: 1 }}>Восстановлен несохранённый ввод.</span>
          <button type="button" className="link-btn" onClick={() => { clearDraft(key); setRestored(false); setText(''); setItems(meal?.items ?? []); setPortion(meal?.portion ?? 'm') }}>Сбросить</button>
        </div>
      )}

      <section className="card stack-sm" aria-label="Что вы съели">
        <label htmlFor="meal-text" className="muted">{items.length ? 'Добавить ещё' : 'Скажите или напишите через запятую'}</label>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <textarea
            id="meal-text"
            rows={2}
            value={text}
            placeholder="гречка, куриная грудка, огурец"
            onChange={(e) => setText(e.target.value)}
          />
          <MicButton
            onStart={() => { speechBase.current = text.trim() ? text.trim() + ', ' : '' }}
            onText={(t) => setText(speechBase.current + t)}
          />
        </div>
        {pending && <button type="button" className="secondary" style={{ alignSelf: 'flex-start' }} onClick={doParse}>Разобрать</button>}
      </section>

      {items.length > 0 && (
        <section className="card items" aria-label="Разбор">
          {items.map((it, i) => (
            <ItemRow key={i} item={it} open={open === i} lexicon={props.lexicon}
              onToggle={() => setOpen(open === i ? null : i)} onChange={(p) => update(i, p)}
              onReplace={(t) => replaceWith(i, t)} onDescribed={(id) => described(i, id)} />
          ))}
        </section>
      )}

      {items.length > 0 && (
        <section className="card stack-sm" aria-label="Размер порции">
          <div className="muted">Размер порции для всего приёма пищи</div>
          <Segmented label="Размер порции" value={portion} options={PORTIONS} onChange={setPortion} />
          <div className="muted">Стандартная тарелка, как в кафе. Размер отдельного продукта меняется нажатием на него.</div>
        </section>
      )}

      {items.length > 0 && (
        <section className="card plate-mini" aria-label="Тарелка приёма пищи">
          <PlateDonut dist={view.plate.dist} deviation={view.plate.deviation} size={76} caption={false} />
          <div className="stack-xs">
            {view.plate.deviation != null
              ? <div><strong>{Math.round(view.plate.deviation)} п. п.</strong> <span className="muted">от эталона</span></div>
              : <div className="muted">Пока нечего положить на тарелку.</div>}
            {lowVeg && <div>Овощей мало для своей доли тарелки.</div>}
          </div>
        </section>
      )}

      <ErrorBox error={error} />

      <div className="sticky-action">
        {pending ? (
          <button type="button" className="primary" onClick={doParse}>Разобрать</button>
        ) : (
          <button type="button" className="primary" onClick={save} disabled={busy || items.length === 0 || dayMeals === null}>
            {busy ? 'Сохраняем…' : `Сохранить ${MEAL_ACC[type]}`}
          </button>
        )}
      </div>
    </main>
  )
}

function ItemRow(props: {
  item: ParsedItem
  open: boolean
  lexicon: LexiconState
  onToggle: () => void
  onChange: (p: Partial<ParsedItem> | null) => void
  onReplace: (text: string) => void
  onDescribed: (foodId: string) => void
}) {
  const { item, lexicon } = props
  const lex = lexicon.lex
  const [describing, setDescribing] = useState(false)
  const [ingredients, setIngredients] = useState('')
  const entry = item.refId ? (item.source === 'user' ? lex.userFoods.get(item.refId) : lex.dict.get(item.refId)) : undefined
  const g = itemGroupLabel(item, lex)
  const countable = !!entry?.countable
  const qty = item.qty ?? 1

  let hint = ''
  if (item.needsClarification === 'ambiguous') hint = 'какой именно?'
  else if (item.source === 'unknown') hint = 'нет в словаре'
  else if (item.source === 'user' && !entry) hint = 'удалён из ваших продуктов'
  else if (countable) hint = `${fmt(qty)} шт.`
  else if (item.portionOverride) hint = PORTIONS.find((p) => p.value === item.portionOverride)!.label.toLowerCase() + ' порция'

  return (
    <div className="item">
      <button type="button" className="item-row" aria-expanded={props.open} onClick={props.onToggle}>
        <span className="item-name">
          {item.label}
          {item.source === 'user' && entry && <span className="own-mark" title="Ваш продукт"> · моё</span>}
          {hint && <span className={item.needsClarification ? 'hint warn' : 'hint'}> · {hint}</span>}
          {item.listLabels.map((l) => <span key={l} className="list-label">{l}</span>)}
        </span>
        {item.needsClarification === 'ambiguous' ? (
          <span className="pill pill-warn">Уточнить</span>
        ) : item.source === 'unknown' ? (
          <span className="pill pill-warn">Описать</span>
        ) : g.label ? (
          <span className="pill" style={g.group ? { background: `color-mix(in srgb, ${GROUP_COLOR[g.group]} 16%, #fff)` } : undefined}>{g.label}</span>
        ) : null}
      </button>
      {props.open && (
        <div className="item-editor">
          {item.needsClarification === 'ambiguous' && item.refId && (
            <>
              <div className="chips">
                {clarifyOptions(item.refId, lex).map((o) => (
                  <button key={o.id} type="button" className={o.source === 'user' ? 'chip chip-own' : 'chip'}
                    onClick={() => props.onChange({ source: o.source, refId: o.id, label: o.name, needsClarification: undefined })}>{o.name}</button>
                ))}
              </div>
              <div className="muted">Или перечислите, что в нём:</div>
              <div className="row">
                <input value={ingredients} onChange={(e) => setIngredients(e.target.value)} placeholder="огурцы, помидоры, масло" aria-label="Что в блюде" />
                <button type="button" className="secondary" onClick={() => props.onReplace(ingredients)} disabled={!ingredients.trim()}>Готово</button>
              </div>
            </>
          )}
          {item.source === 'unknown' && !describing && (
            <>
              <div className="muted">Этого слова нет в словаре, поэтому оно пока не попадает в тарелку и калории. Опишите его один раз — дальше оно будет распознаваться само.</div>
              <button type="button" className="secondary" style={{ alignSelf: 'flex-start' }} onClick={() => setDescribing(true)}>Описать «{item.label}»</button>
            </>
          )}
          {describing && (
            <UserFoodForm
              lex={lex}
              initial={emptyInput(item.label)}
              onSaved={(f) => { lexicon.putFood(f); setDescribing(false); props.onDescribed(f.id) }}
              onCancel={() => setDescribing(false)}
            />
          )}
          {!describing && item.source === 'dict' && !item.needsClarification && (
            <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setDescribing(true)}>
              Это другое — описать «{item.label}» своим
            </button>
          )}
          {!describing && !item.needsClarification && countable && (
            <div className="row">
              <span className="muted" style={{ flex: 1 }}>Количество</span>
              <button type="button" className="step" aria-label="Меньше" onClick={() => props.onChange({ qty: Math.max(0.5, qty - (qty <= 1 ? 0.5 : 1)) })}>−</button>
              <span className="qty">{fmt(qty)}</span>
              <button type="button" className="step" aria-label="Больше" onClick={() => props.onChange({ qty: qty < 1 ? 1 : qty + 1 })}>+</button>
            </div>
          )}
          {!describing && !item.needsClarification && !countable && (
            <Segmented
              label={`Порция: ${item.label}`}
              value={item.portionOverride ?? null}
              options={PORTIONS.map((p) => ({ value: p.value, label: p.label }))}
              onChange={(v) => props.onChange({ portionOverride: v === item.portionOverride ? undefined : v })}
            />
          )}
          {!describing && (
            <div className="row">
              {item.source === 'user' && entry && <a className="link-btn" href={`#/my-foods?id=${entry.id}`}>Исправить «{entry.name}»</a>}
              <button type="button" className="link-btn danger" style={{ marginLeft: 'auto' }} onClick={() => props.onChange(null)}>Убрать</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const fmt = (n: number) => String(n).replace('.', ',')
const isMealType = (t: string | undefined): t is MealType => !!t && ['breakfast', 'lunch', 'dinner', 'snack'].includes(t)
