import { createClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { createBoardTransport } from '../lib/boardTransport';

describe('Ограничение времени облачного запроса', () => {
  it.each(['read', 'write'] as const)('прерывает зависший %s и позволяет повторить запрос', async (operation) => {
    vi.useFakeTimers();
    try {
      let stalled = true;
      const fetcher = vi.fn((_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        if (stalled) return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Request aborted', 'AbortError')), { once: true });
        });
        const row = { revision: 1, board: { version: 1, lists: [] } };
        return Promise.resolve(new Response(JSON.stringify(operation === 'read' ? row : [row]), { status: 200 }));
      });
      const client = createClient('https://test.supabase.co', 'sb_publishable_test', {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { fetch: fetcher },
      });
      const transport = createBoardTransport(client);
      const invoke = () => operation === 'read' ? transport.read() : transport.write(1, []);
      const pending = Promise.allSettled([invoke()]);
      await vi.advanceTimersByTimeAsync(15_000);
      expect((await pending)[0]!.status).toBe('rejected');
      expect(fetcher.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
      stalled = false;
      await expect(invoke()).resolves.toEqual({ revision: 1, lists: [] });
    } finally { vi.useRealTimers(); }
  });
});
