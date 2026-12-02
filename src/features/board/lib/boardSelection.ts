import type { BoardList } from '../model/board';

export const ACTIVE_LIST_KEY = 'tofo.active-list.v1';

/** Настройка просмотра хранится отдельно от задач; устаревший ID возвращает к первому списку. */
export function loadActiveList(lists: BoardList[]): string | null {
  try {
    const saved = window.localStorage.getItem(ACTIVE_LIST_KEY);
    if (lists.some((list) => list.id === saved)) return saved;
  } catch {
    // Недоступное хранилище не мешает выбрать список в текущей вкладке.
  }
  return lists[0]?.id ?? null;
}

export function saveActiveList(id: string | null) {
  try {
    if (id === null) window.localStorage.removeItem(ACTIVE_LIST_KEY);
    else window.localStorage.setItem(ACTIVE_LIST_KEY, id);
  } catch {
    // Это предпочтение интерфейса; ошибки сохранения самих задач обрабатывает useBoard.
  }
}
