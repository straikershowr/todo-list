import { describe, expect, it } from 'vitest';
import { TASKS_STORAGE_KEY } from '../../tasks/lib/taskStorage';
import { BOARD_STORAGE_KEY, loadBoard, saveBoard } from '../lib/boardStorage';
import type { BoardList } from '../model/board';
import { boardReducer, type BoardAction } from '../model/boardReducer';

const task = { id: 'old-task', title: 'Существующая задача', completed: true, createdAt: '2026-12-02T10:00:00.000Z' };
const list: BoardList = { id: 'one', title: 'Первый', x: 24, y: 24, width: 420, height: 520, zIndex: 1, tasks: [task] };

describe('Модель и хранение полотна', () => {
  it('не запускает обновление состояния для команд без изменения данных', () => {
    const lists = [list];
    const actions: BoardAction[] = [
      { type: 'list-renamed', id: list.id, title: list.title },
      { type: 'bounds-changed', id: list.id, bounds: list },
      { type: 'list-removed', id: 'missing' },
      { type: 'task-changed', id: list.id, action: { type: 'removed', id: 'missing' } },
      { type: 'task-changed', id: list.id, action: { type: 'toggled', id: 'missing' } },
      { type: 'list-renamed', id: 'missing', title: 'Не существует' },
    ];
    for (const action of actions) expect(boardReducer(lists, action)).toBe(lists);
  });

  it('переносит прежние задачи в первое окно, не меняя исходную запись', () => {
    const raw = JSON.stringify({ version: 1, tasks: [task] });
    window.localStorage.setItem(TASKS_STORAGE_KEY, raw);
    const restored = loadBoard();
    expect(restored.error).toBeNull();
    expect(restored.lists[0]).toMatchObject({ title: 'Мои задачи', tasks: [task] });
    expect(window.localStorage.getItem(TASKS_STORAGE_KEY)).toBe(raw);
    expect(window.localStorage.getItem(BOARD_STORAGE_KEY)).toBeNull();
  });

  it('восстанавливает все окна, геометрию, слои и задачи; пустое полотно не восстанавливает старые записи', () => {
    saveBoard([list, { ...list, id: 'two', title: 'Второй', x: 150, zIndex: 2, tasks: [] }]);
    expect(loadBoard().lists).toHaveLength(2);
    expect(loadBoard().lists[0]).toEqual(list);
    window.localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify({ version: 1, tasks: [task] }));
    saveBoard([]);
    expect(loadBoard()).toEqual({ lists: [], error: null });
  });

  it.each([
    ['неверную геометрию', [{ ...list, width: -1 }]],
    ['повторные ID окон', [list, { ...list, zIndex: 2 }]],
    ['повторные слои', [list, { ...list, id: 'two' }]],
    ['неверную задачу', [{ ...list, tasks: [{ ...task, completed: 'yes' }] }]],
  ])('не затирает %s при открытии', (_label, lists) => {
    const raw = JSON.stringify({ version: 1, lists });
    window.localStorage.setItem(BOARD_STORAGE_KEY, raw);
    expect(loadBoard().error).toBeTruthy();
    expect(window.localStorage.getItem(BOARD_STORAGE_KEY)).toBe(raw);
  });

  it('изменяет задачи только адресного списка, не меняя входные данные', () => {
    const other = { ...list, id: 'two', zIndex: 2 };
    const next = boardReducer([list, other], { type: 'task-changed', id: 'one', action: { type: 'toggled', id: task.id } });
    expect(next[0]?.tasks[0]?.completed).toBe(false);
    expect(next[1]).toBe(other);
    expect(list.tasks[0]?.completed).toBe(true);
  });

  it('поднимает окно, сохраняя порядок DOM и ограничивая значения геометрии', () => {
    const other = { ...list, id: 'two', zIndex: 2 };
    const raised = boardReducer([list, other], { type: 'list-raised', id: 'one' });
    expect(raised.map((item) => item.id)).toEqual(['one', 'two']);
    expect(raised.map((item) => item.zIndex)).toEqual([2, 1]);
    const moved = boardReducer(raised, { type: 'bounds-changed', id: 'one', bounds: { x: -50, y: 50.7, width: 10, height: 9999 } });
    expect(moved[0]).toMatchObject({ x: 0, y: 51, width: 280, height: 1600 });
  });
});
