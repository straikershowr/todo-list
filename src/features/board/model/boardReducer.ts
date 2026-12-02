import { tasksReducer, type TaskAction } from '../../tasks/model/tasksReducer';
import { constrainBounds, type BoardList, type Bounds } from './board';

export type BoardAction =
  | { type: 'list-added'; list: BoardList }
  | { type: 'list-removed'; id: string }
  | { type: 'list-renamed'; id: string; title: string }
  | { type: 'bounds-changed'; id: string; bounds: Bounds }
  | { type: 'list-raised'; id: string }
  | { type: 'task-changed'; id: string; action: TaskAction };

function updateList(lists: BoardList[], id: string, update: (list: BoardList) => BoardList): BoardList[] {
  const index = lists.findIndex((list) => list.id === id);
  if (index < 0) return lists;
  const next = update(lists[index]!);
  // Сохранение и React-обновление нужны только при фактическом изменении документа.
  if (next === lists[index]) return lists;
  return lists.map((list, position) => position === index ? next : list);
}

/** Чистая модель полотна; задачи по-прежнему обрабатывает отдельный tasksReducer. */
export function boardReducer(lists: BoardList[], action: BoardAction): BoardList[] {
  switch (action.type) {
    case 'list-added': return [...lists, action.list];
    case 'list-removed': return lists.some((list) => list.id === action.id) ? lists.filter((list) => list.id !== action.id) : lists;
    case 'list-renamed': return updateList(lists, action.id, (list) => list.title === action.title ? list : { ...list, title: action.title });
    case 'bounds-changed': return updateList(lists, action.id, (list) => {
      const bounds = constrainBounds(action.bounds);
      return list.x === bounds.x && list.y === bounds.y && list.width === bounds.width && list.height === bounds.height
        ? list : { ...list, ...bounds };
    });
    case 'task-changed': return updateList(lists, action.id, (list) => {
      const tasks = tasksReducer(list.tasks, action.action);
      return tasks === list.tasks ? list : { ...list, tasks };
    });
    case 'list-raised': {
      const selected = lists.find((list) => list.id === action.id);
      if (!selected || selected.zIndex === Math.max(...lists.map((list) => list.zIndex))) return lists;
      const ordered = [...lists].sort((a, b) => a.zIndex - b.zIndex).filter((list) => list.id !== action.id);
      ordered.push(selected);
      const layers = new Map(ordered.map((list, index) => [list.id, index + 1]));
      // DOM-порядок остаётся стабильным: поднятие окна не прерывает фокус и pointer capture.
      return lists.map((list) => list.zIndex === layers.get(list.id) ? list : { ...list, zIndex: layers.get(list.id)! });
    }
  }
}
