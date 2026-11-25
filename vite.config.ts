import { defineConfig } from 'vitest/config';

// base './' so the build also works from the file:// URLs Capacitor uses inside the app.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 2500 },
  server: {
    port: 5174,
    // real backend on 8787 (online-server-spec §1.2); VITE_API=mock skips it
    proxy: { '/api': { target: 'http://[::1]:8787', changeOrigin: true } },
  },
  // the game's pages only: the old prototypes in prototypes/ are not scanned for packages
  optimizeDeps: { entries: ['index.html'] },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
