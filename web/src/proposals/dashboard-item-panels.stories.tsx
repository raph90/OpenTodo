import type { Meta, StoryObj } from '@storybook/react-vite'
import { SavedViewRoute } from '../app/SavedViewView'
import { seedInbox, withSeed } from '../app/stories/fixtures'
import { setGoalsOn } from '../lib/goalPrefs'
import { createMeasure, recordReading } from '../lib/measureActions'
import { createView, setPanels } from '../lib/views'

const meta: Meta = { title: 'Proposals/Dashboard item panels', tags: ['no-visual'] }
export default meta

let dashboard: string
export const MorningReview: StoryObj = {
  ...withSeed(async () => {
    await seedInbox()
    await setGoalsOn(true)
    const view = await createView({ name: 'Due today', query: 'today' })
    const measure = await createMeasure({ title: 'Sleep', unit: 'h', format: 'number', places: 1, kind: 'read', direction: 'up' })
    await recordReading(measure, '2026-10-13', 6.5)
    await recordReading(measure, '2026-10-14', 7.5)
    dashboard = await createView({ name: 'Morning review', kind: 'dashboard' })
    await setPanels(dashboard, [view, `measure:${measure}`])
  }),
  render: () => <SavedViewRoute id={dashboard} />,
}
