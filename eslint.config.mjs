import { defineConfig } from 'eslint/config'
import tseslint from '@electron-toolkit/eslint-config-ts'
import eslintConfigPrettier from '@electron-toolkit/eslint-config-prettier'
import eslintPluginReact from 'eslint-plugin-react'
import eslintPluginReactHooks from 'eslint-plugin-react-hooks'
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import betterTailwind from 'eslint-plugin-better-tailwindcss'

export default defineConfig(
  { ignores: ['**/node_modules', '**/dist', '**/out', '.claude', 'data', '.design-sync'] },
  tseslint.configs.recommended,
  eslintPluginReact.configs.flat.recommended,
  eslintPluginReact.configs.flat['jsx-runtime'],
  {
    settings: {
      react: {
        version: 'detect'
      }
    }
  },
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': eslintPluginReactHooks,
      'react-refresh': eslintPluginReactRefresh
    },
    rules: {
      ...eslintPluginReactHooks.configs.recommended.rules,
      ...eslintPluginReactRefresh.configs.vite.rules
    }
  },
  // shadcn/ui generated components: keep byte-identical to CLI output
  {
    files: ['src/renderer/src/components/ui/**'],
    rules: {
      '@typescript-eslint/explicit-function-return-type': 'off',
      'react-refresh/only-export-components': 'off'
    }
  },
  // Plain JavaScript scripts have no return types to declare.
  {
    files: ['scripts/**/*.mjs'],
    rules: {
      '@typescript-eslint/explicit-function-return-type': 'off'
    }
  },
  // Accessibility and Tailwind checks on the renderer. Both report as warnings: they were added
  // before the code was brought up to them, and what they find is a list to work through.
  {
    files: ['src/renderer/**/*.tsx'],
    plugins: { 'jsx-a11y': jsxA11y },
    // The recommended set, each rule it turns on kept with its options but reported as a warning.
    rules: Object.fromEntries(
      Object.entries(jsxA11y.flatConfigs.recommended.rules)
        .filter(([, setting]) => (Array.isArray(setting) ? setting[0] : setting) !== 'off')
        .map(([rule, setting]) => [
          rule,
          Array.isArray(setting) ? ['warn', ...setting.slice(1)] : 'warn'
        ])
    )
  },
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    plugins: { 'better-tailwindcss': betterTailwind },
    settings: { 'better-tailwindcss': { entryPoint: 'src/renderer/src/assets/main.css' } },
    rules: {
      // The app's own classes (motion, league styles, page grounds) are plain CSS, not Tailwind's.
      'better-tailwindcss/no-unknown-classes': [
        'warn',
        { ignore: ['^m-', '^lg-', '^metis-', '^page-'] }
      ],
      'better-tailwindcss/no-conflicting-classes': 'warn',
      'better-tailwindcss/no-duplicate-classes': 'warn',
      'better-tailwindcss/no-deprecated-classes': 'warn'
    }
  },
  eslintConfigPrettier
)
