-- Одно общее полотно без регистрации: публичный адрес сайта предоставляет чтение и изменение.
-- Прежняя таблица личных аккаунтов остаётся закрытой резервной копией.
do $$ begin
  if (select count(*) from public.todo_boards) > 1 then
    raise exception 'Multiple legacy owners: merge their boards explicitly before enabling a shared board';
  end if;
end $$;

create table public.shared_todo_board (
  id text primary key check (id = 'main'),
  revision bigint not null default 1 check (revision > 0),
  board jsonb not null check (jsonb_typeof(board) = 'object' and board @> '{"version":1}'::jsonb
    and board ? 'lists' and jsonb_typeof(board -> 'lists') = 'array'),
  updated_at timestamptz not null default now()
);

insert into public.shared_todo_board(id, board) values ('main', coalesce(
  (select board from public.todo_boards limit 1),
  '{"version":1,"lists":[{"id":"my-tasks","title":"Мои задачи","x":24,"y":24,"width":520,"height":560,"zIndex":1,"tasks":[]}]}'::jsonb
));

alter table public.shared_todo_board enable row level security;
revoke all on public.shared_todo_board from public, anon, authenticated;
grant select, update on public.shared_todo_board to anon, authenticated;
create policy "Read shared board" on public.shared_todo_board for select to anon, authenticated using (id = 'main');
create policy "Update shared board" on public.shared_todo_board for update to anon, authenticated
  using (id = 'main') with check (id = 'main');

create function public.save_shared_todo_board(expected_revision bigint, next_board jsonb)
returns setof public.shared_todo_board
language sql security invoker set search_path = ''
as $$
  update public.shared_todo_board as current_board
    set board = next_board, revision = current_board.revision + 1, updated_at = now()
    where current_board.id = 'main' and current_board.revision = expected_revision returning *;
$$;
revoke all on function public.save_shared_todo_board(bigint, jsonb) from public;
grant execute on function public.save_shared_todo_board(bigint, jsonb) to anon, authenticated;
alter publication supabase_realtime add table public.shared_todo_board;
