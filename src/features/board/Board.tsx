import { useRef } from 'react';
import { Icon } from '../../shared/ui/Icon';
import { BoardToolbar } from './components/BoardToolbar';
import { BoardZoom } from './components/BoardZoom';
import { ListWindow } from './components/ListWindow';
import { initialBounds } from './model/board';
import { useBoard } from './model/useBoard';
import { getBottomSpace, getContentBounds, VIEW_PADDING } from './model/boardView';
import { useBoardView } from './model/useBoardView';
import type { CloudUser } from '../sync/model/useCloudAuth';

/** Полотно связывает окна с моделью; прокрутка и выбранное окно не изменяют содержимое списков. */
export function Board({ user = null }: { user?: CloudUser | null }) {
  const board = useBoard(user);
  const viewportRef = useRef<HTMLDivElement>(null);
  const content = getContentBounds(board.lists);
  const selected = board.lists.find((list) => list.id === board.activeId);
  const view = useBoardView(viewportRef, content, getContentBounds(selected ? [selected] : []));
  // Восстановленный первый список тоже виден поверх соседей без перезаписи сохранённых слоёв.
  const frontLayer = Math.max(0, ...board.lists.map((list) => list.zIndex)) + 1;
  // Запас после выбранного окна позволяет поставить его у верхнего края даже в конце полотна.
  const origin = view.fittingSelected && selected ? selected : { x: 0, y: 0 };
  const width = Math.max(origin.x * view.scale + view.size.width, content.right * view.scale + VIEW_PADDING * 2);
  const height = Math.max(origin.y * view.scale + view.size.height, content.bottom * view.scale + VIEW_PADDING + getBottomSpace(view.size.width));

  function reveal(x: number, y: number, windowWidth: number) {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.scrollTo({
      left: Math.max(0, VIEW_PADDING + x * view.scale - Math.max(VIEW_PADDING, (viewport.clientWidth - windowWidth * view.scale) / 2)),
      top: Math.max(0, y * view.scale), behavior: 'instant',
    });
  }

  function createList() {
    const viewport = viewportRef.current;
    const bounds = initialBounds();
    const origin = {
      x: Math.max(0, ((viewport?.scrollLeft ?? 0) - VIEW_PADDING) / view.scale),
      y: Math.max(0, ((viewport?.scrollTop ?? 0) - VIEW_PADDING) / view.scale),
    };
    const offset = 24 + (board.lists.length % 5) * 28;
    const visibleRight = ((viewport?.scrollLeft ?? 0) + (viewport?.clientWidth ?? window.innerWidth) - VIEW_PADDING) / view.scale;
    const beside = selected && selected.x + selected.width + bounds.width + 48 <= visibleRight;
    bounds.x = beside ? selected.x + selected.width + 24 : origin.x + offset;
    bounds.y = beside ? selected.y : origin.y + offset;
    board.addList(bounds);
    // Размер полотна обновится в следующем кадре; после этого новое окно можно прокрутить в область просмотра.
    if (!view.automatic) requestAnimationFrame(() => reveal(bounds.x, bounds.y, bounds.width));
  }

  return (
    <div className="board-workspace">
      <BoardToolbar
        lists={board.lists} selected={selected} onCreate={createList}
        onSelect={(id) => {
          board.selectList(id);
          if (view.compact) view.fitSelected();
          else { const list = board.lists.find((item) => item.id === id); if (list) reveal(list.x, list.y, list.width); }
        }}
        onReveal={view.fitSelected}
        onBounds={(bounds) => { view.freeze(); if (selected) board.updateBounds(selected.id, bounds); }}
      />
      {board.storageError && <div className="board-error" role="alert"><Icon name="alert" /><p>{board.storageError}</p></div>}
      {user && board.sync.status === 'error' && <div className="board-error" role="status"><Icon name="alert" /><p>Не удалось синхронизировать задачи. Локальные изменения ожидают отправки; повторим при восстановлении связи.</p></div>}
      <div className="board-viewport" ref={viewportRef} tabIndex={0} role="region" aria-label="Полотно со списками" aria-describedby="board-keyboard-hint">
        <div className="board-stage" style={{ width, height, backgroundSize: `${Math.max(16, 24 * view.scale)}px ${Math.max(16, 24 * view.scale)}px` }}>
          <div className="board-canvas" data-scale={view.scale} style={{ width: content.right + 80, height: content.bottom + 80, transform: `translate(${VIEW_PADDING}px, ${VIEW_PADDING}px) scale(${view.scale})` }}>
            {board.lists.map((list) => (
              <ListWindow
                key={list.id} list={list} active={list.id === board.activeId} layer={list.id === board.activeId ? frontLayer : list.zIndex} scale={view.scale} onInteract={view.freeze}
                onSelect={() => { if (list.id !== board.activeId) view.freeze(); board.selectList(list.id); }}
                onBounds={(bounds) => { view.freeze(); board.updateBounds(list.id, bounds); }}
                onRename={(title) => board.renameList(list.id, title)}
                onRemove={() => board.removeList(list.id)}
                onAddTask={(title) => board.addTask(list.id, title)}
                onToggleTask={(id) => board.toggleTask(list.id, id)}
                onRemoveTask={(id) => board.removeTask(list.id, id)}
              />
            ))}
          </div>
        </div>
        {!board.lists.length && <div className="board-empty"><Icon name="list" /><h2>Чистое полотно для ваших дел</h2><p>Создайте первый список и расположите его как удобно.</p><button className="button-primary" type="button" onClick={createList}><Icon name="plus" />Создать список</button></div>}
      </div>
      <BoardZoom scale={view.scale} automatic={view.automatic} fittingSelected={view.fittingSelected} disabled={!board.lists.length} onScale={view.setScale} onFit={view.fitSelected} onOverview={view.fitAll} />
      <div className="board-bottom-bar"><span id="board-keyboard-hint">Тяните за ручку в шапке или угол. Стрелки на ручках: 10 px, с Shift — 1 px.</span><span>Списков: {board.lists.length} · {user ? <span role="status">{board.sync.status === 'saved' ? 'Синхронизировано' : board.sync.status === 'error' ? <button className="sync-retry" type="button" onClick={board.sync.retry}>Повторить синхронизацию</button> : 'Синхронизация…'}</span> : 'Сохраняется в браузере'}</span></div>
    </div>
  );
}
