-- Проверка на настоящем PostgreSQL. Временные пользователи и записи откатываются целиком.
begin;
insert into auth.users(id, email) values
  ('11111111-1111-4111-8111-111111111111', 'rls-a@example.invalid'),
  ('22222222-2222-4222-8222-222222222222', 'rls-b@example.invalid');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$
begin
  if (select count(*) from public.save_todo_board(null, '{"version":1,"lists":[]}'::jsonb)) <> 1 then
    raise exception 'Owner could not create a board';
  end if;
  if (select count(*) from public.todo_boards) <> 1 then raise exception 'Owner could not read own board'; end if;
  if (select count(*) from public.save_todo_board(99, '{"version":1,"lists":[]}'::jsonb)) <> 0 then
    raise exception 'Stale revision overwrote a board';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$
begin
  if exists (select 1 from public.todo_boards) then raise exception 'Another user could read a board'; end if;
  if (select count(*) from public.save_todo_board(1, '{"version":1,"lists":[]}'::jsonb)) <> 0 then
    raise exception 'Another user could overwrite a board';
  end if;
  if (select count(*) from public.save_todo_board(null, '{"version":1,"lists":[]}'::jsonb)) <> 1 then
    raise exception 'Second user could not create own board';
  end if;
  if (select count(*) from public.todo_boards) <> 1 then raise exception 'User isolation failed'; end if;
end $$;

reset role;
set local role anon;
do $$
begin
  begin
    perform count(*) from public.todo_boards;
    raise exception 'Anonymous read was allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_todo_board(null, '{"version":1,"lists":[]}'::jsonb);
    raise exception 'Anonymous write was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
