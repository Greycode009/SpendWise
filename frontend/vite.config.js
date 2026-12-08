import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const API_TARGET = process.env.VITE_DEV_API || 'http://localhost:4000';
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
// Shown in Settings so users and support can tell which build is running.
const APP_VERSION = `${pkg.version}+${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}`;

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // New versions download in the background and are activated by
      // <AppUpdater> at a safe moment (never in the middle of a form).
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'SpendWise — Personal Finance',
        short_name: 'SpendWise',
        description: 'Offline-first money tracker: income, expenses, lending and borrowing.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#f6f6f4',
        background_color: '#f6f6f4',
        categories: ['finance', 'productivity'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Add expense', short_name: 'Expense', url: '/add?type=expense', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Add income', short_name: 'Income', url: '/add?type=income', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
        ],
        screenshots: [
          { src: '/screenshots/mobile-dashboard.png', sizes: '1080x2200', type: 'image/png', form_factor: 'narrow', label: 'Dashboard' },
          { src: '/screenshots/mobile-add.png', sizes: '1080x2200', type: 'image/png', form_factor: 'narrow', label: 'Fast entry' },
          { src: '/screenshots/desktop-dashboard.png', sizes: '1440x900', type: 'image/png', form_factor: 'wide', label: 'Dashboard on desktop' },
        ],
      },
      workbox: {
        // Cache the app shell so the app opens with no connection. Financial
        // data is NOT cached here — it lives in IndexedDB.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        globIgnores: ['screenshots/**'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  server: {
    port: 5173,
    host: true,
    proxy: { '/api': API_TARGET },
    fs: { allow: ['..'] },
  },
  preview: {
    port: 4173,
    host: true,
    proxy: { '/api': API_TARGET },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        // Separate long-lived vendor chunks so app updates re-download less.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          data: ['dexie', 'dexie-react-hooks', 'axios'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.{js,jsx}'],
  },
});
