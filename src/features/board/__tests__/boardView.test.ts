import { describe, expect, it } from 'vitest';
import { fitContent, getBottomSpace, getContentBounds, MAX_SCALE, VIEW_PADDING } from '../model/boardView';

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
    expect((bounds.bottom - bounds.top) * scale).toBeLessThanOrEqual(440 - VIEW_PADDING - getBottomSpace(320));
    expect(lists[0]!.width * scale / (lists[1]!.width * scale)).toBe(2);
  });

  it('не уменьшает одиночное далёкое окно из-за пустого места до него', () => {
    const near = getContentBounds([{ x: 24, y: 24, width: 520, height: 560 }]);
    const far = getContentBounds([{ x: 9000, y: 9000, width: 520, height: 560 }]);
    const viewport = { width: 390, height: 540 };
    expect(fitContent(far, viewport)).toBe(fitContent(near, viewport));
  });

  it('вписывает выбранный список во всю доступную ширину телефона', () => {
    const bounds = getContentBounds([{ x: 24, y: 24, width: 520, height: 560 }]);
    const mobile = fitContent(bounds, { width: 390, height: 740 }, MAX_SCALE);
    expect(520 * mobile).toBeCloseTo(390 - VIEW_PADDING * 2, 5);
    const small = getContentBounds([{ x: 24, y: 24, width: 280, height: 340 }]);
    expect(fitContent(small, { width: 390, height: 740 }, MAX_SCALE)).toBeGreaterThan(1);
  });

  it('оставляет обычный масштаб у пустого полотна и до измерения viewport', () => {
    expect(fitContent(getContentBounds([]), { width: 390, height: 540 })).toBe(1);
    expect(fitContent(getContentBounds([{ x: 24, y: 24, width: 520, height: 560 }]), { width: 0, height: 0 })).toBe(1);
  });
});
