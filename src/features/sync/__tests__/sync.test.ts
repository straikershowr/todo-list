import { describe, expect, it, vi } from 'vitest';
import { initialBounds, type BoardList } from '../../board/model/board';
import { BOARD_STORAGE_KEY, saveBoard } from '../../board/lib/boardStorage';
import { loadSharedCache, saveSharedCache, SHARED_CACHE_KEY } from '../lib/syncStorage';
import { importBoard, mergeBoards, sameBoard } from '../model/mergeBoards';
import { BoardSynchronizer } from '../model/BoardSynchronizer';
import type { BoardTransport, CloudSnapshot, SyncCache } from '../model/syncTypes';

const task = (id: string, completed = false) => ({ id, title: id, completed, createdAt: '2026-12-02T10:00:00.000Z' });
const list = (tasks = [task('old')]): BoardList => ({ ...initialBounds(), id: 'my-tasks', title: 'Мои задачи', zIndex: 1, tasks });
const copy = <T,>(value: T): T => structuredClone(value);

function device(server: { value: CloudSnapshot | null }, initial: SyncCache) {
  let visible = initial.lists;
  let persisted: SyncCache = initial;
  const status = vi.fn();
  const persist = vi.fn((cache: SyncCache) => { persisted = copy(cache); });
  const transport: BoardTransport = {
    read: vi.fn(async () => copy(server.value)),
    write: vi.fn(async (revision, lists) => {
      if ((server.value?.revision ?? null) !== revision) return null;
      server.value = { revision: (revision ?? 0) + 1, lists: copy(lists) };
      return copy(server.value);
    }),
    subscribe: () => () => {},
  };
  const sync = new BoardSynchronizer(transport, initial, {
    replace(lists) { visible = lists; },
    persist,
    status, storageError: vi.fn(),
  });
  return { sync, transport, status, persist, visible: () => visible, cache: () => persisted };
}

describe('Объединение устройств', () => {
  it('сравнивает данные независимо от порядка ключей JSON, который меняется в PostgreSQL', () => {
    const original = [list()];
    const reordered = JSON.parse(JSON.stringify(original, Object.keys(list()).concat(Object.keys(task('old'))).sort())) as BoardList[];
    expect(sameBoard(original, reordered)).toBe(true);
    expect(sameBoard(original, [list([task('old', true)])])).toBe(false);
  });

  it('первый перенос объединяет задачи с одинаковым списком без дублей и сохраняет облачный статус', () => {
    const local = [list([task('old'), task('local')])];
    const remote = [{ ...list([task('old', true), task('remote')]), title: 'Облачное имя' }];
    const merged = importBoard(local, remote);
    expect(merged[0]!.title).toBe('Облачное имя');
    expect(merged[0]!.tasks).toEqual([task('old', true), task('remote'), task('local')]);
    expect(local[0]!.tasks[0]!.completed).toBe(false);
  });

  it('объединяет новые задачи и независимые изменения полей', () => {
    const base = [list()];
    const local = [{ ...list([task('old', true), task('local')]), x: 100 }];
    const remote = [{ ...list([task('old'), task('remote')]), title: 'Новое имя' }];
    const result = mergeBoards(base, local, remote)[0]!;
    expect(result.x).toBe(100);
    expect(result.title).toBe('Новое имя');
    expect(result.tasks).toEqual([task('old', true), task('remote'), task('local')]);
  });

  it('не восстанавливает удалённую задачу или список из устаревшей копии', () => {
    const base = [list()];
    expect(mergeBoards(base, [list([task('old', true)])], [list([])])[0]!.tasks).toEqual([]);
    expect(mergeBoards(base, [list([])], [list([task('old', true)])])[0]!.tasks).toEqual([]);
    expect(mergeBoards(base, [{ ...list(), title: 'Правка офлайн' }], [])).toEqual([]);
    expect(mergeBoards(base, [], [list()])).toEqual([]);
  });

  it('сохраняет отдельные новые списки и исправляет совпадение слоёв', () => {
    const result = mergeBoards([], [list()], [{ ...list(), id: 'another' }]);
    expect(result).toHaveLength(2);
    expect(new Set(result.map((item) => item.zIndex)).size).toBe(2);
  });
});

