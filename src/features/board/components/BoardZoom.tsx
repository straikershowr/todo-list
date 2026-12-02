import { Icon } from '../../../shared/ui/Icon';
import { MAX_SCALE, MIN_SCALE } from '../model/boardView';

interface BoardZoomProps {
  scale: number;
  automatic: boolean;
  disabled: boolean;
  onScale: (scale: number) => void;
  onFit: () => void;
}

const presets = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];

/** Панель остаётся обычного размера на любом масштабе самого полотна. */
export function BoardZoom({ scale, automatic, disabled, onScale, onFit }: BoardZoomProps) {
  const preset = presets.find((value) => Math.abs(value - scale) < 0.0001);
  return (
    <div className="board-zoom" role="group" aria-label="Управление масштабом">
      <button className="button-icon" type="button" aria-label="Уменьшить масштаб" title="Уменьшить масштаб" disabled={disabled || scale <= MIN_SCALE} onClick={() => onScale(scale / 1.25)}><Icon name="minus" /></button>
      <select aria-label="Масштаб полотна" value={preset ?? 'custom'} disabled={disabled} onChange={(event) => onScale(Number(event.target.value))}>
        {preset === undefined && <option value="custom" disabled>{Math.round(scale * 100)}%</option>}
        {presets.map((value) => <option value={value} key={value}>{value * 100}%</option>)}
      </select>
      <button className="button-icon" type="button" aria-label="Увеличить масштаб" title="Увеличить масштаб" disabled={disabled || scale >= MAX_SCALE} onClick={() => onScale(scale * 1.25)}><Icon name="plus" /></button>
      <button className="zoom-fit" type="button" aria-label="Вписать все списки" title="Вписать все списки в экран" aria-pressed={automatic} disabled={disabled} onClick={onFit}><Icon name="fit" />Вписать</button>
    </div>
  );
}
