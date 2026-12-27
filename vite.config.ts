import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // Ask before switching versions, so an update never reloads the page mid-edit.
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'MoMo Spending Tracker',
        short_name: 'Spending',
        description: 'See where your Mobile Money goes, plan your spending and work out how much to save.',
        display: 'standalone',
        theme_color: '#f5b301',
        background_color: '#f6f7f9',
        categories: ['finance'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // .wasm is SQLite and .mjs is the PDF reader: both are needed offline.
        globPatterns: ['**/*.{js,mjs,css,html,wasm,png}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
  worker: { format: 'es' },
  // Pre-bundling would separate SQLite's loader from its .wasm file.
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  // Served from https://<user>.github.io/spending-tracker/ on GitHub Pages
  base: process.env.GITHUB_ACTIONS ? '/spending-tracker/' : '/',
});
