import { useCallback, useEffect, useRef, useState } from 'react';
import { isValidTaskTitle, normalizeTaskTitle, type Task } from '../../tasks/model/task';
import { loadBoard, saveBoard } from '../lib/boardStorage';
import { loadActiveList, saveActiveList } from '../lib/boardSelection';
import { constrainBounds, MAX_LIST_TITLE, type BoardList, type Bounds } from './board';
import { boardReducer, type BoardAction } from './boardReducer';
import { loadSharedCache } from '../../sync/lib/syncStorage';
import { getCloudClient } from '../../sync/lib/cloudClient';
import { useBoardSync } from '../../sync/model/useBoardSync';

/** Единственный источник данных всех окон; выбранный список сохраняется как отдельное предпочтение. */
export function useBoard() {
  const cloudEnabled = Boolean(getCloudClient());
  const [initial] = useState(() => cloudEnabled ? loadSharedCache() : { ...loadBoard(), base: null, importLocal: false });
  const [lists, setLists] = useState(initial.lists);
  const currentLists = useRef(lists);
  const [storageError, setStorageError] = useState(initial.error);
  const [activeId, setActiveId] = useState(() => loadActiveList(initial.lists));
  const lastSelected = useRef(activeId);
  const lastSaved = useRef(lists);
  const replaceLists = useCallback((next: BoardList[]) => {
    currentLists.current = next;
    setLists(next);
  }, []);
  const sync = useBoardSync(initial, replaceLists, setStorageError);

  function dispatch(action: BoardAction) {
    const next = boardReducer(currentLists.current, action);
    if (next === currentLists.current) return;
    // Ref обновляется вместе с командой: сетевой ответ видит и ещё не отрисованные правки React.
    replaceLists(next);
    if (cloudEnabled) sync.change(next);
  }

  useEffect(() => {
    if (!lists.some((list) => list.id === activeId)) setActiveId(lists[0]?.id ?? null);
  }, [lists, activeId]);

  useEffect(() => {
    if (lastSelected.current === activeId) return;
    saveActiveList(activeId);
    lastSelected.current = activeId;
  }, [activeId]);

  useEffect(() => {
    // Включая StrictMode: открытие не перезаписывает повреждённые или ещё не перенесённые данные.
    if (cloudEnabled || lastSaved.current === lists) return;
    try {
      saveBoard(lists);
      lastSaved.current = lists;
      setStorageError(null);
    } catch {
      setStorageError('Не удалось сохранить задачи и расположение списков. Они доступны в этой вкладке, но могут пропасть после обновления страницы.');
    }
  }, [lists, cloudEnabled]);

  function selectList(id: string) {
    if (!lists.some((list) => list.id === id)) return;
    setActiveId(id);
    dispatch({ type: 'list-raised', id });
  }

  function addList(bounds: Bounds) {
    const id = crypto.randomUUID();
    let number = lists.length + 1;
    while (lists.some((list) => list.title === `Список ${number}`)) number++;
    const list: BoardList = {
      ...constrainBounds(bounds), id, title: `Список ${number}`, tasks: [],
      zIndex: Math.max(0, ...lists.map((item) => item.zIndex)) + 1,
    };
    dispatch({ type: 'list-added', list });
    setActiveId(id);
    return id;
  }

  function removeList(id: string) {
    dispatch({ type: 'list-removed', id });
    if (activeId === id) setActiveId(lists.find((list) => list.id !== id)?.id ?? null);
  }

  function renameList(id: string, value: string) {
    const title = value.trim().slice(0, MAX_LIST_TITLE);
    if (title) dispatch({ type: 'list-renamed', id, title });
  }

  function updateBounds(id: string, bounds: Bounds) {
    dispatch({ type: 'bounds-changed', id, bounds });
  }

  function addTask(id: string, value: string) {
    const title = normalizeTaskTitle(value);
    if (!isValidTaskTitle(title)) return false;
    const task: Task = { id: crypto.randomUUID(), title, completed: false, createdAt: new Date().toISOString() };
    dispatch({ type: 'task-changed', id, action: { type: 'added', task } });
    return true;
  }

  function toggleTask(id: string, taskId: string) {
    dispatch({ type: 'task-changed', id, action: { type: 'toggled', id: taskId } });
  }

  function removeTask(id: string, taskId: string) {
    dispatch({ type: 'task-changed', id, action: { type: 'removed', id: taskId } });
  }

  return { lists, activeId, storageError, sync, cloudEnabled, selectList, addList, removeList, renameList, updateBounds, addTask, toggleTask, removeTask };
}
