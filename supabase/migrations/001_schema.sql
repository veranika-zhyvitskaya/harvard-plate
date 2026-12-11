-- 001: схема данных Гарвард Плэйт (tech-spec, раздел 4).
-- Выполнить в Supabase → SQL Editor → New query → Run. Безопасно запускать повторно.

-- Тестовая таблица фазы 0 больше не нужна.
drop table if exists public.phase0_checks;

create table if not exists public.profiles (
  user_id      uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  sex          text check (sex in ('f', 'm')),
  birth_date   date,
  height_cm    numeric(5,1) check (height_cm between 100 and 250),
  weight_kg    numeric(5,1) check (weight_kg between 25 and 300),
  activity     text check (activity in ('low', 'mid', 'high')),
  goal         text check (goal in ('gain', 'keep', 'lose')),
  extra_goals  text[] not null default '{}',
  onboarding_done boolean not null default false,
  disclaimer_accepted_at timestamptz,
  updated_at   timestamptz not null default now()
);

create table if not exists public.meals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date       date not null,
  type       text not null check (type in ('breakfast', 'lunch', 'dinner', 'snack')),
  raw_text   text not null default '',
  portion    text not null default 'm' check (portion in ('s', 'm', 'l')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists meals_user_date on public.meals (user_id, date);
-- Завтрак, обед и ужин — по одному в день; перекусов сколько угодно (FR-21).
create unique index if not exists meals_one_main_per_day on public.meals (user_id, date, type) where type <> 'snack';

create table if not exists public.meal_items (
  id               uuid primary key default gen_random_uuid(),
  meal_id          uuid not null references public.meals (id) on delete cascade,
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source           text not null check (source in ('dict', 'user', 'unknown')),
  ref_id           text,
  label            text not null,
  qty              numeric(6,2),
  portion_override text check (portion_override in ('s', 'm', 'l')),
  group_override   text check (group_override in ('vegetables', 'fruits', 'whole_grains', 'protein', 'outside')),
  position         smallint not null default 0
);
create index if not exists meal_items_meal on public.meal_items (meal_id);

create table if not exists public.user_foods (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null,
  synonyms     text[] not null default '{}',
  kind         text not null check (kind in ('product', 'dish')),
  "group"      text check ("group" in ('vegetables', 'fruits', 'whole_grains', 'protein', 'outside')),
  composition  jsonb,
  kcal_portion numeric(7,1),
  countable    boolean not null default false,
  flags        text[] not null default '{}',
  created_at   timestamptz not null default now()
);
create unique index if not exists user_foods_name on public.user_foods (user_id, lower(name));

create table if not exists public.user_lists (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name    text not null
);

create table if not exists public.user_list_items (
  id      uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.user_lists (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  term    text not null
);

create table if not exists public.drinks (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date     date not null,
  drink_id text not null,
  measure  text not null check (measure in ('glass', 'mug', 'bottle')),
  count    numeric(4,1) not null default 1 check (count > 0)
);
create index if not exists drinks_user_date on public.drinks (user_id, date);

create table if not exists public.workouts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date         date not null,
  type         text not null,
  duration_min smallint not null check (duration_min in (30, 60, 90, 120)),
  intensity    text not null check (intensity in ('low', 'mid', 'high'))
);
create index if not exists workouts_user_date on public.workouts (user_id, date);

-- Снимок нормы дня: прошлые дни не пересчитываются при смене профиля (PRD, раздел 8).
create table if not exists public.day_norms (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date        date not null,
  kcal        integer not null,
  maintenance integer not null,
  params      jsonb not null,
  primary key (user_id, date)
);
