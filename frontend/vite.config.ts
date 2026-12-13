import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    // Local dev: forward /api/* to the Worker running on :8787
    // (`npm run dev` in ../api). In production, Cloudflare Pages routes
    // /api/* to the Worker — see README "Deploy".
    proxy: {
      '/api': 'http://127.0.0.1:8787',
    },
  },
});
