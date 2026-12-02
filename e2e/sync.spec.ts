import { expect, test, devices, type BrowserContext, type Page } from '@playwright/test';

const cloudUrl = process.env.VITE_SUPABASE_URL;
// Запускается со сборкой, в которой настроено облако; весь сетевой транспорт изолирован ниже.
test.skip(!cloudUrl, 'Для этого сценария соберите приложение с VITE_SUPABASE_URL и публичным ключом.');

test('два независимых браузера получают прежние задачи через один аккаунт', async ({ browser, page }) => {
  const user = { id: '11111111-1111-4111-8111-111111111111', email: 'owner@example.test', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-02T10:00:00Z' };
  let cloud: { revision: number; board: unknown; user_id: string } | null = null;
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, aud: user.aud, exp: Math.floor(Date.now() / 1000) + 3600 })}.test-signature`;
  const errors: string[] = [];

  async function mockCloud(context: BrowserContext) {
    await context.routeWebSocket(/\/realtime\/v1\//, (socket) => socket.close());
    await context.route(`${new URL(cloudUrl!).origin}/**`, async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
      let body: unknown;
      if (request.method() === 'OPTIONS') body = {};
      else if (path === '/auth/v1/token') body = { access_token: token, refresh_token: 'test-refresh-token', token_type: 'bearer', expires_in: 3600, user };
      else if (path === '/auth/v1/user') body = user;
      else if (path === '/auth/v1/logout') body = {};
      else if (path === '/rest/v1/todo_boards') body = cloud ? [cloud] : [];
      else if (path === '/rest/v1/rpc/save_todo_board') {
        const { expected_revision, next_board } = request.postDataJSON() as { expected_revision: number | null; next_board: unknown };
        if ((cloud?.revision ?? null) !== expected_revision) body = [];
        else { cloud = { user_id: user.id, revision: (expected_revision ?? 0) + 1, board: next_board }; body = [cloud]; }
      } else throw new Error(`Неожиданный облачный запрос: ${path}`);
      await route.fulfill({ status: 200, headers, body: JSON.stringify(body) });
    });
  }

  async function signIn(target: Page) {
    target.on('pageerror', (error) => errors.push(error.message));
    await target.getByRole('button', { name: 'Синхронизация между устройствами' }).click();
    await target.getByRole('textbox', { name: 'Email', exact: true }).fill(user.email);
    await target.getByLabel('Пароль', { exact: true }).fill('test-password-123');
    await target.getByRole('button', { name: 'Войти', exact: true }).click();
    await expect(target.getByText('Синхронизировано', { exact: true })).toBeVisible();
  }

  await mockCloud(page.context());
  await page.addInitScript(() => {
    if (!localStorage.getItem('tofo.tasks.v1')) localStorage.setItem('tofo.tasks.v1', JSON.stringify({ version: 1, tasks: [
      { id: 'legacy', title: 'Задача со старого устройства', completed: false, createdAt: '2026-12-02T10:00:00Z' },
    ] }));
  });
  await page.goto('/');
  await signIn(page);
  const phoneContext = await browser.newContext({ ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:4173' });
  try {
    await mockCloud(phoneContext);
    const phone = await phoneContext.newPage();
    await phone.goto('/');
    await signIn(phone);
    await expect(phone.getByRole('checkbox', { name: 'Задача со старого устройства' })).not.toBeChecked();
    await expect(phone.locator('.list-window')).toHaveCount(1);
    await phone.getByRole('checkbox', { name: 'Задача со старого устройства' }).check();
    await phone.getByRole('textbox', { name: 'Что нужно сделать?' }).fill('Добавлено с телефона');
    await phone.getByRole('textbox', { name: 'Что нужно сделать?' }).press('Enter');
    await expect(phone.getByText('Синхронизировано', { exact: true })).toBeVisible();
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    await expect(page.getByRole('checkbox', { name: 'Задача со старого устройства' })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Добавлено с телефона' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Добавлено с телефона' })).toBeVisible();
    await phone.getByRole('button', { name: 'Мой аккаунт синхронизации' }).click();
    await phone.getByRole('button', { name: 'Выйти на этом устройстве' }).click();
    await expect(phone.getByRole('checkbox')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('tofo.tasks.v1'))).toContain('legacy');
    expect(errors).toEqual([]);
  } finally { await phoneContext.close(); }
});
