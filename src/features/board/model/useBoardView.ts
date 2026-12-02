import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
  constrainScale, fitContent, VIEW_PADDING, type ContentBounds, type ViewportSize,
} from './boardView';

/** Масштаб — состояние просмотра. Размеры и координаты списков в хранилище всегда остаются исходными. */
export function useBoardView(viewportRef: RefObject<HTMLDivElement | null>, content: ContentBounds) {
  const [size, setSize] = useState<ViewportSize>({ width: 0, height: 0 });
  const [manualScale, setManualScale] = useState<number | null>(null);
  const previousWidth = useRef(0);
  const pendingScroll = useRef<{ left: number; top: number } | null>(null);
  const scale = manualScale ?? fitContent(content, size);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    function measure() {
      if (!viewport) return;
      const outerWidth = viewport.getBoundingClientRect().width;
      const widthChanged = Math.abs(previousWidth.current - outerWidth) > 1;
      previousWidth.current = outerWidth;
      // Смена устройства/ориентации вписывает всё заново. Полоса прокрутки не считается сменой экрана.
      if (widthChanged) { pendingScroll.current = null; setManualScale(null); }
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
      viewport.scrollTo({ left: content.left * scale, top: content.top * scale, behavior: 'instant' });
    }
  }, [scale, manualScale, size.width, size.height, content.left, content.top, content.right, content.bottom, viewportRef]);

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

  function fitAll() {
    pendingScroll.current = null;
    setManualScale(null);
    // Повторное нажатие возвращает все окна в кадр после ручной прокрутки даже в режиме auto.
    if (manualScale === null) viewportRef.current?.scrollTo({ left: content.left * scale, top: content.top * scale, behavior: 'instant' });
  }
  // Перетаскивание и точное редактирование не должны вызывать автоматическое перецентрирование.
  function freeze() { setManualScale(scale); }

  return { scale, size, automatic: manualScale === null, setScale, fitAll, freeze };
}
