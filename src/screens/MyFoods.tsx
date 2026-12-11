// «Мои продукты и блюда» (задача 4.3; FR-29б): просмотр, исправление, удаление, добавление.
import type { LexiconState } from '../data/useLexicon'
import { GROUP_LABEL } from '../domain/types'
import { emptyInput, toInput } from '../domain/userFood'
import { UserFoodForm } from '../components/UserFoodForm'
import { go } from '../app/router'

export function MyFoodsScreen(props: { lexicon: LexiconState; id?: string; isNew?: boolean }) {
  const { lex, foods, ready, putFood, dropFood } = props.lexicon
  const editing = props.id ? foods.find((f) => f.id === props.id) : undefined
  const list = [...foods].sort((a, b) => a.name.localeCompare(b.name, 'ru'))

  if (props.isNew || editing) {
    return (
      <main className="screen">
        <div className="row"><a href="#/my-foods" aria-label="Назад" className="back">‹</a><h1>{editing ? editing.name : 'Новый продукт или блюдо'}</h1></div>
        <section className="card">
          <UserFoodForm
            key={editing?.id ?? 'new'}
            lex={lex}
            editId={editing?.id}
            initial={editing ? toInput(editing, lex) : emptyInput()}
            onSaved={(f) => { putFood(f); go('#/my-foods') }}
            onCancel={() => go('#/my-foods')}
            onDeleted={() => { if (editing) dropFood(editing.id); go('#/my-foods') }}
          />
        </section>
      </main>
    )
  }

  return (
    <main className="screen">
      <div className="row"><a href="#/profile" aria-label="Назад" className="back">‹</a><h1>Мои продукты и блюда</h1></div>
      {!ready && <div className="muted">Загружаем…</div>}
      {ready && props.id && !editing && <div className="error">Такой записи нет — возможно, она удалена.</div>}
      {ready && list.length === 0 && (
        <section className="card muted">
          Здесь появятся продукты и блюда, которых нет в общем словаре: домашние блюда, полуфабрикаты с упаковки.
          Их можно добавить здесь или прямо при вводе еды — нажав на нераспознанное слово.
        </section>
      )}
      {list.length > 0 && (
        <section className="card links" aria-label="Список">
          {list.map((f) => (
            <a key={f.id} href={`#/my-foods?id=${f.id}`}>
              {f.name}
              <span>
                {f.kind === 'dish' ? 'блюдо' : f.group ? GROUP_LABEL[f.group].toLowerCase() : ''}
                {f.kcal_portion != null ? ` · ${Math.round(f.kcal_portion)} ккал` : ' · ккал по оценке'}
              </span>
            </a>
          ))}
        </section>
      )}
      <button type="button" className="primary" onClick={() => go('#/my-foods?new=1')}>Добавить продукт или блюдо</button>
    </main>
  )
}
