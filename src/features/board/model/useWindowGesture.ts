import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { constrainBounds, type Bounds } from './board';

type Mode = 'move' | 'resize';
interface Gesture {
  pointerId: number;
  x: number;
  y: number;
  start: Bounds;
  latest: Bounds;
  mode: Mode;
  scale: number;
}

/** Во время жеста меняется только локальный предпросмотр. В модель и localStorage пишем по завершении. */
export function useWindowGesture(bounds: Bounds, onCommit: (bounds: Bounds) => void, scale: number, onStart: () => void) {
  const [preview, setPreview] = useState<Bounds | null>(null);
  const gesture = useRef<Gesture | null>(null);

  function start(event: PointerEvent<HTMLButtonElement>, mode: Mode) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    onStart();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, start: bounds, latest: bounds, mode, scale };
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    // Указатель измеряется в экранных пикселях, а модель — в неизменных координатах полотна.
    const dx = (event.clientX - current.x) / current.scale;
    const dy = (event.clientY - current.y) / current.scale;
    current.latest = constrainBounds(current.mode === 'move'
      ? { ...current.start, x: current.start.x + dx, y: current.start.y + dy }
      : { ...current.start, width: current.start.width + dx, height: current.start.height + dy });
    setPreview(current.latest);
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    gesture.current = null;
    onCommit(current.latest);
    setPreview(null);
  }

  function cancel() {
    gesture.current = null;
    setPreview(null);
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>, mode: Mode) {
    if (event.key === 'Escape') { cancel(); return; }
    const step = event.shiftKey ? 1 : 10;
    const dx = event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0;
    const dy = event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    onCommit(constrainBounds(mode === 'move'
      ? { ...bounds, x: bounds.x + dx, y: bounds.y + dy }
      : { ...bounds, width: bounds.width + dx, height: bounds.height + dy }));
  }

  return { preview, start, move, finish, cancel, keyDown };
}
