import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Relative paths so the built app works at any address (e.g. https://name.github.io/ilo-study/).
  base: './',
  // Shown in Settings so you can tell which version is running.
  define: { __APP_BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC') },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Cortex',
        short_name: 'Cortex',
        description: 'Retrieval practice built from your own lecture materials.',
        theme_color: '#070a14',
        background_color: '#070a14',
        display: 'standalone',
        // installed as an app: open full screen where the browser allows it
        display_override: ['fullscreen', 'standalone'],
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,mjs,wasm,webp}'],
        // The valley's 3D code, textures and models (about 20 MB) stay out of the install; they are kept the first time it opens.
        // `pictures` is the build's name for what the valley and the fact file share, three.js included: check dist/sw.js if either gains an import.
        globIgnores: ['**/{scene,look,pictures,layout.worker,ValleyPage}-*.js', '**/*.glb', '**/*.webp'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        // OCR engine and language data are fetched from jsDelivr on first OCR use; keep a copy for offline.
        clientsClaim: true, // the very first visit is kept for offline too, without needing a reload; new versions still apply only on Home (main.tsx)
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/.*/,
            handler: 'CacheFirst',
            options: { cacheName: 'ocr-assets', expiration: { maxEntries: 20 } },
          },
          {
            urlPattern: /\/assets\/((scene|look|pictures|layout\.worker)-[^/]+\.js|[^/]+\.(glb|webp))$/,
            handler: 'CacheFirst',
            // names carry a hash, so a kept file is never out of date; a release adds only the files it changed
            options: { cacheName: 'valley', expiration: { maxEntries: 120, purgeOnQuotaError: true } },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
