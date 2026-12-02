import type { SupabaseClient } from '@supabase/supabase-js';
import { parseSnapshot } from './syncStorage';
import type { BoardTransport } from '../model/syncTypes';

/** SDK-детали и сетевые ошибки остаются здесь; очередь работает с обычными снимками данных. */
export function createBoardTransport(client: SupabaseClient): BoardTransport {
  return {
    async read() {
      const { data, error } = await client.from('shared_todo_board').select('revision, board').eq('id', 'main').single();
      if (error) throw error;
      return data ? parseSnapshot(data) : null;
    },
    async write(expectedRevision, lists) {
      const { data, error } = await client.rpc('save_shared_todo_board', {
        expected_revision: expectedRevision, next_board: { version: 1, lists },
      });
      if (error) throw error;
      return data?.length ? parseSnapshot(data[0]) : null;
    },
    subscribe(onChange) {
      const channel = client.channel('shared-board').on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'shared_todo_board', filter: 'id=eq.main',
      }, onChange).subscribe((status) => { if (status === 'SUBSCRIBED') onChange(); });
      return () => { void client.removeChannel(channel); };
    },
  };
}
