import { test as base, type Page } from '@playwright/test';

export const RATES = { USD: 0.03125, JPY: 4.8, CNY: 0.225, EUR: 0.028 };

export async function mockRates(page: Page): Promise<void> {
  await page.route('https://open.er-api.com/**', (route) =>
    route.fulfill({
      json: { result: 'success', time_last_update_unix: Math.floor(Date.now() / 1000) - 3600, rates: { TWD: 1, ...RATES } },
    }),
  );
  const fawaz = (route: import('@playwright/test').Route) => {
    const date = route.request().url().match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? '2026-12-10';
    const day = Number(date.slice(-2));
    route.fulfill({
      json: { date, twd: { usd: 0.031 + day * 0.00001, jpy: 4.8, cny: 0.225, eur: 0.028 } },
    });
  };
  await page.route('https://cdn.jsdelivr.net/**', fawaz);
  await page.route('https://*.currency-api.pages.dev/**', fawaz);
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await mockRates(page);
    await use(page);
  },
});

export { expect } from '@playwright/test';
