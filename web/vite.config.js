import { defineConfig } from 'vite';

export default defineConfig({
  base: '/NextRead/',
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
