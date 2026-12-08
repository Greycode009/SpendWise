import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { manifestFor } from './pwa-manifest.js';
import { BRANDS, DEFAULT_BRAND } from './src/brand/palettes.js';

const OTHER_BRANDS = Object.keys(BRANDS).filter((b) => b !== DEFAULT_BRAND);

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
      manifest: manifestFor(),
      workbox: {
        // Cache the app shell so the app opens with no connection. Financial
        // data is NOT cached here — it lives in IndexedDB.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        // Vietnamese glyphs are never shown; the browser fetches them on demand if they ever are.
        // Icons for the other brand colours are only fetched when installing in that colour.
        globIgnores: ['screenshots/**', '**/*-vietnamese-*', ...OTHER_BRANDS.map((b) => `icons/${b}/**`)],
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
