import type { BoardList } from '../../board/model/board';
import type { Task } from '../../tasks/model/task';

const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);
export const sameBoard = (left: BoardList[], right: BoardList[]) => same(left, right);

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
  return result;
}

function mergeFields<T extends object>(base: T | undefined, local: T, remote: T): T {
  const result = { ...remote };
  for (const key of Object.keys(local) as (keyof T)[]) {
    // Независимые поля объединяются; при одновременной правке одного поля применяется текущая локальная правка.
    if (base && !same(local[key], base[key])) result[key] = local[key];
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
  return uniqueLayers(mergeItems(base, local, remote, (before, left, right) => ({
    ...mergeFields(before, left, right),
    tasks: mergeItems<Task>(before?.tasks ?? [], left.tasks, right.tasks, mergeFields),
  })));
}

/** Первый перенос добавляет отсутствующие записи, сохраняя актуальные облачные поля и статусы. */
export function importBoard(local: BoardList[], remote: BoardList[]) {
  return mergeBoards([], local, remote);
}
