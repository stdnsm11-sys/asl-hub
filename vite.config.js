import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  build: { target: 'safari15' },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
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
        cleanupOutdatedCaches: true
      }
    })
  ]
});
