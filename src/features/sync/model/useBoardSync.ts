import { useEffect, useRef, useState } from 'react';
import type { BoardList } from '../../board/model/board';
import { getCloudClient } from '../lib/cloudClient';
import { createBoardTransport } from '../lib/boardTransport';
import { saveSyncCache } from '../lib/syncStorage';
import { BoardSynchronizer } from './BoardSynchronizer';
import type { CloudUser } from './useCloudAuth';
import type { SyncCache, SyncStatus } from './syncTypes';

/** React-обвязка создаёт очередь на сеанс и снимает все подписки при выходе, в том числе в StrictMode. */
export function useBoardSync(user: CloudUser | null, initial: SyncCache, replace: (lists: BoardList[]) => void, storageError: (message: string | null) => void) {
  const [status, setStatus] = useState<SyncStatus>('loading');
  const engine = useRef<BoardSynchronizer | null>(null);
  const cache = useRef(initial);
  const userId = user?.id;

  useEffect(() => {
    const client = getCloudClient();
    if (!client || !userId) return;
    const transport = createBoardTransport(client, userId);
    const sync = new BoardSynchronizer(transport, cache.current, {
      replace, status: setStatus, storageError,
      persist(value) { cache.current = value; saveSyncCache(userId, value); },
    });
    engine.current = sync;
    const refresh = () => { if (document.visibilityState !== 'hidden' && navigator.onLine) void sync.sync(); };
    void sync.sync();
    const unsubscribe = transport.subscribe(refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    // Повторная сверка страхует потерю WebSocket; не опрашиваем скрытую вкладку.
    const timer = setInterval(refresh, 30_000);
    return () => {
      sync.stop(); engine.current = null; unsubscribe(); clearInterval(timer);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [userId, replace, storageError]);

  return {
    status,
    change(lists: BoardList[]) { engine.current?.change(lists); },
    retry() { void engine.current?.sync(); },
  };
}
