import { defineConfig } from 'vite';

// base './' so the build also works from the file:// URLs Capacitor uses inside the app.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 2500 },
  server: { port: 5174 },
});
