import { defineConfig } from 'vitest/config';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

/** the folders whose PNGs have a lossless WebP copy the game downloads instead (tools/art-gen/to_webp.py) */
const WEBP_FOLDERS = ['assets/chars', 'assets/looks'];

/** after the build, drop the PNGs in WEBP_FOLDERS that have a WebP copy: the server and the Android app carry only
   the copy (about 80 MB less); the PNGs stay in public/ as the art source */
function dropPngWithWebp(): Plugin {
  let outDir = 'dist';
  return {
    name: 'drop-png-with-webp',
    apply: 'build',
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
    closeBundle() {
      let n = 0;
      const walk = (dir: string) => {
        if (!existsSync(dir)) return;
        for (const e of readdirSync(dir, { withFileTypes: true })) {
          const f = join(dir, e.name);
          if (e.isDirectory()) walk(f);
          else if (f.endsWith('.png') && existsSync(f.slice(0, -4) + '.webp')) { rmSync(f); n++; }
        }
      };
      for (const d of WEBP_FOLDERS) walk(join(outDir, d));
      if (n) this.info?.(`left out ${n} PNGs that have a WebP copy`);
    },
  };
}

// base './' so the build also works from the file:// URLs Capacitor uses inside the app.
// the server bundle (npm run server:build, an SSR build) needs no copy of public/ (art, audio)
export default defineConfig(({ isSsrBuild }) => ({
  base: './',
  plugins: [dropPngWithWebp()],
  // a dev server of its own can keep its own package cache (VITE_CACHE_DIR), so servers started side by side do not
  // clear each other's node_modules/.vite while scanning
  cacheDir: process.env.VITE_CACHE_DIR || 'node_modules/.vite',
  build: { chunkSizeWarningLimit: 2500, copyPublicDir: !isSsrBuild },
  // the server bundle carries its packages (ts-fsrs and what it uses) inside, so a server needs only Node, no
  // node_modules (deploy/)
  ssr: isSsrBuild ? { noExternal: true } : undefined,
  server: {
    port: 5174,
    // real backend on 8787 (online-server-spec §1.2); VITE_API=mock skips it
    // API_TARGET points a second dev client at another server (e.g. a branch's server on 8789)
    proxy: { '/api': { target: process.env.API_TARGET ?? 'http://[::1]:8787', changeOrigin: true } },
  },
  // the game's pages only: the old prototypes in prototypes/ are not scanned for packages
  optimizeDeps: { entries: ['index.html'] },
  test: { include: ['tests/unit/**/*.test.ts'] },
}));
