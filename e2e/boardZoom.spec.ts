import { expect, test, type Page } from '@playwright/test';

async function seedBoard(page: Page) {
  await page.addInitScript(() => {
    if (localStorage.getItem('tofo.board.v1')) return;
    localStorage.setItem('tofo.board.v1', JSON.stringify({ version: 1, lists: [
      { id: 'wide', title: 'Большой список', x: 24, y: 24, width: 800, height: 600, zIndex: 1, tasks: [] },
      { id: 'small', title: 'Маленький список', x: 1000, y: 220, width: 400, height: 500, zIndex: 2, tasks: [] },
    ] }));
  });
}

async function expectAllFit(page: Page) {
  await expect.poll(async () => page.evaluate(() => {
    const viewport = document.querySelector('.board-viewport')!;
    const frame = viewport.getBoundingClientRect();
    return Array.from(document.querySelectorAll('.list-window')).every((window) => {
      const box = window.getBoundingClientRect();
      return box.left >= frame.left - 1 && box.top >= frame.top - 1 &&
        box.right <= frame.left + viewport.clientWidth + 1 &&
        box.bottom <= frame.top + viewport.clientHeight - 60;
    });
  })).toBe(true);
}

test('все списки пропорционально вписываются при переходе с компьютера на телефон и обратно', async ({ page }) => {
  await seedBoard(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expectAllFit(page);
  const saved = await page.evaluate(() => localStorage.getItem('tofo.board.v1'));
  const desktopScale = Number(await page.locator('.board-canvas').getAttribute('data-scale'));

  await page.setViewportSize({ width: 320, height: 740 });
  await expectAllFit(page);
  const mobileScale = Number(await page.locator('.board-canvas').getAttribute('data-scale'));
  expect(mobileScale).toBeLessThan(desktopScale);
  const wide = await page.locator('[data-list-id="wide"]').boundingBox();
  const small = await page.locator('[data-list-id="small"]').boundingBox();
  expect(wide!.width / small!.width).toBeCloseTo(2, 2);
  expect(await page.evaluate(() => localStorage.getItem('tofo.board.v1'))).toBe(saved);

  await page.setViewportSize({ width: 740, height: 390 });
  await expectAllFit(page);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);

  await page.getByRole('combobox', { name: 'Масштаб полотна' }).selectOption('1');
  await expect(page.locator('.board-canvas')).toHaveAttribute('data-scale', '1');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expectAllFit(page);
  expect(Number(await page.locator('.board-canvas').getAttribute('data-scale'))).toBeCloseTo(desktopScale, 4);
  expect(await page.evaluate(() => localStorage.getItem('tofo.board.v1'))).toBe(saved);
});

test('ручной масштаб, повторное вписывание и поиск списка за пределами экрана', async ({ page }) => {
  await seedBoard(page);
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Масштаб полотна' }).selectOption('0.5');
  await expect(page.locator('.board-canvas')).toHaveAttribute('data-scale', '0.5');
  await page.getByRole('button', { name: 'Увеличить масштаб', exact: true }).click();
  await expect(page.locator('.board-canvas')).toHaveAttribute('data-scale', '0.625');
  await page.getByRole('button', { name: 'Уменьшить масштаб', exact: true }).click();
  await expect(page.locator('.board-canvas')).toHaveAttribute('data-scale', '0.5');
  await page.getByRole('combobox', { name: 'Выбрать список' }).selectOption('small');
  await expect(page.getByRole('textbox', { name: 'Название списка «Маленький список»' })).toBeInViewport();
  await page.getByRole('button', { name: 'Вписать все списки' }).click();
  await expectAllFit(page);
  await page.locator('.board-viewport').evaluate((viewport) => { viewport.scrollTo(9999, 9999); });
  await page.getByRole('button', { name: 'Вписать все списки' }).click();
  await expectAllFit(page);
  await page.reload();
  await expectAllFit(page);
});
