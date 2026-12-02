import { BOARD_STORAGE_KEY, loadBoard, parseBoard } from '../../board/lib/boardStorage';
import type { CloudSnapshot, SyncCache } from '../model/syncTypes';

export const SHARED_CACHE_KEY = 'tofo.shared-board.v1';

export function parseSnapshot(value: unknown): CloudSnapshot {
  if (typeof value !== 'object' || value === null) throw new Error('Invalid cloud snapshot');
  const row = value as Record<string, unknown>;
  if (!Number.isSafeInteger(row.revision) || (row.revision as number) < 1) throw new Error('Invalid revision');
  return { revision: row.revision as number, lists: parseBoard(row.board) };
}

function parseCache(raw: string): SyncCache {
  const data = JSON.parse(raw) as Record<string, unknown>;
  if (typeof data.importLocal !== 'boolean') throw new Error('Invalid sync cache');
  return { lists: parseBoard(data), base: data.base === null ? null : parseSnapshot(data.base), importLocal: data.importLocal };
}

/** Первый запуск переносит прежние задачи; исходные локальные ключи остаются резервной копией. */
export function loadSharedCache(): SyncCache & { error: string | null } {
  try {
    const raw = localStorage.getItem(SHARED_CACHE_KEY);
    if (raw !== null) return { ...parseCache(raw), error: null };
    // У единственного прежнего аккаунта могла остаться более свежая копия, чем гостевой архив.
    // Её не смешиваем с архивом: иначе удалённые до выхода задачи могли бы появиться снова.
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith('tofo.cloud.') || !key.endsWith('.v1')) continue;
      try {
        const previous = parseCache(localStorage.getItem(key)!);
        return { lists: previous.lists, base: null, importLocal: true, error: null };
      } catch { /* Повреждённая старая копия не мешает прочитать остальные данные. */ }
    }
    const local = loadBoard();
    return {
      lists: local.lists, base: null,
      importLocal: !local.error && (localStorage.getItem(BOARD_STORAGE_KEY) !== null || local.lists.some((list) => list.tasks.length > 0)),
      error: local.error,
    };
  } catch {
    const local = loadBoard();
    return { lists: local.lists, base: null, importLocal: false, error: 'Не удалось прочитать локальную копию. Задачи будут запрошены из облака.' };
  }
}

export function saveSharedCache(cache: SyncCache) {
  localStorage.setItem(SHARED_CACHE_KEY, JSON.stringify({
    version: 1, lists: cache.lists, importLocal: cache.importLocal,
    base: cache.base && { revision: cache.base.revision, board: { version: 1, lists: cache.base.lists } },
  }));
}
