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

async function expectFit(page: Page, selectedOnly = false) {
  await expect.poll(async () => page.evaluate((onlySelected) => {
    const viewport = document.querySelector('.board-viewport')!;
    const frame = viewport.getBoundingClientRect();
    const bottomSpace = viewport.clientWidth <= 800 ? 48 : 64;
    return Array.from(document.querySelectorAll(onlySelected ? '.list-window.is-selected' : '.list-window')).every((window) => {
      const box = window.getBoundingClientRect();
      return box.left >= frame.left - 1 && box.top >= frame.top - 1 &&
        box.right <= frame.left + viewport.clientWidth + 1 &&
        box.bottom <= frame.top + viewport.clientHeight - bottomSpace + 1;
    });
  }, selectedOnly)).toBe(true);
}

async function expectSelectedFillsViewport(page: Page) {
  await expectFit(page, true);
  // Хотя бы одна ось занимает всю доступную область; пропорции другой сохраняются.
  await expect.poll(async () => page.evaluate(() => {
    const viewport = document.querySelector('.board-viewport')!;
    const box = document.querySelector('.list-window.is-selected')!.getBoundingClientRect();
    const bottomSpace = viewport.clientWidth <= 800 ? 48 : 64;
    return Math.max(box.width / (viewport.clientWidth - 24), box.height / (viewport.clientHeight - 12 - bottomSpace));
  })).toBeCloseTo(1, 2);
}

test('на телефоне вписывается первый или последний выбранный список и сохраняется выбор', async ({ page }) => {
  await seedBoard(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expectFit(page);
  await expect(page.getByRole('combobox', { name: 'Выбрать список' })).toHaveValue('wide');
  const saved = await page.evaluate(() => localStorage.getItem('tofo.board.v1'));

  await page.setViewportSize({ width: 320, height: 740 });
  await expectSelectedFillsViewport(page);
  await expect(page.locator('.toolbar-layout')).toBeHidden();
  expect(await page.locator('.board-controls').evaluate((element) => element.getBoundingClientRect().height)).toBeLessThan(60);
  expect(await page.locator('.site-header').evaluate((element) => element.getBoundingClientRect().height)).toBeLessThanOrEqual(50);
  expect(await page.locator('.board-zoom').evaluate((element) => element.getBoundingClientRect().height)).toBeLessThan(40);

  await page.getByRole('combobox', { name: 'Выбрать список' }).selectOption('small');
  await expectSelectedFillsViewport(page);
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Выбрать список' })).toHaveValue('small');
  await expectSelectedFillsViewport(page);
  expect(await page.evaluate(() => localStorage.getItem('tofo.board.v1'))).toBe(saved);

  await page.setViewportSize({ width: 740, height: 390 });
  await expectSelectedFillsViewport(page);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
  await page.getByRole('combobox', { name: 'Масштаб полотна' }).selectOption('1');
  await expect(page.locator('.board-canvas')).toHaveAttribute('data-scale', '1');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expectFit(page);
  expect(await page.evaluate(() => localStorage.getItem('tofo.board.v1'))).toBe(saved);
});

test('ручной масштаб, вписывание выбранного списка и отдельный обзор всех окон', async ({ page }) => {
  await seedBoard(page);
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Масштаб полотна' }).selectOption('0.5');
  await expect(page.locator('.board-canvas')).toHaveAttribute('data-scale', '0.5');
  await page.getByRole('button', { name: 'Увеличить масштаб', exact: true }).click();
  await expect(page.locator('.board-canvas')).toHaveAttribute('data-scale', '0.625');
  await page.getByRole('button', { name: 'Уменьшить масштаб', exact: true }).click();
  await expect(page.locator('.board-canvas')).toHaveAttribute('data-scale', '0.5');
  await page.getByRole('combobox', { name: 'Выбрать список' }).selectOption('small');
  await page.getByRole('button', { name: 'Вписать выбранный список' }).click();
  await expectSelectedFillsViewport(page);
  await page.getByRole('button', { name: 'Показать все списки', exact: true }).click();
  await expectFit(page);
  await page.locator('.board-viewport').evaluate((viewport) => { viewport.scrollTo(9999, 9999); });
  await page.getByRole('button', { name: 'Вписать выбранный список' }).click();
  await expectSelectedFillsViewport(page);
  await page.reload();
  if (await page.evaluate(() => innerWidth <= 800)) await expectSelectedFillsViewport(page);
  else await expectFit(page);
});
