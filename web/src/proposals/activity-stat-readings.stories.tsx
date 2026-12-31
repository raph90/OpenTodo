import type { Meta, StoryObj } from '@storybook/react-vite'
import { Card } from '../ui'

function Readings({ fold }: { fold: boolean }) {
  const rows = <ul className="divide-y divide-soft">
    <li className="flex justify-between py-2"><span>Today</span><span>2 occasions</span></li>
    <li className="flex justify-between py-2"><span>Yesterday</span><span>Not counted · 1 occasion</span></li>
  </ul>
  return <Card className="max-w-md p-3 text-body tabular-nums">
    <div className="flex justify-between"><span>1 of 14 days counted</span><span>Score: 0</span></div>
    <p className="py-2">2 occasions ÷ 1 × 7 = 14 occasions per week</p>
    {fold ? <details><summary>Days</summary>{rows}</details> : rows}
  </Card>
}

const meta: Meta = { title: 'Proposals/activity-stat-readings', tags: ['no-visual', '!autodocs'] }
export default meta
export const A: StoryObj = { name: 'A: Dated amounts', render: () => <Readings fold={false} /> }
export const B: StoryObj = { name: 'B: Expand days', render: () => <Readings fold /> }
