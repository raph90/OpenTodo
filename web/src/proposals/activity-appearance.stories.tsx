import type { Meta, StoryObj } from '@storybook/react-vite'
import { HabitTile } from '../app/habits/HabitTile'
import { IconButton, ListGroupHeader } from '../ui'

const examples = [
  { stat: 'Fitness', title: 'Run along the river before work', total: '12.5 km', icon: 'activity', running: true },
  { stat: 'Focus', title: 'Read', total: '30 min', icon: 'book-open', running: false },
]

function Groups({ inset }: { inset: boolean }) {
  return examples.map(({ stat, title, total, icon, running }) => (
    <section key={stat} className={inset ? 'mb-8 rounded-card border border-default px-3' : 'mb-8'}>
      <ListGroupHeader title={stat} bar />
      <div className="row-inset flex items-center gap-3 py-2" data-hue={running ? 'blue' : 'green'}>
        <HabitTile series={{ title, habit_icon: icon }} size="sm" />
        <span className="min-w-0 flex-1 truncate text-body font-medium text-strong">{title}</span>
        <span className="text-body font-medium tabular-nums">{total}</span>
        <IconButton icon={running ? 'square' : 'timer'} label={running ? 'Stop tracking' : 'Start tracking'} />
        <IconButton icon="plus" label="Log" />
      </div>
    </section>
  ))
}

const meta: Meta = { title: 'Proposals/activity-appearance', tags: ['no-visual'] }
export default meta
export const AlignedRows: StoryObj = { render: () => <Groups inset={false} /> }
export const InsetGroups: StoryObj = { render: () => <Groups inset /> }