describe('Очередь синхронизации', () => {
  it('обрабатывает ручную правку облака, даже если его ревизию не увеличили', async () => {
    const base = { lists: [list()], revision: 1 };
    const server = { value: { lists: [list([task('old', true)])], revision: 1 } };
    const a = device(server, { lists: base.lists, base, importLocal: false });
    await a.sync.sync();
    expect(a.visible()[0]!.tasks[0]!.completed).toBe(true);
    expect(a.transport.write).not.toHaveBeenCalled();
    a.sync.stop();
  });

  it('не делает лишнее чтение по таймеру после досрочной отправки накопленных правок', async () => {
    vi.useFakeTimers();
    const base = { lists: [list()], revision: 1 };
    const a = device({ value: copy(base) }, { lists: base.lists, base, importLocal: false });
    try {
      a.sync.change([list([task('old'), task('new')])]);
      await a.sync.sync();
      await vi.advanceTimersByTimeAsync(500);
      expect(a.transport.read).toHaveBeenCalledOnce();
      expect(a.transport.write).toHaveBeenCalledOnce();
    } finally { a.sync.stop(); vi.useRealTimers(); }
  });

  it('при сверке неизменившейся ревизии не пишет в хранилище и не меняет видимые данные', async () => {
    const base = { lists: [list()], revision: 1 };
    const initial = { lists: base.lists, base, importLocal: false };
    const a = device({ value: copy(base) }, initial);
    await a.sync.sync();
    await a.sync.sync();
    expect(a.persist).not.toHaveBeenCalled();
    expect(a.transport.write).not.toHaveBeenCalled();
    expect(a.visible()).toBe(initial.lists);
    expect(a.status).not.toHaveBeenCalledWith('syncing');
    a.sync.stop();
  });

  it('загружает старые локальные задачи и показывает их новому устройству без лишнего пустого списка', async () => {
    const server = { value: null as CloudSnapshot | null };
    const old = device(server, { lists: [list()], base: null, importLocal: true });
    await old.sync.sync();
    const phone = device(server, { lists: [{ ...list([]), id: 'empty' }], base: null, importLocal: false });
    await phone.sync.sync();
    expect(phone.visible()).toEqual([list()]);
    expect(phone.cache().base?.revision).toBe(1);
    old.sync.stop(); phone.sync.stop();
  });

  it('сводит конкурентные записи двух устройств через проверку версии', async () => {
    const base = { lists: [list()], revision: 1 };
    const server = { value: copy(base) };
    const a = device(server, { lists: [list([task('old'), task('a')])], base, importLocal: false });
    const b = device(server, { lists: [list([task('old'), task('b')])], base, importLocal: false });
    await Promise.all([a.sync.sync(), b.sync.sync()]);
    await a.sync.sync();
    expect(server.value.lists[0]!.tasks.map((item) => item.id).sort()).toEqual(['a', 'b', 'old']);
    expect(a.cache().lists).toEqual(server.value.lists);
    expect(b.cache().lists).toEqual(server.value.lists);
    a.sync.stop(); b.sync.stop();
  });

  it('сохраняет правки, сделанные во время медленного ответа записи', async () => {
    const base = { lists: [list()], revision: 1 };
    const server = { value: copy(base) };
    const a = device(server, { lists: [list([task('old'), task('first')])], base, importLocal: false });
    const write = a.transport.write;
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => { release = resolve; });
    vi.mocked(a.transport.write).mockImplementationOnce(async (revision, lists) => {
      await waiting;
      return write(revision, lists);
    });
    const sync = a.sync.sync();
    await vi.waitFor(() => expect(a.transport.write).toHaveBeenCalledOnce());
    a.sync.change([list([task('old'), task('first'), task('during-request')])]);
    release();
    await sync;
    expect(server.value.lists[0]!.tasks.map((item) => item.id)).toEqual(['old', 'first', 'during-request']);
    a.sync.stop();
  });

  it('после ошибки сети продолжает с локальной копией и отправляет её при повторе', async () => {
    const base = { lists: [list()], revision: 1 };
    const server = { value: copy(base) };
    const a = device(server, { lists: [list()], base, importLocal: false });
    vi.mocked(a.transport.read).mockRejectedValueOnce(new Error('offline'));
    a.sync.change([list([task('old'), task('offline')])]);
    await a.sync.sync();
    expect(a.status).toHaveBeenLastCalledWith('error');
    expect(a.cache().lists[0]!.tasks).toContainEqual(task('offline'));
    await a.sync.sync();
    expect(a.status).toHaveBeenLastCalledWith('saved');
    expect(server.value.lists[0]!.tasks).toContainEqual(task('offline'));
    a.sync.stop();
  });

  it('после размонтирования не применяет старый сетевой ответ и не отправляет новую запись', async () => {
    const server = { value: { lists: [list()], revision: 1 } };
    const a = device(server, { lists: [list([])], base: null, importLocal: false });
    let release!: (value: CloudSnapshot) => void;
    vi.mocked(a.transport.read).mockReturnValueOnce(new Promise((resolve) => { release = resolve; }));
    const sync = a.sync.sync();
    a.sync.stop(); release(server.value); await sync;
    expect(a.visible()).toEqual([list([])]);
    expect(a.transport.write).not.toHaveBeenCalled();
  });
});

describe('Локальная копия общего полотна', () => {
  it('переносит прежний формат задач, сохраняя исходные ключи', () => {
    localStorage.setItem('tofo.tasks.v1', JSON.stringify({ version: 1, tasks: [task('legacy')] }));
    const cache = loadSharedCache();
    expect(cache.importLocal).toBe(true);
    saveSharedCache(cache);
    expect(loadSharedCache().lists[0]!.tasks).toEqual([task('legacy')]);
    expect(localStorage.getItem('tofo.tasks.v1')).not.toBeNull();
    expect(localStorage.getItem(BOARD_STORAGE_KEY)).toBeNull();
  });

  it('использует общую копию, не возвращая удалённые задачи из прежнего архива', () => {
    saveBoard([list([task('guest')])]);
    const guest = localStorage.getItem(BOARD_STORAGE_KEY);
    saveSharedCache({ lists: [list([])], base: { revision: 3, lists: [list([])] }, importLocal: false });
    expect(loadSharedCache().lists[0]!.tasks).toEqual([]);
    expect(loadSharedCache().importLocal).toBe(false);
    expect(localStorage.getItem(BOARD_STORAGE_KEY)).toBe(guest);
  });

  it('автоматически переносит копию прежнего аккаунта и сохраняет исходные данные', () => {
    saveBoard([list([task('deleted-in-account')])]);
    const previous = JSON.stringify({ version: 1, lists: [list([task('account')])], base: null, importLocal: false });
    localStorage.setItem('tofo.cloud.previous-owner.v1', previous);
    const cache = loadSharedCache();
    expect(cache.lists[0]!.tasks).toEqual([task('account')]);
    expect(cache.importLocal).toBe(true);
    expect(cache.base).toBeNull();
    saveSharedCache(cache);
    expect(localStorage.getItem('tofo.cloud.previous-owner.v1')).toBe(previous);
    expect(localStorage.getItem(SHARED_CACHE_KEY)).not.toBeNull();
  });
});
