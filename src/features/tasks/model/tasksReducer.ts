import type { Task } from './task';

export type TaskAction =
  | { type: 'added'; task: Task }
  | { type: 'toggled'; id: Task['id'] }
  | { type: 'removed'; id: Task['id'] };

/** Чистые переходы состояния: без браузерных API, генерации ID и изменения исходного массива. */
export function tasksReducer(tasks: Task[], action: TaskAction): Task[] {
  switch (action.type) {
    case 'added':
      return [action.task, ...tasks];
    case 'toggled': {
      // Выполнение обратимо: запись остаётся в массиве, меняется только её статус.
      const index = tasks.findIndex((task) => task.id === action.id);
      if (index < 0) return tasks;
      const next = tasks.slice();
      next[index] = { ...tasks[index]!, completed: !tasks[index]!.completed };
      return next;
    }
    case 'removed':
      // Удаление окончательное: корзины, архива и истории восстановления нет.
      return tasks.some((task) => task.id === action.id) ? tasks.filter((task) => task.id !== action.id) : tasks;
  }
}
