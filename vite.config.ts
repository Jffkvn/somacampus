import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { phoneAppServiceWorker } from './phone-app/vite-plugin';

export default defineConfig({
  plugins: [react(), phoneAppServiceWorker(path.resolve(__dirname, './phone-app/sw-template.js'))],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@phone': path.resolve(__dirname, './phone-app/src'),
    },
  },
  server: {
    port: 5173,
    host: true,
    allowedHosts: true,
  },
});
