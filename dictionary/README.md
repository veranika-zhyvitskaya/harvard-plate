# Словарь

Исходники лежат в `src/*.csv`, их правит человек. Файл `dictionary.json` собирается скриптом, руками его не правят.

```
npm run dict:build   # CSV → dictionary.json
npm run dict:check   # проверка схемы, ссылок, арифметики, дублей
```

## products.csv — продукты

| Колонка | Что значит |
|---|---|
| id | латиница, уникальный |
| name, synonyms | как пишут и говорят; синонимы через `;` |
| group | vegetables · fruits · whole_grains · protein · outside |
| fdc_id, fdc_description | запись USDA FoodData Central (SR Legacy), откуда берётся ккал на 100 г |
| portion_g | обычная порция, г (для нештучных) |
| piece_g | вес 1 шт., г (для штучных: яйцо, яблоко, котлета) |
| plate_share | доля тарелки за порцию или за 1 шт.; 0 — масла, соусы, сахар |
| flags | sweet · healthy_fat · processed · alcohol · fried |
| recommendable | 1 — можно предлагать в советах |
| confidence | h / m / l — насколько уверены в соответствии записи FDC и порции |

## dishes.csv — блюда

`recipe` — состав по массе: `id:доля;id:доля`, сумма 1. Из рецепта скрипт считает ккал на 100 г и состав для тарелки. Масло, сахар и вода место на тарелке не занимают. Блюдо может ссылаться на блюдо, которое стоит выше в файле. Флаг `ambiguous` — для «салат», «суп», «каша», «бутерброд»: такие позиции приложение просит уточнить (БП-4б).

## drinks.csv — напитки

Ккал на 100 мл берутся из FDC (плотность считается равной 1 г/мл ⚠️). Если запись FDC не подходит, ккал ставятся вручную в `kcal_100ml`, а в источнике пишется «оценка».

Источник калорийности: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, SR Legacy, 2019. fdc.nal.usda.gov. Лицензия CC0.
