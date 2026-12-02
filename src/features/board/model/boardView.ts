import type { Bounds } from './board';

export const VIEW_PADDING = 12;
export const VIEW_BOTTOM_SPACE = 64;
export const MIN_SCALE = 0.01;
export const MAX_SCALE = 2;
export const COMPACT_WIDTH = 800;

export function getBottomSpace(width: number) {
  return width > 0 && width <= COMPACT_WIDTH ? 48 : VIEW_BOTTOM_SPACE;
}

export interface ViewportSize { width: number; height: number }
export interface ContentBounds { left: number; top: number; right: number; bottom: number }

/** Границы всех окон, включая перекрытые. Свободное место до первого окна не влияет на масштаб. */
export function getContentBounds(lists: Bounds[]): ContentBounds {
  if (!lists.length) return { left: 0, top: 0, right: 0, bottom: 0 };
  return {
    left: Math.min(...lists.map((list) => list.x)),
    top: Math.min(...lists.map((list) => list.y)),
    right: Math.max(...lists.map((list) => list.x + list.width)),
    bottom: Math.max(...lists.map((list) => list.y + list.height)),
  };
}

export function constrainScale(scale: number) {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

/** Один коэффициент для обеих осей сохраняет пропорции окон, текста и расстояний. */
export function fitContent(bounds: ContentBounds, viewport: ViewportSize, maximum = 1): number {
  if (!viewport.width || !viewport.height || bounds.right === bounds.left || bounds.bottom === bounds.top) return 1;
  return constrainScale(Math.min(
    maximum,
    Math.max(1, viewport.width - VIEW_PADDING * 2) / (bounds.right - bounds.left),
    Math.max(1, viewport.height - VIEW_PADDING - getBottomSpace(viewport.width)) / (bounds.bottom - bounds.top),
  ));
}
