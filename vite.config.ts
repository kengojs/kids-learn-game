import { defineConfig } from 'vitest/config';

// base './' so the build also works from the file:// URLs Capacitor uses inside the app.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 2500 },
  server: { port: 5174 },
  // the game's pages only: the old prototypes in prototypes/ are not scanned for packages
  optimizeDeps: { entries: ['index.html'] },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
