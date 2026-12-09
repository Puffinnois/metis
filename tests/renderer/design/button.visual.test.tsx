import { composeStories } from '@storybook/react-vite'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { THEMES } from '@shared/appearance'
import '@/assets/main.css'
import * as stories from '../../../stories/Button.stories'

/**
 * The first screenshot test: the Button's stories on one sheet, in each theme, compared with the
 * picture kept beside this file. It shows the way for the screens that follow; `npm run test:visual`
 * runs it, and `npm run test:visual -- --update` keeps a new picture after a change that was meant.
 */

const composed = Object.entries(composeStories(stories))

let root: Root | undefined
let host: HTMLElement | undefined

afterEach(() => {
  root?.unmount()
  host?.remove()
})

async function draw(theme: string): Promise<void> {
  document.documentElement.dataset['theme'] = theme
  document.documentElement.classList.toggle('dark', theme === 'dark')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  root.render(
    <div
      data-testid="sheet"
      style={{
        display: 'inline-flex',
        gap: 16,
        padding: 24,
        background: 'var(--paper)',
        alignItems: 'center'
      }}
    >
      {composed.map(([name, Story]) => (
        <Story key={name} />
      ))}
    </div>
  )
  // The fonts are the app's own, bundled: a picture taken before they load shows a fallback.
  await document.fonts.ready
}

describe('Button', () => {
  for (const theme of THEMES) {
    it('looks as kept in ' + theme, async () => {
      await draw(theme)
      await expect.element(page.getByTestId('sheet')).toMatchScreenshot('button-' + theme)
    })
  }
})
