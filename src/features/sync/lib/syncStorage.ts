import { BOARD_STORAGE_KEY, loadBoard, parseBoard } from '../../board/lib/boardStorage';
import type { CloudSnapshot, SyncCache } from '../model/syncTypes';

const cacheKey = (userId: string) => `tofo.cloud.${userId}.v1`;

export function parseSnapshot(value: unknown): CloudSnapshot {
  if (typeof value !== 'object' || value === null) throw new Error('Invalid cloud snapshot');
  const row = value as Record<string, unknown>;
  if (!Number.isSafeInteger(row.revision) || (row.revision as number) < 1) throw new Error('Invalid revision');
  return { revision: row.revision as number, lists: parseBoard(row.board) };
}

/** Аккаунты имеют отдельные локальные копии. Гостевой ключ и старый формат не изменяются. */
export function loadSyncCache(userId: string): SyncCache & { error: string | null } {
  const guest = loadBoard();
  try {
    const raw = localStorage.getItem(cacheKey(userId));
    if (raw === null) return {
      lists: guest.lists, base: null,
      importLocal: !guest.error && (localStorage.getItem(BOARD_STORAGE_KEY) !== null || guest.lists.some((list) => list.tasks.length > 0)),
      error: guest.error,
    };
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (typeof data.importLocal !== 'boolean') throw new Error('Invalid sync cache');
    const lists = parseBoard(data);
    const base = data.base === null ? null : parseSnapshot(data.base);
    return { lists, base, importLocal: data.importLocal, error: null };
  } catch {
    return { lists: guest.lists, base: null, importLocal: false, error: 'Не удалось прочитать локальную копию аккаунта. Задачи будут запрошены из облака.' };
  }
}

export function saveSyncCache(userId: string, cache: SyncCache) {
  localStorage.setItem(cacheKey(userId), JSON.stringify({
    version: 1, lists: cache.lists, importLocal: cache.importLocal,
    base: cache.base && { revision: cache.base.revision, board: { version: 1, lists: cache.base.lists } },
  }));
}
