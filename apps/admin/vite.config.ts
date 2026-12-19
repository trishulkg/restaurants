import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In production the API serves this app under /staff/, on the same address as the guest app.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/staff/' : '/',
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    // The API finds the restaurant by hostname, so the original Host header must reach it.
    proxy: { '/api': { target: 'http://127.0.0.1:3000', changeOrigin: false } },
  },
}));
