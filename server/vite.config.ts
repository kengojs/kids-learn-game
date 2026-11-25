import { defineConfig } from 'vite';
export default defineConfig({
  build:{ssr:'main.ts',outDir:'../dist-server',emptyOutDir:true,rollupOptions:{output:{format:'es',entryFileNames:'main.js',chunkFileNames:'[name].js'}}},
  ssr:{noExternal:[]},
});
