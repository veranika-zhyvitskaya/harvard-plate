-- 003: проверка правил доступа (tech-spec, раздел 13). Ничего не сохраняет: всё в транзакции с откатом.
-- Выполнить в SQL Editor. Ожидаемый результат — одна строка «OK: все проверки прошли».
-- Если что-то не так, запрос остановится с ошибкой «ПРОВЕРКА НЕ ПРОШЛА: …».

begin;

-- Два временных пользователя (удаляются откатом в конце).
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'rls-test-a@example.invalid'),
  ('00000000-0000-0000-0000-00000000000b', 'rls-test-b@example.invalid');

-- Действуем как пользователь A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into public.meals (date, type, raw_text) values ('2026-12-11', 'lunch', 'гречка');
insert into public.drinks (date, drink_id, measure, count) values ('2026-12-11', 'water', 'glass', 2);

do $$ begin
  if (select count(*) from public.meals) <> 1 then raise exception 'ПРОВЕРКА НЕ ПРОШЛА: A не видит свой обед'; end if;
end $$;

-- Второй обед в тот же день должен быть отклонён (FR-21).
do $$ begin
  begin
    insert into public.meals (date, type) values ('2026-12-11', 'lunch');
    raise exception 'ПРОВЕРКА НЕ ПРОШЛА: удалось записать второй обед за день';
  exception when unique_violation then null;
  end;
end $$;

-- Действуем как пользователь B.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

do $$ begin
  if (select count(*) from public.meals) <> 0 then raise exception 'ПРОВЕРКА НЕ ПРОШЛА: B видит обед A'; end if;
  if (select count(*) from public.drinks) <> 0 then raise exception 'ПРОВЕРКА НЕ ПРОШЛА: B видит напитки A'; end if;
end $$;

-- B не может записать данные от имени A.
do $$ begin
  begin
    insert into public.meals (user_id, date, type) values ('00000000-0000-0000-0000-00000000000a', '2026-12-12', 'dinner');
    raise exception 'ПРОВЕРКА НЕ ПРОШЛА: B записал данные от имени A';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Аноним не видит ничего.
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.meals limit 1;
    raise exception 'ПРОВЕРКА НЕ ПРОШЛА: аноним читает meals';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
select 'OK: все проверки прошли' as result;

rollback;
