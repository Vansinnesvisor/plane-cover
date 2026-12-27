import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [vue(), viteSingleFile()],
  build: {
    rollupOptions: {
      output: {
        // Воркер инлайнится в основной банкл через Blob (см. src/workers/),
        // поэтому отдельный формат вывода для воркеров не требуется.
        // Используем IIFE-совместимый инлайн-режим для file:// протокола.
      },
    },
  },
});
