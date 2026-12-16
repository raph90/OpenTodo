// measures D6: the Measures tab's rows (value, change over the period, sparkline) and its empty state.
import type { Meta, StoryObj } from '@storybook/react-vite'
import type { GoalMetricEntry, Measure } from '../../lib/types'
import { MeasuresTab, Sparkline } from './MeasuresTab'

const today = '2026-02-01'
const measure = (id: string, over: Partial<Measure>): Measure => ({
  id, title: id, unit: '', icon: null, direction: 'up', kind: 'read', format: 'number', places: 1, auto_source: '', auto_scope_kind: '',
  auto_scope_id: null, auto_target_id: null, auto_match: '', position: 0, created_at: 0, deleted_at: null, _clock: {}, ...over,
} as Measure)
let n = 0
const reading = (measureId: string, date: string, value: number, mode = ''): GoalMetricEntry => ({
  id: `r${n++}`, goal_id: '', measure_id: measureId, date, value, mode, note: '', position: 0, created_at: n, deleted_at: null, _clock: {},
} as GoalMetricEntry)
const measures = [
  measure('weight', { title: 'Body weight', unit: 'kg', direction: 'down', position: 1 }),
  measure('savings', { title: 'Savings', unit: '£', kind: 'counted', places: 2, position: 2 }),
  measure('sleep', { title: 'Sleep', format: 'duration', places: 0, position: 3 }),
]
const entries = [
  ...[84, 83.6, 83.1, 82.8, 82.4, 81.9].map((v, i) => reading('weight', `2026-01-${String(4 + i * 5).padStart(2, '0')}`, v)),
  reading('savings', '2026-01-02', 3000, 'set'), reading('savings', '2026-01-20', 50), reading('savings', '2026-02-01', 120),
  ...[420, 455, 400, 470].map((v, i) => reading('sleep', `2026-01-${String(10 + i * 7).padStart(2, '0')}`, v)),
]

const meta: Meta = { title: 'Goals/Measures' }
export default meta
export const List: StoryObj = { render: () => <MeasuresTab measures={measures} goals={[]} entries={entries} tasks={[]} habitOpts={{}} today={today} weeks={4} onNew={() => {}} /> }
export const Empty: StoryObj = { render: () => <MeasuresTab measures={[]} goals={[]} entries={[]} tasks={[]} habitOpts={{}} today={today} weeks={4} onNew={() => {}} /> }
export const Spark: StoryObj = { render: () => <Sparkline values={[84, 83.6, 83.1, 82.8, 82.4, 81.9]} /> }
