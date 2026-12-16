import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the Express API runs on :3000; proxying /api keeps everything on one origin,
// so the session cookie works without CORS.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
});
