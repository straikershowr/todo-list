import { describe, expect, it } from 'vitest';
import { fitContent, getContentBounds, VIEW_BOTTOM_SPACE, VIEW_PADDING } from '../model/boardView';

describe('Масштаб полотна', () => {
  it('вписывает все окна с общим коэффициентом и оставляет место панели управления', () => {
    const lists = [
      { x: 24, y: 24, width: 800, height: 600 },
      { x: 1000, y: 220, width: 400, height: 500 },
    ];
    const bounds = getContentBounds(lists);
    const scale = fitContent(bounds, { width: 320, height: 440 });
    expect(scale).toBeLessThan(1);
    expect((bounds.right - bounds.left) * scale).toBeLessThanOrEqual(320 - VIEW_PADDING * 2);
    expect((bounds.bottom - bounds.top) * scale).toBeLessThanOrEqual(440 - VIEW_PADDING - VIEW_BOTTOM_SPACE);
    expect(lists[0]!.width * scale / (lists[1]!.width * scale)).toBe(2);
  });

  it('не уменьшает одиночное далёкое окно из-за пустого места до него', () => {
    const near = getContentBounds([{ x: 24, y: 24, width: 520, height: 560 }]);
    const far = getContentBounds([{ x: 9000, y: 9000, width: 520, height: 560 }]);
    const viewport = { width: 390, height: 540 };
    expect(fitContent(far, viewport)).toBe(fitContent(near, viewport));
  });

  it('сохраняет относительный размер одиночного списка между телефоном и компьютером', () => {
    const bounds = getContentBounds([{ x: 24, y: 24, width: 520, height: 560 }]);
    const desktop = fitContent(bounds, { width: 1280, height: 900 });
    const mobile = fitContent(bounds, { width: 390, height: 740 });
    expect(520 * desktop / (1280 - VIEW_PADDING * 2)).toBeCloseTo(520 * mobile / (390 - VIEW_PADDING * 2), 5);
  });

  it('оставляет обычный масштаб у пустого полотна и до измерения viewport', () => {
    expect(fitContent(getContentBounds([]), { width: 390, height: 540 })).toBe(1);
    expect(fitContent(getContentBounds([{ x: 24, y: 24, width: 520, height: 560 }]), { width: 0, height: 0 })).toBe(1);
  });
});
