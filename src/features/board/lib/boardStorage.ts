import { loadTasks } from '../../tasks/lib/taskStorage';
import { isTask } from '../../tasks/model/task';
import {
  initialBounds, MAX_HEIGHT, MAX_LIST_TITLE, MAX_POSITION, MAX_WIDTH, MIN_HEIGHT, MIN_WIDTH,
  type BoardList,
} from '../model/board';

export const BOARD_STORAGE_KEY = 'tofo.board.v1';

function isList(value: unknown): value is BoardList {
  if (typeof value !== 'object' || value === null) return false;
  const list = value as Record<string, unknown>;
  const validNumber = (key: string, min: number, max: number) =>
    typeof list[key] === 'number' && Number.isInteger(list[key]) && list[key] >= min && list[key] <= max;
  return typeof list.id === 'string' && list.id.trim().length > 0 &&
    typeof list.title === 'string' && list.title.trim().length > 0 && list.title.length <= MAX_LIST_TITLE &&
    validNumber('x', 0, MAX_POSITION) && validNumber('y', 0, MAX_POSITION) &&
    validNumber('width', MIN_WIDTH, MAX_WIDTH) && validNumber('height', MIN_HEIGHT, MAX_HEIGHT) &&
    validNumber('zIndex', 1, Number.MAX_SAFE_INTEGER) && Array.isArray(list.tasks) && list.tasks.every(isTask) &&
    new Set(list.tasks.map((task) => task.id)).size === list.tasks.length;
}

function firstList(): BoardList {
  return { id: 'my-tasks', title: 'Мои задачи', tasks: [], zIndex: 1, ...initialBounds() };
}

/** Общая граница доверия для localStorage, облака и тестовых транспортов. */
export function parseBoard(value: unknown): BoardList[] {
  if (typeof value !== 'object' || value === null) throw new Error('Invalid board');
  const data = value as Record<string, unknown>;
  if (data.version !== 1 || !Array.isArray(data.lists) || !data.lists.every(isList) ||
      new Set(data.lists.map((list) => list.id)).size !== data.lists.length ||
      new Set(data.lists.map((list) => list.zIndex)).size !== data.lists.length) throw new Error('Invalid lists');
  return data.lists;
}

/** Старый единственный список читается только при отсутствии полотна. Исходная запись не удаляется. */
export function loadBoard(): { lists: BoardList[]; error: string | null } {
  try {
    const raw = window.localStorage.getItem(BOARD_STORAGE_KEY);
    if (raw === null) {
      const legacy = loadTasks();
      return { lists: [{ ...firstList(), tasks: legacy.tasks }], error: legacy.error };
    }
    return { lists: parseBoard(JSON.parse(raw)), error: null };
  } catch {
    return {
      lists: [firstList()],
      error: 'Не удалось загрузить сохранённое полотно. Исходная запись сохранится до следующего изменения.',
    };
  }
}

export function saveBoard(lists: BoardList[]) {
  window.localStorage.setItem(BOARD_STORAGE_KEY, JSON.stringify({ version: 1, lists }));
}
