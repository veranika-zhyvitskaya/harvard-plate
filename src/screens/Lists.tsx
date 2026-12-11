// Списки-метки (FR-10..13): создать, переименовать, удалить список; добавить продукты текстом или голосом.
import { useEffect, useState } from 'react'
import { addTerms, createList, deleteList, loadLists, removeTerm, renameList } from '../data/lists'
import type { ListWithItems } from '../data/lists'
import { humanError } from '../data/auth'
import { ErrorBox, MicButton } from '../components/ui'

export function ListsScreen() {
  const [lists, setLists] = useState<ListWithItems[] | null>(null)
  const [newName, setNewName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const reload = () => loadLists().then(setLists).catch((e) => setError(humanError(e)))
  useEffect(() => {
    reload()
  }, [])

  async function run(fn: () => Promise<unknown>) {
    setError(null)
    try {
      await fn()
      await reload()
    } catch (e) {
      setError(humanError(e))
    }
  }

  return (
    <main className="screen">
      <div className="row"><a href="#/profile" aria-label="Назад" className="back">‹</a><h1>Мои списки продуктов</h1></div>
      <p className="muted" style={{ margin: 0 }}>Название списка видно рядом с продуктом при записи. На советы списки не влияют.</p>
      <ErrorBox error={error} />
      {lists === null && <div className="muted">Загружаем…</div>}
      {lists?.map((l) => <ListCard key={l.id} list={l} run={run} />)}
      <form
        className="card row"
        onSubmit={(e) => {
          e.preventDefault()
          if (newName.trim()) run(() => createList(newName)).then(() => setNewName(''))
        }}
      >
        <input aria-label="Название нового списка" placeholder="Новый список" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <button className="primary">Создать</button>
      </form>
    </main>
  )
}

function ListCard(props: { list: ListWithItems; run: (fn: () => Promise<unknown>) => Promise<void> }) {
  const { list, run } = props
  const [text, setText] = useState('')
  const [name, setName] = useState(list.name)
  return (
    <section className="card stack">
      <div className="row">
        <input aria-label="Название списка" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== list.name && run(() => renameList(list.id, name))} style={{ fontWeight: 600 }} />
        <button className="secondary" onClick={() => confirm(`Удалить список «${list.name}»?`) && run(() => deleteList(list.id))}>Удалить</button>
      </div>
      <div className="chips">
        {list.items.map((i) => (
          <button key={i.id} className="chip" aria-label={`Убрать «${i.term}»`} onClick={() => run(() => removeTerm(i.id))}>
            {i.term} ✕
          </button>
        ))}
        {!list.items.length && <span className="muted">Пока пусто</span>}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) run(() => addTerms(list.id, text)).then(() => setText(''))
        }}
      >
        <input aria-label={`Добавить в «${list.name}»`} placeholder="молоко, шоколад" value={text} onChange={(e) => setText(e.target.value)} />
        <MicButton onText={setText} />
        <button className="secondary">Добавить</button>
      </form>
    </section>
  )
}
