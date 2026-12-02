import type { SupabaseClient } from '@supabase/supabase-js';
import { parseSnapshot } from './syncStorage';
import type { BoardTransport } from '../model/syncTypes';

/** SDK-детали и сетевые ошибки остаются здесь; очередь работает с обычными снимками данных. */
export function createBoardTransport(client: SupabaseClient, userId: string): BoardTransport {
  return {
    async read() {
      const { data, error } = await client.from('todo_boards').select('revision, board').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data ? parseSnapshot(data) : null;
    },
    async write(expectedRevision, lists) {
      const { data, error } = await client.rpc('save_todo_board', {
        expected_revision: expectedRevision, next_board: { version: 1, lists },
      });
      if (error) throw error;
      return data?.length ? parseSnapshot(data[0]) : null;
    },
    subscribe(onChange) {
      const channel = client.channel(`board:${userId}`).on('postgres_changes', {
        event: '*', schema: 'public', table: 'todo_boards', filter: `user_id=eq.${userId}`,
      }, onChange).subscribe((status) => { if (status === 'SUBSCRIBED') onChange(); });
      return () => { void client.removeChannel(channel); };
    },
  };
}
