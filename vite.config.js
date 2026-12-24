import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import prerender from './scripts/prerender.mjs'
import sizeLimits from './scripts/size-limits.mjs'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), sizeLimits(), prerender()],
  build: {
    chunkSizeWarningLimit: 3000, // scripts/size-limits.mjs has a limit for each page
    rollupOptions: {
      output: {
        // Only the core React runtime gets a named, long-cached chunk.
        // Heavy libraries (charts, spreadsheets, grids) are left to automatic
        // splitting: forcing them into named chunks made the entry import a
        // shared helper from that chunk, so every first visit preloaded the
        // whole library (the spreadsheet chunk alone is ~1 MB gzipped).
        // Left alone, each library loads only with the page that uses it.
        // (Function form — Vite 8/rolldown requires this shape.)
        // Match exact package folders: a loose '/react/' also matched
        // '@fortune-sheet/react/' and dragged the spreadsheet into vendor.
        manualChunks(id) {
          const p = id.replace(/\\/g, '/');
          if (/\/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(p)) return 'vendor';
          return undefined;
        },
      },
    },
  },
})
