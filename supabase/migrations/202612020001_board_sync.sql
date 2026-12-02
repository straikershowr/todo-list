-- Один личный документ на аккаунт. Клиент работает напрямую через Supabase Auth + Data API.
create table public.todo_boards (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  board jsonb not null check (jsonb_typeof(board) = 'object' and board @> '{"version":1}'::jsonb
    and board ? 'lists' and jsonb_typeof(board -> 'lists') = 'array'),
  updated_at timestamptz not null default now()
);

alter table public.todo_boards enable row level security;
revoke all on public.todo_boards from anon;
grant select, insert, update on public.todo_boards to authenticated;
create policy "Read own board" on public.todo_boards for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own board" on public.todo_boards for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own board" on public.todo_boards for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Compare-and-swap: ноль строк означает конфликт. Клиент перечитывает документ и объединяет правки.
create function public.save_todo_board(expected_revision bigint, next_board jsonb)
returns setof public.todo_boards
language plpgsql security invoker set search_path = ''
as $$
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  if expected_revision is null then
    return query insert into public.todo_boards(user_id, board)
      values (auth.uid(), next_board) on conflict (user_id) do nothing returning *;
  else
    return query update public.todo_boards as current_board
      set board = next_board, revision = current_board.revision + 1, updated_at = now()
      where current_board.user_id = auth.uid() and current_board.revision = expected_revision returning *;
  end if;
end;
$$;
revoke all on function public.save_todo_board(bigint, jsonb) from public, anon;
grant execute on function public.save_todo_board(bigint, jsonb) to authenticated;
alter publication supabase_realtime add table public.todo_boards;
