-- 002: правила доступа «каждый видит только своё» + явные права (tech-spec, разделы 4 и 11).
-- С 2026 года новые таблицы Supabase не получают права автоматически — без grant будет
-- «permission denied for table …» (урок фазы 0). Роль anon доступа не получает.

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'meals', 'meal_items', 'user_foods', 'user_lists',
    'user_list_items', 'drinks', 'workouts', 'day_norms'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);

    execute format('drop policy if exists "own: select" on public.%I', t);
    execute format('create policy "own: select" on public.%I for select to authenticated using (user_id = auth.uid())', t);
    execute format('drop policy if exists "own: insert" on public.%I', t);
    execute format('create policy "own: insert" on public.%I for insert to authenticated with check (user_id = auth.uid())', t);
    execute format('drop policy if exists "own: update" on public.%I', t);
    execute format('create policy "own: update" on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('drop policy if exists "own: delete" on public.%I', t);
    execute format('create policy "own: delete" on public.%I for delete to authenticated using (user_id = auth.uid())', t);
  end loop;
end $$;

-- Позиция и элемент списка должны принадлежать «своему» родителю.
drop policy if exists "own: insert" on public.meal_items;
create policy "own: insert" on public.meal_items for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.meals m where m.id = meal_id and m.user_id = auth.uid()));

drop policy if exists "own: insert" on public.user_list_items;
create policy "own: insert" on public.user_list_items for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.user_lists l where l.id = list_id and l.user_id = auth.uid()));
