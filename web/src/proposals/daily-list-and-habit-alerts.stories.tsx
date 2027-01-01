import type { Meta, StoryObj } from '@storybook/react-vite'
import { Icon, ListGroupHeader } from '../ui'

const meta: Meta = { title: 'Proposals/daily-list-and-habit-alerts', tags: ['no-visual', '!autodocs'] }
export default meta

function DailyList({ shaded }: { shaded: boolean }) {
  return <div className="max-w-3xl bg-surface p-4">
    <ListGroupHeader title="Calendar" count={2} collapsed onToggle={() => {}} />
    <ListGroupHeader title="Today" count={3} />
    {[
      ['Stretch', 'Fitness', '', '12:00'],
      ['Walk', 'Fitness', '15m', '19:00'],
      ['Plan meals', 'Food and meals', '', ''],
    ].map(([name, project, estimate, date]) => (
      <div key={name} className="grid grid-cols-[1fr_1fr_3rem_4rem] items-center gap-2 border-b border-soft p-2 text-meta text-muted">
        <span className="truncate text-body text-default">{name}</span><span className="truncate">{project}</span>
        <span className="text-end">{estimate}</span><span className="text-end">{date}</span>
      </div>
    ))}
    <div className={`mt-4 border-t border-strong pt-2 ${shaded ? 'bg-sunken' : ''}`}>
      <ListGroupHeader title={<><Icon name="check" size="xs" /> Done today</>} className="rounded-control bg-sunken" count={1} collapsed={false} onToggle={() => {}} />
      <div className="p-2 text-body text-muted line-through">Book appointment</div>
    </div>
  </div>
}

export const A: StoryObj = { name: 'A: Shaded heading', render: () => <DailyList shaded={false} /> }
export const B: StoryObj = { name: 'B: Shaded section', render: () => <DailyList shaded /> }
