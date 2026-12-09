import { resolve } from 'path'
import { defineConfig } from 'vitest/config'
import type { BrowserConfigOptions } from 'vitest/node'
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin'
import { playwright } from '@vitest/browser-playwright'
import tailwindcss from '@tailwindcss/vite'
import { slow } from './tests/fixtures/timeouts'

// The design checks run in a real browser (Playwright's Chromium, `npx playwright install chromium`),
// where colours, fonts and layout are the app's own; jsdom computes none of them.
// A new object for each project: Vitest names a project's browser instance in place.
const browser = (): BrowserConfigOptions => ({
  enabled: true,
  headless: true,
  provider: playwright({}),
  instances: [{ browser: 'chromium' }],
  // One size for every screenshot, whatever the machine.
  viewport: { width: 1280, height: 720 }
})

// What the renderer's build gives a page (electron.vite.config.ts): Tailwind and the pictures flag.
// The JSX runtime is named for Vite because no file imports it by name: found mid-run, it makes Vite
// rebuild its dependencies and reload the test.
const rendererBuild = {
  plugins: [tailwindcss()],
  define: { __METIS_PICTURES__: JSON.stringify(true) },
  optimizeDeps: { include: ['react/jsx-dev-runtime'] }
}

export default defineConfig({
  resolve: {
    alias: {
      '@main': resolve('src/main'),
      '@shared': resolve('src/shared'),
      '@': resolve('src/renderer/src')
    }
  },
  // Component tests are .tsx; the root tsconfig is a solution file, so tell esbuild about the runtime.
  esbuild: { jsx: 'automatic' },
  test: {
    // Every time limit is scaled in CI, where a shared runner can be several times slower
    // (`tests/fixtures/timeouts.ts` says what was measured).
    testTimeout: slow(5_000),
    hookTimeout: slow(10_000),
    // One worker per core rather than per thread: at vitest's default (threads - 1) the DuckDB and
    // jsdom files starve each other and cross the 5 s test timeout, a different few each run.
    maxWorkers: '50%',
    // node:sqlite is experimental in Node 22; keep test output clean
    execArgv: ['--disable-warning=ExperimentalWarning'],
    projects: [
      // `npm test`: everything that runs in Node or jsdom.
      {
        extends: true,
        test: {
          name: 'unit',
          // Node by default; a component test opts into jsdom with `// @vitest-environment jsdom`.
          environment: 'node',
          include: ['tests/**/*.test.{ts,tsx}'],
          exclude: ['tests/renderer/design/**'],
          setupFiles: ['tests/fixtures/setup.ts']
        }
      },
      // `npm run test:design`: each story drawn and checked with axe (`.storybook/preview.ts`).
      {
        extends: true,
        plugins: [storybookTest({ configDir: resolve('.storybook') })],
        // Vite is told its dependencies before the run: the stories to scan, and the JSX runtime,
        // which no file imports by name. Left to find one mid-run it rebuilds them all, and the
        // first run on a clean machine (CI's every run) then fails to load axe.
        optimizeDeps: {
          entries: ['stories/**/*.stories.tsx', '.storybook/preview.ts'],
          include: ['react/jsx-dev-runtime']
        },
        test: { name: 'storybook', browser: browser() }
      },
      // `npm run test:design`: the tokens' contrast in every theme, intensity and league style.
      {
        extends: true,
        ...rendererBuild,
        test: {
          name: 'tokens',
          include: ['tests/renderer/design/**/*.tokens.test.ts'],
          browser: browser()
        }
      },
      // `npm run test:visual`: screenshots against the ones kept beside the tests. They are drawn
      // on Linux and compared there only; another system's fonts and rasteriser differ by a pixel.
      {
        extends: true,
        ...rendererBuild,
        test: {
          name: 'visual',
          include: ['tests/renderer/design/**/*.visual.test.tsx'],
          browser: browser()
        }
      }
    ]
  }
})
