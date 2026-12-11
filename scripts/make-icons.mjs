// 由 assets/*.svg 產生 PWA 圖示與 @capacitor/assets 需要的來源圖
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

const icon = readFileSync('assets/icon.svg');
const fg = readFileSync('assets/icon-foreground.svg');
const png = (svg, size, out) => sharp(svg, { density: 300 }).resize(size, size).png().toFile(out);

await Promise.all([
  png(icon, 192, 'public/icon-192.png'),
  png(icon, 512, 'public/icon-512.png'),
  png(icon, 512, 'public/icon-maskable-512.png'),
  png(icon, 180, 'public/apple-touch-icon.png'),
  png(icon, 1024, 'assets/icon-only.png'),
  png(fg, 1024, 'assets/icon-foreground.png'),
  sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#F4F4F5' } }).png().toFile('assets/icon-background.png'),
  sharp({ create: { width: 2732, height: 2732, channels: 4, background: '#F5F5F5' } })
    .composite([{ input: await sharp(icon, { density: 300 }).resize(512, 512).png().toBuffer(), gravity: 'center' }])
    .png().toFile('assets/splash.png'),
  sharp({ create: { width: 2732, height: 2732, channels: 4, background: '#0F0F11' } })
    .composite([{ input: await sharp(icon, { density: 300 }).resize(512, 512).png().toBuffer(), gravity: 'center' }])
    .png().toFile('assets/splash-dark.png'),
]);
console.log('icons done');
