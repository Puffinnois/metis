import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const shared = { '@shared': resolve('src/shared') }

// The pictures build flag (D57, `PICTURES_IN_BUILD` in src/shared/pictures.ts): METIS_PICTURES=off
// builds an app that fetches and shows no logo or headshot.
const define = { __METIS_PICTURES__: JSON.stringify(process.env['METIS_PICTURES'] !== 'off') }

export default defineConfig({
  main: {
    define,
    resolve: { alias: { ...shared, '@main': resolve('src/main') } },
    build: {
      rollupOptions: {
        external: ['node:sqlite'],
        // The stats database runs in a worker thread, bundled beside the main entry.
        input: {
          index: resolve('src/main/index.ts'),
          statsWorker: resolve('src/main/stats/worker.ts'),
          // The links file has a worker of its own (D47).
          linksWorker: resolve('src/main/stats/links/worker.ts')
        }
      }
    }
  },
  preload: {
    define,
    resolve: { alias: shared }
  },
  renderer: {
    define,
    resolve: { alias: { ...shared, '@': resolve('src/renderer/src') } },
    plugins: [react(), tailwindcss()]
  }
})
