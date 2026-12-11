import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';
import pkg from './package.json' with { type: 'json' };

const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// mode === 'app'：給 Capacitor 打包 APK 用，使用相對路徑並停用 Service Worker
export default defineConfig(({ mode }) => {
  const isApp = mode === 'app';
  return {
    base: isApp ? './' : '/exchange-rate-calculator/',
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    build: {
      target: 'es2022',
      // 網頁版另外輸出專案介紹頁 /about/；APK 只需要 App 本體
      rollupOptions: {
        input: {
          main: page('./index.html'),
          ...(isApp ? {} : { about: page('./about/index.html') }),
        } as Record<string, string>,
      },
    },
    plugins: [
      VitePWA({
        disable: isApp,
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: '匯率計算機',
          short_name: '匯率計算機',
          description: '以新臺幣為主的匯率計算機，人民幣、美元、日圓、歐元雙向換算。零廣告、零追蹤。',
          lang: 'zh-Hant-TW',
          theme_color: '#3F3F46',
          background_color: '#F5F5F5',
          display: 'standalone',
          orientation: 'portrait',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
          // 介紹頁的截圖與分享圖不需要離線快取
          globIgnores: ['og-image.png', 'about/**'],
          navigateFallback: 'index.html',
          // 介紹頁是獨立頁面，不要被 App 的離線 fallback 攔截
          navigateFallbackDenylist: [/\/about\//],
        },
      }),
    ],
  };
});
