import { test, expect } from './fixtures';

const APK = 'https://github.com/ivantw829/exchange-rate-calculator/releases/download/v9.9.9/app.apk';

test.beforeEach(async ({ page }) => {
  // 網頁版預設不檢查更新，這裡模擬 Android App 的行為
  await page.addInitScript(() => ((window as { __E2E_UPDATES__?: boolean }).__E2E_UPDATES__ = true));
});

test('有新版本時顯示橫幅，關閉後同一版本不再提醒', async ({ page }) => {
  await page.route('https://api.github.com/**', (route) =>
    route.fulfill({
      json: {
        tag_name: 'v9.9.9',
        html_url: 'https://github.com/ivantw829/exchange-rate-calculator/releases/tag/v9.9.9',
        assets: [{ name: 'exchange-rate-calculator-v9.9.9.apk', browser_download_url: APK }],
      },
    }),
  );
  await page.goto('./');
  const banner = page.locator('#update-banner');
  await expect(banner).toBeVisible();
  await expect(banner).toContainText('有新版本 9.9.9');
  await expect(banner.getByRole('link', { name: /下載/ })).toHaveAttribute('href', APK);

  await banner.getByRole('button', { name: /關閉更新提醒/ }).click();
  await expect(banner).toBeHidden();
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ok');
  await expect(banner).toBeHidden();
});

test('設定頁可以手動檢查更新', async ({ page }) => {
  let version = 'v0.0.1';
  await page.route('https://api.github.com/**', (route) => route.fulfill({ json: { tag_name: version, assets: [] } }));
  await page.goto('./');
  await page.getByRole('button', { name: '設定' }).click();
  await expect(page.locator('#update-line')).toHaveText('已是最新版本。');

  version = 'v9.9.9';
  await page.getByRole('button', { name: '檢查更新' }).click();
  await expect(page.locator('#update-line')).toContainText('有新版本 9.9.9');
  await expect(page.getByRole('button', { name: '檢查更新' })).toBeFocused();
});

test('無法連線 GitHub 時不顯示橫幅', async ({ page }) => {
  await page.route('https://api.github.com/**', (route) => route.abort('internetdisconnected'));
  await page.goto('./');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ok');
  await expect(page.locator('#update-banner')).toBeHidden();
});
