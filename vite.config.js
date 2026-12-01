import { defineConfig } from 'vite';
export default defineConfig({
  root: '.',
  base: './',
  server: { port: 4173 },
  build: { outDir: 'dist', emptyOutDir: true },
});
