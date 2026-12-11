import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

// mode === 'app'：給 Capacitor 打包 APK 用，使用相對路徑並停用 Service Worker
export default defineConfig(({ mode }) => {
  const isApp = mode === 'app';
  return {
    base: isApp ? './' : '/exchange-rate-calculator/',
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    build: { target: 'es2022' },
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
          theme_color: '#1D4ED8',
          background_color: '#F4F5F8',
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
          navigateFallback: 'index.html',
        },
      }),
    ],
  };
});
