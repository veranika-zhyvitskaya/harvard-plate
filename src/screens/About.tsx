// «О приложении»: источники и дисклеймер (задача 6.1; источник FoodData Central требуется указывать).
import { DICTIONARY } from '../dictionary'

export function AboutScreen() {
  return (
    <main className="screen">
      <div className="row"><a href="#/profile" aria-label="Назад" className="back">‹</a><h1>О приложении</h1></div>
      <section className="card stack" style={{ fontSize: 14, lineHeight: 1.5 }}>
        <p style={{ margin: 0 }}>
          Гарвард Плэйт даёт общие рекомендации по балансу питания и примерную оценку калорий. Это не медицинский продукт и не замена врачу или диетологу.
        </p>
        <h2>Источники</h2>
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          <li>Эталон тарелки — Healthy Eating Plate, Harvard T.H. Chan School of Public Health (The Nutrition Source). Деление овощи 30% / фрукты 20% — личная настройка.</li>
          <li>Калорийность продуктов — U.S. Department of Agriculture, Agricultural Research Service. FoodData Central (fdc.nal.usda.gov), CC0.</li>
          <li>Основной обмен — уравнение Mifflin–St Jeor (Am J Clin Nutr, 1990).</li>
          <li>Затраты на тренировки — 2024 Adult Compendium of Physical Activities (pacompendium.com).</li>
        </ul>
        <div className="muted">Словарь: {DICTIONARY.length} записей.</div>
      </section>
    </main>
  )
}
