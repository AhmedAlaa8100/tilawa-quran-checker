import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {unplugin as stylex} from '@stylexjs/unplugin';

// The Flask server (server.py) serves the built site and the API on one port; in development Vite proxies /api to it.
export default defineConfig({
  plugins: [stylex.vite(), react()],
  server: {proxy: {'/api': 'http://127.0.0.1:7860'}},
  build: {chunkSizeWarningLimit: 1500},
});
