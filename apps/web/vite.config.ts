import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const webDir = fileURLToPath(new URL('.', import.meta.url));
// `.env.local` (von `npm run setup`) liegt im Repo-Wurzelverzeichnis.
const envDir = fileURLToPath(new URL('../..', import.meta.url));

// Aufruf aus dem Wurzelverzeichnis: `vite --config apps/web/vite.config.ts` (siehe package.json).
export default defineConfig(({ mode }) => {
  // Vite lädt `.env.[mode].local`: Mit dem Modus „admin“ landete `.env.admin.local` (geheimer
  // Schlüssel) im Build. Nur VITE_-Variablen erreichen den Browser, trotzdem gar nicht erst laden.
  if (mode === 'admin') throw new Error('Der Vite-Modus „admin“ ist gesperrt (.env.admin.local).');
  const env = loadEnv(mode, envDir, 'VITE_');
  return {
    root: webDir,
    envDir,
    base: env.VITE_BASE || '/',
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': 'http://127.0.0.1:3000' },
    },
    preview: { port: 4173, strictPort: true },
    build: { outDir: 'dist', emptyOutDir: true },
  };
});
