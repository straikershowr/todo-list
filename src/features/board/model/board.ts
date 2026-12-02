import type { Task } from '../../tasks/model/task';

export interface Point { x: number; y: number }
export interface Bounds extends Point { width: number; height: number }

/** Положение относится к полотну, а порядок слоёв хранится отдельно от порядка задач. */
export interface BoardList extends Bounds {
  id: string;
  title: string;
  zIndex: number;
  tasks: Task[];
}

export const MAX_LIST_TITLE = 60;
export const MIN_WIDTH = 280;
export const MIN_HEIGHT = 340;
export const MAX_WIDTH = 1600;
export const MAX_HEIGHT = 1600;
export const MAX_POSITION = 10000;

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Одинаковые ограничения действуют для мыши, сенсорного ввода, клавиатуры и числовых полей. */
export function constrainBounds(bounds: Bounds): Bounds {
  return {
    x: Math.round(clamp(bounds.x, 0, MAX_POSITION)),
    y: Math.round(clamp(bounds.y, 0, MAX_POSITION)),
    width: Math.round(clamp(bounds.width, MIN_WIDTH, MAX_WIDTH)),
    height: Math.round(clamp(bounds.height, MIN_HEIGHT, MAX_HEIGHT)),
  };
}

export function initialBounds(): Bounds {
  return { x: 24, y: 24, width: 520, height: 560 };
}
