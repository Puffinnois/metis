import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')

// The renderer's own aliases and plugins, so the components compile exactly as they do in the app.
// Not Vite's library mode: that inlines every font into the stylesheet.
export default defineConfig({
  root,
  base: './',
  publicDir: false,
  resolve: { alias: { '@shared': resolve(root, 'src/shared'), '@': resolve(root, 'src/renderer/src') } },
  plugins: [react(), tailwindcss()],
  build: {
    outDir: resolve(here, 'dist'),
    emptyOutDir: true,
    minify: false,
    cssCodeSplit: false,
    rollupOptions: {
      input: resolve(here, 'index.ts'),
      preserveEntrySignatures: 'strict',
      external: [/^react(\/.*)?$/, /^react-dom(\/.*)?$/],
      output: {
        format: 'es',
        entryFileNames: 'index.js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: (asset) =>
          asset.names?.some((n) => n.endsWith('.css')) ? 'metis.css' : 'assets/[name]-[hash][extname]'
      }
    }
  }
})
