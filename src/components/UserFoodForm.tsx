// Форма личного продукта или блюда (задача 4.3; FR-26, FR-29). Используется при вводе еды и в «Мои продукты и блюда».
import { useMemo, useRef, useState } from 'react'
import { GROUPS, GROUP_LABEL } from '../domain/types'
import type { Flag, Group, Lexicon, UserFood } from '../domain/types'
import { buildRow, compositionFromText, emptyInput } from '../domain/userFood'
import type { UserFoodInput } from '../domain/userFood'
import { itemGroupLabel } from '../domain/day'
import { createUserFood, deleteUserFood, updateUserFood } from '../data/userFoods'
import { humanError } from '../data/auth'
import { Chip, ErrorBox, Field, MicButton, Segmented } from './ui'

const FLAGS: { value: Flag; label: string }[] = [
  { value: 'sweet', label: 'сладкое' },
  { value: 'healthy_fat', label: 'полезный жир' },
  { value: 'processed', label: 'полуфабрикат' },
]

export function UserFoodForm(props: {
  lex: Lexicon
  initial?: UserFoodInput
  editId?: string
  /** Подсказка сверху: откуда пришли (например, «Слово „драники“ не нашлось в словаре»). */
  intro?: string
  onSaved: (food: UserFood) => void
  onCancel: () => void
  onDeleted?: () => void
}) {
  const [f, setF] = useState<UserFoodInput>(props.initial ?? emptyInput())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const speechBase = useRef('')
  const set = (patch: Partial<UserFoodInput>) => setF((prev) => ({ ...prev, ...patch }))

  const comp = useMemo(() => (f.kind === 'dish' ? compositionFromText(f.compositionText, props.lex) : null), [f.kind, f.compositionText, props.lex])

  async function save() {
    const { row, error: err } = buildRow(f, props.lex)
    if (!row) return setError(err ?? 'Проверьте поля.')
    setBusy(true)
    setError(null)
    try {
      const food = props.editId ? await updateUserFood(props.editId, row) : await createUserFood(row)
      props.onSaved(food)
    } catch (e) {
      setError(humanError(e))
      setBusy(false)
    }
  }

  async function remove() {
    if (!props.editId || !window.confirm(`Удалить «${f.name}»? В уже записанных приёмах пищи он перестанет учитываться.`)) return
    setBusy(true)
    try {
      await deleteUserFood(props.editId)
      props.onDeleted?.()
    } catch (e) {
      setError(humanError(e))
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      {props.intro && <div className="note">{props.intro}</div>}
      <Field label="Название, как вы его говорите">
        <input value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="драники" />
      </Field>
      <Field label="Другие названия через запятую (необязательно)">
        <input value={f.synonyms} onChange={(e) => set({ synonyms: e.target.value })} placeholder="деруны" />
      </Field>

      <Segmented
        label="Что это"
        value={f.kind}
        options={[{ value: 'product', label: 'Продукт' }, { value: 'dish', label: 'Блюдо из нескольких' }]}
        onChange={(kind) => set({ kind })}
      />

      {f.kind === 'product' ? (
        <div className="stack-sm">
          <div className="muted">Группа тарелки</div>
          <div className="chips">
            {GROUPS.map((g: Group) => (
              <Chip key={g} pressed={f.group === g} onClick={() => set({ group: g })}>{GROUP_LABEL[g]}</Chip>
            ))}
          </div>
        </div>
      ) : (
        <div className="stack-sm">
          <label className="muted" htmlFor="uf-comp">Что входит, через запятую</label>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <textarea id="uf-comp" rows={2} value={f.compositionText} placeholder="запечённая свёкла, руккола, творожный сыр, орехи"
              onChange={(e) => set({ compositionText: e.target.value })} />
            <MicButton
              onStart={() => { speechBase.current = f.compositionText.trim() ? f.compositionText.trim() + ', ' : '' }}
              onText={(t) => set({ compositionText: speechBase.current + t })}
            />
          </div>
          {comp && comp.items.length > 0 && (
            <div className="chips" aria-label="Разбор состава">
              {comp.items.map((it, i) => {
                const g = itemGroupLabel(it, props.lex)
                const ok = it.source === 'dict' && !it.needsClarification
                return <span key={i} className={ok ? 'pill' : 'pill pill-warn'}>{it.label}{ok && g.label ? ` · ${g.label.toLowerCase()}` : ''}</span>
              })}
            </div>
          )}
          {comp && comp.skipped.length > 0 && (
            <div className="muted">Не войдут в состав: {comp.skipped.join(', ')}. Назовите их иначе — например более общим словом.</div>
          )}
          <div className="muted">Доли ингредиентов считаются поровну.</div>
        </div>
      )}

      <Chip pressed={f.countable} onClick={() => set({ countable: !f.countable })}>Считаю штуками (котлета, сырник)</Chip>

      <Field label={f.countable ? 'Калорийность 1 шт., ккал (если знаете)' : 'Калорийность обычной порции, ккал (если знаете)'}>
        <input inputMode="decimal" value={f.kcal} onChange={(e) => set({ kcal: e.target.value })} placeholder={f.kind === 'dish' ? 'не знаю — оценю по составу' : 'например, с упаковки'} />
      </Field>

      <div className="stack-sm">
        <div className="muted">Метки (необязательно)</div>
        <div className="chips">
          {FLAGS.map((fl) => (
            <Chip key={fl.value} pressed={f.flags.includes(fl.value)}
              onClick={() => set({ flags: f.flags.includes(fl.value) ? f.flags.filter((x) => x !== fl.value) : [...f.flags, fl.value] })}>
              {fl.label}
            </Chip>
          ))}
        </div>
      </div>

      <ErrorBox error={error} />
      <div className="row">
        <button type="button" className="primary" style={{ flex: 1 }} onClick={save} disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
        <button type="button" className="secondary" onClick={props.onCancel} disabled={busy}>Отмена</button>
      </div>
      {props.editId && <button type="button" className="link-btn danger" onClick={remove} disabled={busy}>Удалить</button>}
    </div>
  )
}
