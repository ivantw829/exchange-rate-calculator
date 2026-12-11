// 產生社群分享預覽圖 public/og-image.png（1200×630）
// 用法：node scripts/make-og.mjs（需要 macOS 或已安裝 Noto Sans TC 的環境）
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const template = new URL('./og/og.html', import.meta.url);
const out = fileURLToPath(new URL('../public/og-image.png', import.meta.url));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(template.href);
await page.waitForLoadState('networkidle');
await page.screenshot({ path: out, type: 'png' });
await browser.close();
console.log('og image →', out);
