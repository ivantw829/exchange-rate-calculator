import { test, expect } from './fixtures';

const row = (page: import('@playwright/test').Page, code: string) =>
  page.locator(`.row[data-code="${code}"] .row-amount`);

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ok');
});

test('預設 1,000 新臺幣換算四種外幣', async ({ page }) => {
  await expect(page.locator('#amount')).toHaveValue('1,000');
  await expect(row(page, 'USD')).toHaveText('31.25');
  await expect(row(page, 'JPY')).toHaveText('4,800');
  await expect(row(page, 'CNY')).toHaveText('225.00');
  await expect(row(page, 'EUR')).toHaveText('28.00');
});

test('計算鍵盤可以輸入算式', async ({ page }) => {
  const kp = page.locator('#keypad');
  for (const name of ['AC 全部清除', '1', '2', '00', '乘', '3']) await kp.getByRole('button', { name, exact: true }).click();
  await expect(page.locator('#amount')).toHaveValue('1,200×3');
  await expect(page.locator('#expr-result')).toHaveText('= 3,600.00');
  await expect(row(page, 'USD')).toHaveText('112.50');
  await kp.getByRole('button', { name: '等於' }).click();
  await expect(page.locator('#amount')).toHaveValue('3,600');
});

test('實體鍵盤輸入與除以零提示', async ({ page }) => {
  await page.locator('#amount').focus();
  await page.keyboard.press('Escape');
  await page.keyboard.type('50/0');
  await expect(page.locator('#expr-result')).toHaveText('無法除以零');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('2');
  await expect(row(page, 'USD')).toHaveText('0.78');
});

test('點選外幣後可以反向換算成新臺幣', async ({ page }) => {
  await page.locator('.row[data-code="USD"] .row-main').click();
  await expect(page.locator('#input-label')).toHaveText('輸入美元金額');
  await expect(page.locator('#amount')).toBeFocused();
  await page.keyboard.type('100');
  await expect(row(page, 'TWD')).toHaveText('3,200.00');
  await expect(row(page, 'JPY')).toHaveText('15,360');
});

test('對調按鈕在新臺幣與外幣之間切換', async ({ page }) => {
  await page.getByRole('button', { name: '對調換算方向，改為輸入美元' }).click();
  await expect(page.locator('.input-code')).toHaveText('USD');
  await expect(row(page, 'TWD')).toHaveText('32,000.00');
  await page.getByRole('button', { name: '對調換算方向，改為輸入新臺幣' }).click();
  await expect(page.locator('.input-code')).toHaveText('TWD');
});

test('常用金額', async ({ page }) => {
  await page.getByRole('button', { name: '金額設為 5,000 新臺幣' }).click();
  await expect(row(page, 'USD')).toHaveText('156.25');
});

test('詳情面板：走勢圖、鍵盤關閉並歸還焦點', async ({ page }) => {
  const opener = page.getByRole('button', { name: '美元詳情與近 30 日走勢' });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: /美元/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('img')).toBeVisible();
  await expect(dialog.locator('figcaption')).toContainText('近 30 日');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('設定：調整貨幣順序並記住', async ({ page }) => {
  await page.getByRole('button', { name: '設定' }).click();
  const down = page.getByRole('button', { name: '下移美元' });
  await down.click();
  await expect(down).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.row').first()).toHaveAttribute('data-code', 'JPY');
  await page.reload();
  await expect(page.locator('.row').first()).toHaveAttribute('data-code', 'JPY');
});

test('設定：切換深色主題', async ({ page }) => {
  await page.getByRole('button', { name: '設定' }).click();
  await page.getByLabel('深色').check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('設定：切換色系並在重新開啟後保留', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'graphite');
  await page.getByRole('button', { name: '設定' }).click();
  await page.getByRole('radio', { name: '紫' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'purple');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'purple');
});

test('網頁版不檢查 GitHub 更新', async ({ page }) => {
  await page.getByRole('button', { name: '設定' }).click();
  await expect(page.getByRole('button', { name: '檢查更新' })).toHaveCount(0);
  await expect(page.locator('#update-banner')).toBeHidden();
});

test('離線時顯示上次的資料', async ({ page }) => {
  await expect(row(page, 'USD')).toHaveText('31.25');
  await page.unrouteAll();
  await page.route(/open\.er-api\.com|jsdelivr|currency-api/, (r) => r.abort('internetdisconnected'));
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('rates-v1')!);
    s.fetchedAt = 0;
    localStorage.setItem('rates-v1', JSON.stringify(s));
  });
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'offline');
  await expect(row(page, 'USD')).toHaveText('31.25');
});

test('沒有網路也沒有快取時顯示錯誤與重試按鈕', async ({ page }) => {
  await page.unrouteAll();
  await page.route(/open\.er-api\.com|jsdelivr|currency-api/, (r) => r.abort('internetdisconnected'));
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'error');
  await expect(page.getByRole('button', { name: '重新取得匯率' })).toBeVisible();
});
