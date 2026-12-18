// stats D4: the Stats tab (rows and empty), a stat's page, its form and its effects editor.
import type { Meta, StoryObj } from '@storybook/react-vite'
import { dailyPoints, statLevels, statPoints, statSummary, type StatData } from '../../lib/statLevel'
import { statViews } from '../../lib/statViews'
import type { Measure, GoalMetricEntry, Effect, HabitTally, Label, Stat, Task } from '../../lib/types'
import { StatDetail } from './StatPage'
import { StatEffectsEditor, type EffectSources } from './StatEffectsEditor'
import { StatForm } from './StatForm'
import { StatsTab } from './StatsTab'
import type { StatView } from './useStatsModel'

const today = '2026-02-01'
const from = '2026-01-01'
const stat = (id: string, title: string, over: Partial<Stat> = {}): Stat => ({
  id, title, icon: null, color: null, kind: 'effort', baseline: 50, lasts: 'weeks', band_bad: 20, band_ok: 40, band_good: 60, band_excellent: 80,
  position: 0, created_at: Date.UTC(2026, 0, 1, 12), deleted_at: null, _clock: {}, ...over,
} as Stat)
const task = (id: string, title: string, over: Partial<Task> = {}): Task => ({ id, title, habit: true, habit_activity: true, habit_step: 1, deleted_at: null, completed_at: null, series_id: null, ...over } as Task)
const effect = (id: string, source_kind: string, source_id: string, target: string, amount: number, over: Partial<Effect> = {}): Effect =>
  ({ id, source_kind, source_id, target_kind: 'stat', target_id: target, trigger: '', amount, threshold: 0, cap: null, position: 0, created_at: 0, deleted_at: null, _clock: {}, ...over }) as Effect
let n = 0
const tally = (series: string, date: string, count: number): HabitTally => ({ id: `t${n++}`, series_id: series, date, device: 'phone', count, _clock: {} } as HabitTally)

const tasks = [task('pizza', 'Pizza'), task('salad', 'Salad'), task('gym', 'Gym', { habit_activity: false })]
const labels = [{ id: 'admin', name: 'admin', deleted_at: null } as Label]
const effects = [
  effect('e1', 'activity', 'pizza', 'nutrition', -3),
  effect('e2', 'activity', 'salad', 'nutrition', 2, { cap: 4 }),
  effect('e3', 'label', 'admin', 'focus', -1, { trigger: 'overdue', cap: -5 }),
]
const tallies = [
  tally('salad', '2026-01-05', 1), tally('salad', '2026-01-08', 2), tally('salad', '2026-01-12', 1), tally('salad', '2026-01-19', 2),
  tally('salad', '2026-01-24', 1), tally('pizza', '2026-01-16', 1), tally('pizza', '2026-01-30', 2), tally('salad', '2026-01-31', 2),
]
const data: StatData = { tasks, tallies, projects: [], labels, measures: [], readings: new Map(), dayOf: (ms) => new Date(ms).toISOString().slice(0, 10) }

function view(s: Stat, weeks = 4): StatView {
  const parts = statPoints(s.id, effects, data, from, today)
  const levels = statLevels(s, from, today, dailyPoints(parts))
  return { stat: s, levels, parts, summary: statSummary(s, levels, parts, weeks, today), effects: effects.filter((e) => e.target_id === s.id) }
}
const nutrition = view(stat('nutrition', 'Nutrition', { icon: 'leaf', color: '#16a34a', baseline: 55 }))
const focus = view(stat('focus', 'Focus', { icon: 'lightbulb', baseline: 38 }))
const fitness = view(stat('fitness', 'Cardio fitness', { icon: 'heart', color: '#dc2626', baseline: 72, lasts: 'months' }))
const sources: EffectSources = { tasks, projects: [], labels, measures: [] }
const back = { label: 'Stats', onClick: () => {} }

const meta: Meta = { title: 'Goals/Stats' }
export default meta
export const List: StoryObj = { render: () => <StatsTab stats={[nutrition, focus, fitness]} weeks={4} onNew={() => {}} /> }
export const Empty: StoryObj = { render: () => <StatsTab stats={[]} weeks={4} onNew={() => {}} /> }
export const Page: StoryObj = { render: () => <StatDetail view={nutrition} stats={[nutrition]} sources={sources} effects={effects} weeks={4} today={today} back={back} /> }
export const Form: StoryObj = { render: () => <StatForm stat={nutrition.stat} onClose={() => {}} /> }
export const Effects: StoryObj = { render: () => <StatEffectsEditor statId="focus" effects={[effects[2]]} sources={sources} /> }

const squat = { id: 'squat', title: 'Squat', kind: 'read', format: 'number', places: 1, unit: 'kg' } as Measure
const strength = stat('strength','Strength',{ kind: 'measured', measure_id: squat.id, zero: 60, hundred: 90, band_bad: 25, band_ok: 50, band_good: 75, band_excellent: 100 })
const health = stat('health','Health',{ kind: 'composite' })
const links = [...effects, effect('e4','stat','strength','health',0,{ weight: 40 }), effect('e5','stat','nutrition','health',0,{ weight: 60 })]
const all = [health,strength,nutrition.stat]
const inputs = { ...sources, measures: [squat], stats: all }
const views = statViews(all,links,{ ...data, measures: [squat], readings: new Map([[squat.id,[{ date: '2026-01-11', value: 90 } as GoalMetricEntry]]]) },today,4)
function detail(id: string) {
  return <StatDetail view={views.find((v) => v.stat.id === id)!} stats={views} sources={inputs} effects={links} weeks={4} today={today} back={back} />
}
export const MeasuredPage: StoryObj = { render: () => detail('strength') }
export const CompositePage: StoryObj = { render: () => detail('health') }
export const MeasuredForm: StoryObj = { render: () => <StatForm stat={strength} sources={inputs} onClose={() => {}} /> }
export const Combined: StoryObj = { render: () => <StatsTab stats={views} sources={inputs} weeks={4} onNew={() => {}} /> }
