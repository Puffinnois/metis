import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from '@/components/ui/button'

// The first story, here to prove the workshop draws the app's own components with its styles.
const meta = {
  title: 'ui/Button',
  component: Button,
  args: { children: 'Compare' }
} satisfies Meta<typeof Button>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Outline: Story = { args: { variant: 'outline' } }
export const Ghost: Story = { args: { variant: 'ghost' } }
export const Small: Story = { args: { size: 'sm' } }
