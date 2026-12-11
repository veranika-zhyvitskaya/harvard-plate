# Гарвард Плэйт

Дневник питания без граммовок: оценка баланса по гарвардской тарелке и примерная калорийность относительно личной нормы.

Документы: PRD v1.0, tech-spec v1.0, план задач (`tasks.md`) — в Claude Docs и в чате проекта.

## Структура

| Папка | Что внутри |
|---|---|
| `src/domain/` | Чистая логика без UI и сети: разбор ввода, тарелка, калории, норма, рекомендации, статистика |
| `src/screens/`, `src/app/` | Экраны и навигация |
| `src/data/` | Клиент Supabase |
| `dictionary/` | Словарь продуктов и блюд (JSON), собирается в приложение |
| `data/fdc/` | Индекс USDA FoodData Central (SR Legacy), CC0 — источник калорийности |
| `supabase/migrations/` | SQL-миграции, выполняются в SQL Editor по порядку номеров |
| `tests/` | Тесты = критерии приёмки PRD |

## Команды

```
npm test            # тесты логики
npm run dict:check  # проверка словаря
npm run build       # сборка
npm run fdc:find -- buckwheat cooked   # поиск по FoodData Central
```

Публикация: каждый push в `main` → GitHub Actions → GitHub Pages.

Источник калорийности: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, fdc.nal.usda.gov (CC0 1.0).
