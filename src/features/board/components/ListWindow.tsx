import { Icon } from '../../../shared/ui/Icon';
import { TasksPanel } from '../../tasks/TasksPanel';
import { MAX_LIST_TITLE, type BoardList, type Bounds } from '../model/board';
import { useWindowGesture } from '../model/useWindowGesture';

interface ListWindowProps {
  list: BoardList;
  active: boolean;
  layer: number;
  scale: number;
  onInteract: () => void;
  onSelect: () => void;
  onBounds: (bounds: Bounds) => void;
  onRename: (title: string) => void;
  onRemove: () => void;
  onAddTask: (title: string) => boolean;
  onToggleTask: (id: string) => void;
  onRemoveTask: (id: string) => void;
}

/** Независимое окно списка: геометрия и задачи приходят из модели, жест остаётся локальным. */
export function ListWindow({ list, active, layer, scale, onInteract, onSelect, onBounds, onRename, onRemove, onAddTask, onToggleTask, onRemoveTask }: ListWindowProps) {
  const gesture = useWindowGesture(list, onBounds, scale, onInteract);
  const bounds = gesture.preview ?? list;
  const gestureProps = {
    onPointerMove: gesture.move,
    onPointerUp: gesture.finish,
    onPointerCancel: gesture.cancel,
    onLostPointerCapture: gesture.cancel,
  };

  return (
    <section
      className={`list-window${active ? ' is-selected' : ''}${gesture.preview ? ' is-interacting' : ''}`}
      aria-label={`Список «${list.title}»`}
      data-list-id={list.id}
      style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height, zIndex: layer }}
      onPointerDownCapture={onSelect}
      onFocusCapture={onSelect}
    >
      <header className="window-header">
        <button
          className="window-drag"
          type="button"
          aria-label={`Переместить список «${list.title}»`}
          title="Перетащите список. Стрелки — шаг 10 px, Shift + стрелки — 1 px."
          aria-describedby="board-keyboard-hint"
          onPointerDown={(event) => gesture.start(event, 'move')}
          onKeyDown={(event) => gesture.keyDown(event, 'move')}
          {...gestureProps}
        ><Icon name="grip" /></button>
        <input
          className="window-title"
          aria-label={`Название списка «${list.title}»`}
          key={list.title}
          defaultValue={list.title}
          maxLength={MAX_LIST_TITLE}
          onBlur={(event) => {
            const title = event.currentTarget.value.trim();
            if (title && title !== list.title) onRename(title);
            else event.currentTarget.value = list.title;
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') event.currentTarget.value = list.title;
            if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
          }}
        />
        <button className="button-icon delete-task window-close" type="button" aria-label={`Удалить список «${list.title}»`} title="Удалить список вместе с задачами" onClick={onRemove}>
          <Icon name="close" />
        </button>
      </header>
      <TasksPanel tasks={list.tasks} onAdd={onAddTask} onToggle={onToggleTask} onRemove={onRemoveTask} />
      <button
          className="window-resize"
          type="button"
          aria-label={`Изменить размер списка «${list.title}»`}
          title="Потяните за угол. Стрелки — шаг 10 px, Shift + стрелки — 1 px."
          aria-describedby="board-keyboard-hint"
          onPointerDown={(event) => gesture.start(event, 'resize')}
          onKeyDown={(event) => gesture.keyDown(event, 'resize')}
          {...gestureProps}
      ><Icon name="resize" /></button>
    </section>
  );
}
