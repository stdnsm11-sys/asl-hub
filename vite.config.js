import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// One id per build. The app compares it with /version.json (never cached) to spot a stuck old copy.
const BUILD_ID = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
const versionFile = { name: 'version-file', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) }); } };

export default defineConfig({
  build: { target: 'safari15' },
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [
    versionFile,
    VitePWA({
      registerType: 'prompt', // the app applies updates itself, only at a safe moment (never mid-recording)
      injectRegister: null, // registered in legacy-app.js
      includeAssets: ['icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'My ASL Hub',
        short_name: 'ASL Hub',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F7F5F0',
        theme_color: '#F7F5F0',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true // first visit works offline right away; updates still wait for a safe moment
      }
    })
  ]
});
