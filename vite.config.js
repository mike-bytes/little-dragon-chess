import { defineConfig } from 'vite';
import Vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'url';
import serviceWorkerPlugin from './scripts/vite-plugin-service-worker.js';
import offlineContentPlugin from './scripts/vite-plugin-offline-content.js';

export default defineConfig({
  base: '/little-dragon-chess/',
  plugins: [Vue(), offlineContentPlugin(), serviceWorkerPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        additionalData: '@use "@/styles/variables.scss" as *;',
        javascriptEnabled: true,
      },
    },
  },
});
