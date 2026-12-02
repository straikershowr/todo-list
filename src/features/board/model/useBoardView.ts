import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
  COMPACT_WIDTH, constrainScale, fitContent, MAX_SCALE, VIEW_PADDING, type ContentBounds, type ViewportSize,
} from './boardView';

/** Масштаб — состояние просмотра. Размеры и координаты списков в хранилище всегда остаются исходными. */
export function useBoardView(viewportRef: RefObject<HTMLDivElement | null>, content: ContentBounds, selected: ContentBounds) {
  const [size, setSize] = useState<ViewportSize>({ width: 0, height: 0 });
  const [manualScale, setManualScale] = useState<number | null>(null);
  const [fitMode, setFitMode] = useState<'auto' | 'selected' | 'all'>('auto');
  const previousWidth = useRef(0);
  const pendingScroll = useRef<{ left: number; top: number } | null>(null);
  const compact = size.width > 0 && size.width <= COMPACT_WIDTH;
  const fittingSelected = fitMode === 'selected' || (fitMode === 'auto' && compact);
  const target = fittingSelected ? selected : content;
  const scale = manualScale ?? fitContent(target, size, fittingSelected ? MAX_SCALE : 1);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    function measure() {
      if (!viewport) return;
      const outerWidth = viewport.getBoundingClientRect().width;
      const widthChanged = Math.abs(previousWidth.current - outerWidth) > 1;
      previousWidth.current = outerWidth;
      // Смена устройства/ориентации вписывает всё заново. Полоса прокрутки не считается сменой экрана.
      if (widthChanged) { pendingScroll.current = null; setManualScale(null); setFitMode('auto'); }
      // Открытие экранной клавиатуры не должно уменьшать полотно во время ввода.
      const editing = document.activeElement?.matches('input, textarea, [contenteditable="true"]');
      setSize((current) => {
        const height = editing && !widthChanged ? current.height : viewport.clientHeight;
        return current.width === viewport.clientWidth && current.height === height
          ? current : { width: viewport.clientWidth, height };
      });
    }
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(viewport);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, [viewportRef]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    if (pendingScroll.current) {
      viewport.scrollTo({ ...pendingScroll.current, behavior: 'instant' });
      pendingScroll.current = null;
    } else if (manualScale === null) {
      viewport.scrollTo({ left: target.left * scale, top: target.top * scale, behavior: 'instant' });
    }
  }, [scale, manualScale, fitMode, size.width, size.height, target.left, target.top, target.right, target.bottom, viewportRef]);

  function setScale(value: number) {
    const next = constrainScale(value);
    if (manualScale === next) return;
    const viewport = viewportRef.current;
    if (viewport) {
      // При ручном зуме сохраняем точку в центре экрана, чтобы не терять выбранную область.
      const centerX = (viewport.scrollLeft + viewport.clientWidth / 2 - VIEW_PADDING) / scale;
      const centerY = (viewport.scrollTop + viewport.clientHeight / 2 - VIEW_PADDING) / scale;
      pendingScroll.current = {
        left: Math.max(0, VIEW_PADDING + centerX * next - viewport.clientWidth / 2),
        top: Math.max(0, VIEW_PADDING + centerY * next - viewport.clientHeight / 2),
      };
    }
    setManualScale(next);
  }

  function fit(mode: 'selected' | 'all') {
    pendingScroll.current = null;
    setFitMode(mode);
    setManualScale(null);
    const bounds = mode === 'selected' ? selected : content;
    const next = fitContent(bounds, size, mode === 'selected' ? MAX_SCALE : 1);
    // Повторное нажатие работает и после ручной прокрутки без изменения самого масштаба.
    viewportRef.current?.scrollTo({ left: bounds.left * next, top: bounds.top * next, behavior: 'instant' });
  }
  // Перетаскивание и точное редактирование не должны вызывать автоматическое перецентрирование.
  function freeze() { setManualScale(scale); }

  return { scale, size, compact, fittingSelected, automatic: manualScale === null, setScale, fitSelected: () => fit('selected'), fitAll: () => fit('all'), freeze };
}
