import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:9001',
      '/ws': { target: 'ws://localhost:9001', ws: true },
      '/health': 'http://localhost:9001',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
