import type { BoardList } from '../../board/model/board';
import { importBoard, mergeBoards, sameBoard } from './mergeBoards';
import type { BoardTransport, SyncCache, SyncStatus } from './syncTypes';

interface SyncCallbacks {
  replace: (lists: BoardList[]) => void;
  persist: (cache: SyncCache) => void;
  status: (status: SyncStatus) => void;
  storageError: (message: string | null) => void;
}

/** Последовательная очередь: устаревший ответ сети не заменяет правки, сделанные во время запроса. */
export class BoardSynchronizer {
  private cache: SyncCache;
  private running: Promise<void> | null = null;
  private requested = false;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private transport: BoardTransport, initial: SyncCache, private callbacks: SyncCallbacks) {
    this.cache = { ...initial };
  }

  change(lists: BoardList[]) {
    if (this.stopped || sameBoard(lists, this.cache.lists)) return;
    this.cache = { ...this.cache, lists, importLocal: this.cache.importLocal || this.cache.base === null };
    this.persist();
    this.callbacks.status('syncing');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.sync(); }, 350);
  }

  sync(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    this.requested = true;
    if (this.running) return this.running;
    this.running = this.run().finally(() => { this.running = null; });
    return this.running;
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private persist() {
    try { this.callbacks.persist(this.cache); this.callbacks.storageError(null); }
    catch { this.callbacks.storageError('Не удалось сохранить локальную копию. До подтверждения синхронизации не закрывайте вкладку.'); }
  }

  private async run() {
    try {
      let conflicts = 0;
      while (!this.stopped && this.requested) {
        this.requested = false;
        // Текущая сверка уже забирает накопленные правки: отдельный debounce-запрос не нужен.
        if (this.timer) { clearTimeout(this.timer); this.timer = null; }
        const remote = await this.transport.read();
        if (this.stopped) return;
        // Неизменившийся ответ не требует слияния и записи localStorage.
        // Содержимое тоже проверяем: ручная правка базы могла обойти RPC с увеличением ревизии.
        if (remote && (remote.revision !== this.cache.base?.revision || !sameBoard(remote.lists, this.cache.base.lists))) {
          const lists = this.cache.base
            ? mergeBoards(this.cache.base.lists, this.cache.lists, remote.lists)
            : this.cache.importLocal ? importBoard(this.cache.lists, remote.lists) : remote.lists;
          const changed = !sameBoard(lists, this.cache.lists);
          this.cache = { lists, base: remote, importLocal: false };
          this.persist();
          if (changed) this.callbacks.replace(lists);
        }
        if (!remote || !sameBoard(this.cache.lists, remote.lists)) {
          this.callbacks.status('syncing');
          const sent = this.cache.lists;
          const saved = await this.transport.write(remote?.revision ?? null, sent);
          if (this.stopped) return;
          if (!saved) {
            if (++conflicts >= 5) throw new Error('Concurrent changes');
            this.requested = true;
            continue;
          }
          this.cache = { ...this.cache, base: saved, importLocal: false };
          this.persist();
          // Изменения во время write сохраняются следующим запросом поверх уже подтверждённой базы.
          if (!sameBoard(this.cache.lists, sent)) this.requested = true;
        }
      }
      if (!this.stopped) this.callbacks.status('saved');
    } catch {
      if (!this.stopped) this.callbacks.status('error');
    }
  }
}
