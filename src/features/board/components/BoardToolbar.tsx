import { useId, useState } from 'react';
import { Icon } from '../../../shared/ui/Icon';
import { constrainBounds, MAX_HEIGHT, MAX_POSITION, MAX_WIDTH, MIN_HEIGHT, MIN_WIDTH, type BoardList, type Bounds } from '../model/board';

interface BoardToolbarProps {
  lists: BoardList[];
  selected: BoardList | undefined;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onReveal: () => void;
  onBounds: (bounds: Bounds) => void;
}

const sizes = [
  { value: 'small', label: 'Маленький', width: 300, height: 400 },
  { value: 'medium', label: 'Средний', width: 420, height: 520 },
  { value: 'large', label: 'Большой', width: 600, height: 640 },
];

/** Селекты позволяют найти перекрытое окно, а поля геометрии заменяют жесты при необходимости. */
export function BoardToolbar({ lists, selected, onSelect, onCreate, onReveal, onBounds }: BoardToolbarProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsId = useId();
  const settingsId = useId();
  const preset = sizes.find((size) => size.width === selected?.width && size.height === selected?.height)?.value ?? 'custom';

  return (
    <div className="board-controls">
      <div className="board-toolbar" role="group" aria-label="Управление полотном">
        <div className="toolbar-start">
          <button className="button-primary create-list" type="button" onClick={onCreate}><Icon name="plus" />Новый список</button>
          <label className="toolbar-field"><span>Список</span>
            <select aria-label="Выбрать список" value={selected?.id ?? ''} disabled={!lists.length} onChange={(event) => onSelect(event.target.value)}>
              {!selected && <option value="">Нет списков</option>}
              {lists.map((list) => <option value={list.id} key={list.id}>{list.title}</option>)}
            </select>
          </label>
          <button className="button-secondary toolbar-tools-toggle" type="button" aria-label="Настройки списков" title="Настройки списков" aria-expanded={toolsOpen} aria-controls={toolsId} onClick={() => { setToolsOpen(!toolsOpen); if (toolsOpen) setShowSettings(false); }}><Icon name="settings" /></button>
        </div>
        <div className={`toolbar-layout${toolsOpen ? ' is-open' : ''}`} id={toolsId}>
          <label className="toolbar-field size-field"><span>Размер</span>
            <select aria-label="Размер списка" value={preset} disabled={!selected} onChange={(event) => {
              const size = sizes.find((item) => item.value === event.target.value);
              if (size && selected) onBounds({ ...selected, width: size.width, height: size.height });
            }}>
              <option value="custom" disabled>Свой размер</option>
              {sizes.map((size) => <option value={size.value} key={size.value}>{size.label}</option>)}
            </select>
          </label>
          <button className="button-secondary reveal-list" type="button" aria-label="Показать выбранный список" title="Показать выбранный список" disabled={!selected} onClick={onReveal}><Icon name="locate" /><span>Показать</span></button>
          <button className="button-secondary settings-toggle" type="button" disabled={!selected} aria-expanded={showSettings} aria-controls={settingsId} onClick={() => setShowSettings(!showSettings)}><Icon name="settings" />Параметры</button>
        </div>
        <span className="board-save"><Icon name="shield" />Автосохранение</span>
      </div>
      {showSettings && selected && (
        <div className="board-settings" id={settingsId}>
          <span className="settings-caption">Положение и размер, px</span>
          {([
            { key: 'x', label: 'X', min: 0, max: MAX_POSITION },
            { key: 'y', label: 'Y', min: 0, max: MAX_POSITION },
            { key: 'width', label: 'Ширина', min: MIN_WIDTH, max: MAX_WIDTH },
            { key: 'height', label: 'Высота', min: MIN_HEIGHT, max: MAX_HEIGHT },
          ] as const).map(({ key, label, min, max }) => (
            <label key={`${selected.id}-${key}`} className="geometry-field">{label}
              <input
                key={selected[key]}
                type="number"
                aria-label={label}
                defaultValue={selected[key]}
                min={min} max={max} step="1"
                onBlur={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  if (Number.isFinite(value)) {
                    const bounds = constrainBounds({ ...selected, [key]: value });
                    event.currentTarget.value = String(bounds[key]);
                    onBounds(bounds);
                  } else event.currentTarget.value = String(selected[key]);
                }}
                onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
              />
            </label>
          ))}
          <span className="settings-note">Клик по списку поднимает его на передний план.</span>
        </div>
      )}
    </div>
  );
}
