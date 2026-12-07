import type { Preview } from '@storybook/react-vite'
import '../src/renderer/src/assets/main.css'

// The app marks its root with `data-theme` and adds the `dark` class for Dark alone (D58, T1911).
// The toolbar's theme does the same here, so a story is drawn in the theme chosen.
const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Theme',
      toolbar: { title: 'Theme', items: ['light', 'grey', 'dark'], dynamicTitle: true }
    }
  },
  initialGlobals: { theme: 'light' },
  decorators: [
    (Story, context) => {
      const theme = String(context.globals['theme'] ?? 'light')
      document.documentElement.dataset['theme'] = theme
      document.documentElement.classList.toggle('dark', theme === 'dark')
      return Story()
    }
  ]
}

export default preview
