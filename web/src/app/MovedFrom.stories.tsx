import type { Meta, StoryObj } from '@storybook/react-vite'
import { MovedFrom } from './MovedFrom'

// A moved occurrence's pill (moved-occurrence-mark): the series date it came from, after the title.
const meta: Meta<typeof MovedFrom> = { title: 'App/Rows/Moved from', component: MovedFrom }
export default meta

export const AfterATitle: StoryObj<typeof MovedFrom> = {
  render: () => (
    <div className="flex max-w-md items-center gap-2 p-4 text-body">
      <span className="truncate">Wash microfiber cloths for Catalina</span>
      <MovedFrom from="2026-12-26" />
    </div>
  ),
}
