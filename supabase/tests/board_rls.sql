-- Настоящий PostgreSQL: анонимное общее полотно, CAS и запрет создания/удаления строк.
-- Все изменения, включая ревизию, полностью откатываются.
begin;
set local role anon;
do $$
declare initial_revision bigint;
begin
  if (select count(*) from public.shared_todo_board) <> 1 then
    raise exception 'Shared board is not available without login';
  end if;
  select revision into initial_revision from public.shared_todo_board where id = 'main';
  if (select count(*) from public.save_shared_todo_board(initial_revision, '{"version":1,"lists":[]}'::jsonb)) <> 1 then
    raise exception 'Anonymous shared update failed';
  end if;
  if (select revision from public.shared_todo_board) <> initial_revision + 1 then
    raise exception 'Revision did not advance';
  end if;
  if exists (select 1 from public.save_shared_todo_board(initial_revision, '{"version":1,"lists":[]}'::jsonb)) then
    raise exception 'Stale revision overwrote the shared board';
  end if;
  begin
    perform public.save_shared_todo_board(initial_revision + 1, '{"version":1}'::jsonb);
    raise exception 'Invalid document was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.shared_todo_board(id, board) values ('other', '{"version":1,"lists":[]}'::jsonb);
    raise exception 'Anonymous insert was allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.shared_todo_board;
    raise exception 'Anonymous row deletion was allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.todo_boards;
    raise exception 'Legacy private boards were exposed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role authenticated;
do $$ begin
  if (select count(*) from public.shared_todo_board) <> 1 then
    raise exception 'An existing authenticated session cannot read the shared board';
  end if;
end $$;
reset role;
rollback;
