import { resolve } from 'node:path'
import type { StorybookConfig } from '@storybook/react-vite'
import tailwindcss from '@tailwindcss/vite'

// The workshop draws the renderer's components outside Electron, so it repeats the renderer's
// part of electron.vite.config.ts: the aliases, the pictures flag and Tailwind.
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  // A local-first app: the workshop reports nothing either.
  core: { disableTelemetry: true },
  stories: ['../stories/**/*.stories.tsx'],
  // @storybook/addon-vitest is installed but not listed: it needs Playwright's browser on the
  // machine (`npx playwright install chromium`) and a browser project in the Vitest config.
  addons: ['@storybook/addon-a11y', '@storybook/addon-mcp'],
  viteFinal: (viteConfig) => ({
    ...viteConfig,
    define: { ...viteConfig.define, __METIS_PICTURES__: JSON.stringify(true) },
    resolve: {
      ...viteConfig.resolve,
      alias: {
        ...viteConfig.resolve?.alias,
        '@shared': resolve('src/shared'),
        '@': resolve('src/renderer/src')
      }
    },
    plugins: [...(viteConfig.plugins ?? []), tailwindcss()]
  })
}

export default config
