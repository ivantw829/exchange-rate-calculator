import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures';

const scan = (page: import('@playwright/test').Page) =>
  new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} 主題`, () => {
    test.use({ colorScheme: scheme });

    test('主畫面零違規', async ({ page }) => {
      await page.goto('./');
      await expect(page.locator('#status')).toHaveAttribute('data-state', 'ok');
      const { violations } = await scan(page);
      expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    });

    test('詳情面板零違規', async ({ page }) => {
      await page.goto('./');
      await page.getByRole('button', { name: '日圓詳情與近 30 日走勢' }).click();
      await expect(page.locator('figcaption')).toBeVisible();
      await page.locator('details.data-table summary').click();
      const { violations } = await scan(page);
      expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    });

    test('設定面板零違規', async ({ page }) => {
      await page.goto('./');
      await page.getByRole('button', { name: '設定' }).click();
      await expect(page.getByRole('dialog', { name: '設定' })).toBeVisible();
      await expect(page.getByRole('link', { name: /贊助作者/ })).toHaveAttribute('href', 'https://me.asdtw.org/sponsor');
      const { violations } = await scan(page);
      expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    });
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test(`${scheme === 'light' ? '淺色' : '深色'}：每種色系的設定面板與主畫面零違規`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('./');
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'ok');
    await page.getByRole('button', { name: '設定' }).click();
    for (const name of ['石墨灰', '藍', '紫', '玫瑰', '琥珀']) {
      await page.getByRole('radio', { name, exact: true }).check();
      const { violations } = await scan(page);
      expect(violations, `${name}：${JSON.stringify(violations, null, 2)}`).toEqual([]);
    }
    await page.keyboard.press('Escape');
    for (const id of ['graphite', 'blue', 'purple', 'rose', 'amber']) {
      await page.evaluate((a) => (document.documentElement.dataset.accent = a), id);
      const { violations } = await scan(page);
      expect(violations, `${id} 主畫面：${JSON.stringify(violations, null, 2)}`).toEqual([]);
    }
  });
}

test('放大 200% 時不需要水平捲動', async ({ page }) => {
  await page.setViewportSize({ width: 206, height: 458 }); // 412 寬的手機放大 200%
  await page.goto('./');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ok');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  // 鍵盤太高時不再固定於底部
  await expect(page.locator('#keypad')).toHaveCSS('position', 'static');
});

test('只用鍵盤就能完成換算', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ok');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: '跳到換算結果' })).toBeFocused();
  // 直接打字（焦點不在輸入框時也能輸入）
  await page.locator('body').click({ position: { x: 1, y: 1 } });
  await page.keyboard.type('2');
  await expect(page.locator('#amount')).toBeFocused();
  // 用 Tab 移到美元，按 Enter 改用美元輸入
  const usd = page.locator('.row[data-code="USD"] .row-main');
  await usd.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#input-label')).toHaveText('輸入美元金額');
});

test('螢幕閱讀器會念出換算結果', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'ok');
  await page.getByRole('button', { name: '金額設為 1,000 新臺幣' }).click();
  await expect(page.locator('#announcer')).toContainText('1,000.00 新臺幣，可換 31.25 美元', { timeout: 3000 });
  await expect(page.locator('.row[data-code="USD"] .row-main')).toHaveAccessibleName(/USD 美元\s*，\s*31\.25 美元，匯率 1 USD = 32\.0000 TWD/);
});
