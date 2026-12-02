import { expect, test, devices, type BrowserContext } from '@playwright/test';

const cloudUrl = process.env.VITE_SUPABASE_URL;
test.skip(!cloudUrl, 'Запускайте через npm run test:e2e: он собирает изолированное тестовое облако.');

test('два браузера автоматически обмениваются прежними задачами без входа и кнопок', async ({ browser, page }) => {
  let cloud = { id: 'main', revision: 1, board: { version: 1, lists: [{
    id: 'my-tasks', title: 'Мои задачи', x: 24, y: 24, width: 520, height: 560, zIndex: 1,
    tasks: [] as { id: string; title: string; completed: boolean; createdAt: string }[],
  }] } };
  const errors: string[] = [];
  const authRequests: string[] = [];

  async function mockCloud(context: BrowserContext) {
    // Проверяем резервную сверку после фокуса; настоящий Realtime проверяется отдельно на публикации.
    await context.routeWebSocket(/\/realtime\/v1\//, (socket) => socket.close());
    await context.route(`${new URL(cloudUrl!).origin}/**`, async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
      let body: unknown;
      if (request.method() === 'OPTIONS') body = {};
      else if (path === '/rest/v1/shared_todo_board') body = cloud;
      else if (path === '/rest/v1/rpc/save_shared_todo_board') {
        const { expected_revision, next_board } = request.postDataJSON() as { expected_revision: number; next_board: typeof cloud.board };
        if (cloud.revision !== expected_revision) body = [];
        else { cloud = { ...cloud, revision: cloud.revision + 1, board: next_board }; body = [cloud]; }
      } else {
        if (path.startsWith('/auth/')) authRequests.push(path);
        throw new Error(`Неожиданный облачный запрос: ${path}`);
      }
      await route.fulfill({ status: 200, headers, body: JSON.stringify(body) });
    });
    context.on('page', (target) => target.on('pageerror', (error) => errors.push(error.message)));
  }

  await mockCloud(page.context());
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    if (!localStorage.getItem('tofo.tasks.v1')) localStorage.setItem('tofo.tasks.v1', JSON.stringify({ version: 1, tasks: [
      { id: 'legacy', title: 'Задача со старого устройства', completed: false, createdAt: '2026-12-02T10:00:00Z' },
    ] }));
  });
  await page.goto('/');
  await expect(page.getByText('Синхронизировано', { exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /войти|синхронизация/i })).toHaveCount(0);
  const phoneContext = await browser.newContext({ ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:4173' });
  try {
    await mockCloud(phoneContext);
    const phone = await phoneContext.newPage();
    await phone.goto('/');
    await expect(phone.getByRole('checkbox', { name: 'Задача со старого устройства' })).not.toBeChecked();
    await expect(phone.locator('.list-window')).toHaveCount(1);
    await phone.getByRole('checkbox', { name: 'Задача со старого устройства' }).check();
    await phone.getByRole('textbox', { name: 'Что нужно сделать?' }).fill('Добавлено с телефона');
    await phone.getByRole('textbox', { name: 'Что нужно сделать?' }).press('Enter');
    await expect(phone.getByText('Синхронизировано', { exact: true })).toBeVisible();
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    await expect(page.getByRole('checkbox', { name: 'Задача со старого устройства' })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Добавлено с телефона' })).toBeVisible();
    await page.getByRole('button', { name: 'Удалить задачу «Задача со старого устройства»' }).click();
    await expect(page.getByText('Синхронизировано', { exact: true })).toBeVisible();
    await phone.evaluate(() => dispatchEvent(new Event('focus')));
    await expect(phone.getByRole('checkbox', { name: 'Задача со старого устройства' })).toHaveCount(0);
    await page.reload();
    await expect(page.getByText('Синхронизировано', { exact: true })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Добавлено с телефона' })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Задача со старого устройства' })).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('tofo.tasks.v1'))).toContain('legacy');
    expect(authRequests).toEqual([]);
    expect(errors).toEqual([]);
  } finally { await phoneContext.close(); }
});
