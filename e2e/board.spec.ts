import { expect, test, type Page } from '@playwright/test';
import { openListSettings } from './helpers';

/** На мобильном проекте отправляем настоящие touch-события через Chromium, на настольном — мышь. */
async function gesture(page: Page, selector: string, dx: number, dy: number, touch: boolean, beforeRelease?: () => Promise<void>) {
  const handle = page.locator(selector);
  await handle.scrollIntoViewIfNeeded();
  const box = await handle.boundingBox();
  if (!box) throw new Error('Ручка окна недоступна');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (touch) {
    const session = await page.context().newCDPSession(page);
    const point = (px: number, py: number) => [{ x: px, y: py, radiusX: 4, radiusY: 4, force: 1, id: 1 }];
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(x, y) });
    for (let step = 1; step <= 4; step++) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x + dx * step / 4, y + dy * step / 4) });
    }
    await beforeRelease?.();
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await beforeRelease?.();
    await page.mouse.up();
  }
}

test('перенос старых задач, перемещение и растягивание сохраняются после перезагрузки', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    localStorage.setItem('tofo.tasks.v1', JSON.stringify({ version: 1, tasks: [{ id: 'legacy', title: 'Прежняя задача', completed: true, createdAt: '2026-12-02T10:00:00.000Z' }] }));
  });
  await page.goto('/');
  await expect(page.getByRole('checkbox', { name: 'Прежняя задача' })).toBeChecked();
  await page.evaluate(() => document.fonts.ready);
  const window = page.locator('[data-list-id="my-tasks"]');
  const initial = await window.evaluate((element) => ({ x: parseInt(element.style.left), y: parseInt(element.style.top), width: parseInt(element.style.width), height: parseInt(element.style.height) }));
  const scale = Number(await page.locator('.board-canvas').getAttribute('data-scale'));
  const touch = testInfo.project.name === 'mobile';
  const dx = touch ? 12 : 90;
  const dy = touch ? 12 : 45;

  await gesture(page, '.window-drag', dx, dy, touch, async () => {
    expect(await page.evaluate(() => localStorage.getItem('tofo.board.v1'))).toBeNull();
  });
  await expect(window).toHaveCSS('left', `${Math.round(initial.x + dx / scale)}px`);
  await expect(window).toHaveCSS('top', `${Math.round(initial.y + dy / scale)}px`);
  await gesture(page, '.window-resize', 12, 12, touch);
  await expect(window).toHaveCSS('width', `${Math.round(initial.width + 12 / scale)}px`);
  await expect(window).toHaveCSS('height', `${Math.round(initial.height + 12 / scale)}px`);
  await page.reload();
  await expect(window).toHaveCSS('left', `${Math.round(initial.x + dx / scale)}px`);
  await expect(window).toHaveCSS('top', `${Math.round(initial.y + dy / scale)}px`);
  await expect(window).toHaveCSS('width', `${Math.round(initial.width + 12 / scale)}px`);
  await expect(window).toHaveCSS('height', `${Math.round(initial.height + 12 / scale)}px`);
  await expect(page.getByRole('checkbox', { name: 'Прежняя задача' })).toBeChecked();
});

test('независимые списки, перекрытие, селекты и точная геометрия', async ({ page }) => {
  await page.goto('/');
  const original = page.getByRole('region', { name: 'Список «Мои задачи»', exact: true });
  await original.getByRole('textbox', { name: 'Что нужно сделать?' }).fill('Личное дело');
  await original.getByRole('textbox', { name: 'Что нужно сделать?' }).press('Enter');
  await page.getByRole('button', { name: 'Новый список' }).click();
  const second = page.getByRole('region', { name: 'Список «Список 2»', exact: true });
  await second.getByRole('textbox', { name: 'Название списка «Список 2»' }).fill('Работа');
  await second.getByRole('textbox', { name: 'Название списка «Список 2»' }).press('Enter');
  const work = page.getByRole('region', { name: 'Список «Работа»', exact: true });
  await work.getByRole('textbox', { name: 'Что нужно сделать?' }).fill('Рабочее дело');
  await work.getByRole('textbox', { name: 'Что нужно сделать?' }).press('Enter');
  await work.getByRole('checkbox').check();
  await expect(original.getByRole('checkbox', { name: 'Рабочее дело' })).toHaveCount(0);

  await page.getByRole('combobox', { name: 'Выбрать список' }).selectOption({ label: 'Мои задачи' });
  await openListSettings(page);
  await page.getByRole('combobox', { name: 'Размер списка' }).selectOption('small');
  await page.getByRole('button', { name: 'Параметры' }).click();
  await page.getByRole('spinbutton', { name: 'X', exact: true }).fill('80');
  await page.getByRole('spinbutton', { name: 'X', exact: true }).press('Enter');
  await page.getByRole('spinbutton', { name: 'Y', exact: true }).fill('70');
  await page.getByRole('spinbutton', { name: 'Y', exact: true }).press('Enter');
  await expect(original).toHaveCSS('left', '80px');
  await expect(original).toHaveCSS('top', '70px');
  await expect(original).toHaveCSS('width', '300px');
  expect(Number(await original.evaluate((element) => element.style.zIndex))).toBeGreaterThan(Number(await work.evaluate((element) => element.style.zIndex)));
  await page.reload();
  await expect(original).toHaveCSS('left', '80px');
  await expect(original).toHaveCSS('top', '70px');
  await expect(original).toHaveCSS('width', '300px');
  await expect(work.getByRole('checkbox', { name: 'Рабочее дело' })).toBeChecked();
  await page.getByRole('combobox', { name: 'Выбрать список' }).selectOption({ label: 'Работа' });
  await work.getByRole('button', { name: 'Удалить список «Работа»' }).click();
  await original.getByRole('button', { name: 'Удалить список «Мои задачи»' }).click();
  await page.reload();
  await expect(page.locator('.list-window')).toHaveCount(0);
  await page.getByRole('button', { name: 'Создать список', exact: true }).click();
  await expect(page.locator('.list-window')).toHaveCount(1);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
});
