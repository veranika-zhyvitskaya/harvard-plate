// Заглушка экрана «Сегодня» (задача 0.2). Наполнение — задача 4.1.
export function TodayScreen() {
  const date = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <main className="screen">
      <h1>Сегодня</h1>
      <div className="muted">{date}</div>
      <section className="card">
        <p style={{ margin: 0 }}>Каркас приложения работает. Дневник появится в следующих задачах.</p>
      </section>
    </main>
  )
}
