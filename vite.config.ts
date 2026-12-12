import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const basePath = process.env.BASE_PATH
  ? `${process.env.BASE_PATH.replace(/\/+$/, '')}/`
  : '/';

export default defineConfig({
  base: basePath,
  plugins: [tailwindcss(), react()],
  resolve: {
    alias: [
      {
        find: 'sqlite-ts-engine/browser',
        replacement: resolve(import.meta.dirname, 'src/lib/sqlite/browser.ts'),
      },
      {
        find: 'sqlite-ts-engine/node',
        replacement: resolve(import.meta.dirname, 'src/lib/sqlite/node.ts'),
      },
      {
        find: 'sqlite-ts-engine',
        replacement: resolve(import.meta.dirname, 'src/lib/sqlite/index.ts'),
      },
    ],
  },
});
