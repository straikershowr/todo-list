import type { Page } from '@playwright/test';

/** На телефоне второстепенная панель раскрывается явно, как при обычной работе пользователя. */
export async function openListSettings(page: Page) {
  const toggle = page.getByRole('button', { name: 'Настройки списков', exact: true });
  if (await toggle.isVisible() && await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
}
