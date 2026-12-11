// 以目前的網頁介面拍攝截圖：介紹頁 public/about/*.webp、README 用的 docs/screenshots/*.png 與分享圖素材
// 用法：node scripts/make-screenshots.mjs（使用固定的示範匯率，不連網）
import { createServer } from 'vite';
import { chromium, devices } from '@playwright/test';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

// 示範匯率（1 新臺幣可換的外幣）
const RATES = { USD: 0.030237, JPY: 4.8803, CNY: 0.20221, EUR: 0.027924 };
const OUT = 'public/about';
mkdirSync(OUT, { recursive: true });
mkdirSync('docs/screenshots', { recursive: true });

const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'error' });
await server.listen();
const url = 'http://localhost:5199/exchange-rate-calculator/';

const browser = await chromium.launch();

async function shoot(name, { theme, detail = false }) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'zh-TW', timezoneId: 'Asia/Taipei', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.route('https://open.er-api.com/**', (r) =>
    r.fulfill({ json: { result: 'success', time_last_update_unix: Math.floor(Date.now() / 1000) - 3600, rates: { TWD: 1, ...RATES } } }),
  );
  const fawaz = (r) => {
    const date = r.request().url().match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? '2026-12-10';
    const d = Number(date.slice(-2));
    const w = Math.sin(d / 3) * 0.00009 + d * 0.000006;
    r.fulfill({ json: { date, twd: { usd: RATES.USD - 0.0003 + w, jpy: RATES.JPY, cny: RATES.CNY, eur: RATES.EUR } } });
  };
  await page.route('https://cdn.jsdelivr.net/**', fawaz);
  await page.route('https://*.currency-api.pages.dev/**', fawaz);
  await page.addInitScript((theme) => {
    localStorage.setItem('settings-v1', JSON.stringify({ theme, update: false, checkUpdates: false }));
    localStorage.setItem('session-v1', JSON.stringify({ expr: '1000', active: 'TWD', partner: 'USD' }));
  }, theme);
  await page.goto(url);
  await page.waitForSelector('.row[data-code="USD"]');
  await page.waitForTimeout(400);
  if (detail) {
    await page.click('.row[data-code="USD"] .row-more');
    await page.waitForSelector('#detail-dialog[open] svg');
    await page.waitForTimeout(600);
  }
  const buf = await page.screenshot();
  await sharp(buf).resize(540).webp({ quality: 88 }).toFile(`${OUT}/${name}.webp`);
  await sharp(buf).resize(540).png().toFile(`scripts/og/${name}.png`);
  await sharp(buf).resize(540).png({ compressionLevel: 9 }).toFile(`docs/screenshots/${name}.png`);
  await ctx.close();
  console.log('shot', name);
}

await shoot('light', { theme: 'light' });
await shoot('dark', { theme: 'dark' });
await shoot('detail', { theme: 'light', detail: true });

await browser.close();
await server.close();
