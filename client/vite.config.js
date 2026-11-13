import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const serverDir = fileURLToPath(new URL('../server', import.meta.url));

export default defineConfig(({ mode }) => {
  // PORT in server/.env is the single place the API port is configured.
  const apiTarget = `http://localhost:${loadEnv(mode, serverDir, '').PORT || 4080}`;

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      // The browser only ever talks to the Vite origin, so the API needs no CORS setup.
      proxy: {
        '/api': apiTarget,
        '/socket.io': { target: apiTarget, ws: true },
      },
    },
  };
});
