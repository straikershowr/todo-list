import type { BoardList } from '../../board/model/board';
import type { Task } from '../../tasks/model/task';

const listFields = ['id', 'title', 'x', 'y', 'width', 'height', 'zIndex'] as const;
const taskFields = ['id', 'title', 'completed', 'createdAt'] as const;

function sameFields<T>(left: T, right: T, fields: readonly (keyof T)[]) {
  return left === right || fields.every((key) => left[key] === right[key]);
}

function sameItems<T>(left: T[], right: T[], equal: (a: T, b: T) => boolean) {
  return left === right || (left.length === right.length && left.every((item, index) => equal(item, right[index]!)));
}

const sameTask = (left: Task, right: Task) => sameFields(left, right, taskFields);
const sameList = (left: BoardList, right: BoardList) => sameFields(left, right, listFields) && sameItems(left.tasks, right.tasks, sameTask);
// JSONB меняет порядок ключей объектов. Сравниваем значения без создания строк размером со всё полотно.
export const sameBoard = (left: BoardList[], right: BoardList[]) => sameItems(left, right, sameList);

function mergeItems<T extends { id: string }>(base: T[], local: T[], remote: T[], merge: (base: T | undefined, local: T, remote: T) => T): T[] {
  const original = new Map(base.map((item) => [item.id, item]));
  const ours = new Map(local.map((item) => [item.id, item]));
  const theirs = new Map(remote.map((item) => [item.id, item]));
  const ids = new Set([...theirs.keys(), ...ours.keys()]);
  const result: T[] = [];
  for (const id of ids) {
    const before = original.get(id), left = ours.get(id), right = theirs.get(id);
    // Удаление на любом устройстве побеждает редактирование прежней записи: задачи не воскресают.
    if (before && (!left || !right)) continue;
    if (left && right) result.push(merge(before, left, right));
    else if (left || right) result.push((left ?? right)!);
  }
  return sameItems(result, local, (a, b) => a === b) ? local : result;
}

function mergeFields<T extends object>(base: T | undefined, local: T, remote: T, fields: readonly (keyof T)[]): T {
  const result = { ...remote };
  for (const key of fields) {
    // Независимые поля объединяются; при одновременной правке одного поля применяется текущая локальная правка.
    if (base && local[key] !== base[key]) result[key] = local[key];
  }
  return result;
}

function uniqueLayers(lists: BoardList[]) {
  if (new Set(lists.map((list) => list.zIndex)).size === lists.length) return lists;
  const order = new Map([...lists].sort((a, b) => a.zIndex - b.zIndex).map((list, index) => [list.id, index + 1]));
  return lists.map((list) => ({ ...list, zIndex: order.get(list.id)! }));
}

/** Трёхстороннее слияние: база — последняя подтверждённая облаком версия этого устройства. */
export function mergeBoards(base: BoardList[], local: BoardList[], remote: BoardList[]): BoardList[] {
  return uniqueLayers(mergeItems(base, local, remote, (before, left, right) => {
    const merged = {
      ...mergeFields(before, left, right, listFields),
      tasks: mergeItems<Task>(before?.tasks ?? [], left.tasks, right.tasks, (original, ours, theirs) => {
        const task = mergeFields(original, ours, theirs, taskFields);
        return sameTask(task, ours) ? ours : task;
      }),
    };
    // Неизменившиеся окна сохраняют ссылки на свои данные и задачи.
    return sameList(merged, left) ? left : merged;
  }));
}

/** Первый перенос добавляет отсутствующие записи, сохраняя актуальные облачные поля и статусы. */
export function importBoard(local: BoardList[], remote: BoardList[]) {
  return mergeBoards([], local, remote);
}
