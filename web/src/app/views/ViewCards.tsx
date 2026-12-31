import { useMemo, useState, type ReactNode } from 'react'
import { isListedActivity } from '../../lib/activities'
import { useHabitsEnabled } from '../../lib/habitPrefs'
import { continuedIds, dayKey, editableDay, habitDays, habitGoal, habitRowsOf, habitTarget, isAvoidHabit, isGraduated, isOpenHabit } from '../../lib/habits'
import { hasInstances } from '../../lib/habitTimes'
import { t } from '../../lib/i18n'
import { uuid } from '../../lib/ids'
import { NO_TASKS, useLiveTasks, useTasksOfEveryWorkspace } from '../../lib/liveTasks'
import { useMembershipMapOrLoading, useProjects } from '../../lib/localData'
import { canEditTasks, roleOf } from '../../lib/sharing'
import type { Task } from '../../lib/types'
import { MAX_CARDS, moveCard, viewCard } from '../../lib/viewCards'
import { Combobox, IconButton, Input } from '../../ui'
import { act } from '../actionError'
import { LogDialog } from '../habits/activities/LogDialog'
import { openSetAmount } from '../habits/amountStore'
import { AmountHost } from '../habits/AmountDialog'
import { checkStateOf, onCheck, openHabit } from '../habits/HabitRow'
import { checkInInstanceWithUndo, pickDay } from '../habits/habitUndo'
import { useHabitOptions } from '../habits/useHabitOptions'
import { useInstancesView } from '../habits/useHabitsModel'
import { navigate } from '../router'

interface Props {
  cards: string[]
  editing: boolean
  today: string
  onChange: (cards: string[]) => void
  requireCard?: boolean
}

export function ViewCards(props: Props) {
  const enabled = useHabitsEnabled()
  if (!props.editing && !props.cards.length) return null
  return <Cards {...props} enabled={enabled} />
}

function Cards({ cards, today, onChange, editing, requireCard, enabled }: Props & { enabled: boolean }) {
  const tasks = useLiveTasks() ?? NO_TASKS
  const all = useTasksOfEveryWorkspace() ?? tasks
  const projects = useProjects()
  const memberships = useMembershipMapOrLoading()
  const targets = useMemo(() => {
    const live = new Set(projects.filter((p) => !p.archived).map((p) => p.id))
    const visible = (task: Task) => !task.project_id || live.has(task.project_id)
    const continued = continuedIds(tasks)
    const items = new Map<string, Task>()
    if (enabled) {
      for (const task of all) if (isListedActivity(task) && visible(task)) items.set(`activity:${task.id}`, task)
      for (const task of tasks) if (isOpenHabit(task) && !isGraduated(task) && !continued.has(task.id) && visible(task)) items.set(`habit:${task.id}`, task)
    }
    return items
  }, [all, tasks, projects, enabled])
  const refs = cards.filter((ref) => viewCard(ref)?.id !== 'panel')
  const overrides = cards.filter((ref) => viewCard(ref)?.id === 'panel')
  const change = (next: string[]) => onChange([...next, ...overrides])
  const rows = refs.map((ref, index) => {
    const card = viewCard(ref)
    const task = card && targets.get(`${card.kind}:${card.target}`)
    const name = task?.title || t('Item unavailable')
    const writable = task && (!task.project_id || (memberships && canEditTasks(roleOf(task.project_id, memberships))))
    if (editing) return <li key={card?.id ?? index} className="flex flex-wrap items-center gap-1">
      <span className="min-w-0 flex-1 basis-24 truncate">{name}</span>
      {card && task && <select className="ui-input w-auto text-meta" aria-label={t('Action for {name}', { name })} value={card.action}
        onChange={(e) => change(refs.map((item, i) => i === index ? `${card.id}:${e.target.value}:${card.kind}:${task.id}` : item))}>
        <option value="open">{t('Open details')}</option>
        <option disabled={!writable} value={card.kind === 'activity' ? 'log' : 'check'}>{card.kind === 'activity' ? t('Log activity') : t('Check in')}</option>
      </select>}
      <IconButton icon="arrow-up" label={t('Move {nameOf} earlier', { nameOf: name })} disabled={!index} onClick={() => change(moveCard(refs, index, -1))} />
      <IconButton icon="arrow-down" label={t('Move {nameOf} later', { nameOf: name })} disabled={index === refs.length - 1} onClick={() => change(moveCard(refs, index, 1))} />
      <IconButton icon="x" label={t('Remove {name}', { name })} disabled={requireCard && refs.length === 1} onClick={() => change(refs.filter((_, i) => i !== index))} />
    </li>
    const details = () => card?.kind === 'activity' ? navigate({ view: 'habits', tab: 'activities', activity: card.target }) : task && openHabit(task.id)
    return <li key={card?.id ?? index} className="min-w-0 rounded-card border border-default p-2">
      {!card || !task ? <span className="text-muted">{t('Item unavailable')}</span>
        : card.action === 'open' || !writable ? <button type="button" className="w-full truncate p-2 text-start" onClick={details}>{name}</button>
        : card.kind === 'activity' ? <ActivityCard task={task} today={today} />
        : <HabitCard task={task} tasks={tasks} today={today} />}
    </li>
  })
  if (!editing && !rows.length) return null
  return <div className="mb-3 space-y-2 text-body">
    {editing && cards.length < MAX_CARDS && targets.size > 0 && <Combobox label={t('Add card')} placeholder={t('Find an activity or habit…')}
      source={[...targets.keys()]} getKey={(ref) => ref} getLabel={(ref) => targets.get(ref)!.title}
      onPick={(ref) => change([...refs, `${uuid()}:open:${ref}`])} />}
    {editing && !targets.size && !rows.length && <p className="text-muted">{t('No activities or habits available.')}</p>}
    <ol aria-label={t('Cards')} className={editing ? 'space-y-2' : 'grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3'}>{rows}</ol>
    {!editing && <AmountHost />}
  </div>
}

function Details({ name, onClick }: { name: string; onClick: () => void }) {
  return <IconButton label={t('Open details for {name}', { name })} icon="arrow-right" onClick={onClick} />
}

export function ActivityCard({ task, today, reading }: { task: Task; today: string; reading?: ReactNode }) {
  const [logging, setLogging] = useState(false)
  const memberships = useMembershipMapOrLoading()
  const writable = !task.project_id || (memberships && canEditTasks(roleOf(task.project_id, memberships)))
  return <div className="flex items-center gap-1">
    <button type="button" aria-label={t('Log {title}', { title: task.title })} className="min-w-0 flex-1 rounded-control p-2 text-start hover:bg-sunken"
      disabled={!writable} onClick={() => setLogging(true)}>
      <span className="block truncate font-semibold">{task.title}</span>
      <span className="text-meta text-muted">{t('Log activity')}{reading && <> · {reading}</>}</span>
    </button>
    <Details name={task.title} onClick={() => navigate({ view: 'habits', tab: 'activities', activity: task.id })} />
    {logging && writable && <LogDialog activity={task} mode={{ kind: 'add' }} today={today} onClose={() => setLogging(false)} />}
  </div>
}

function HabitCard({ task, tasks, today }: { task: Task; tasks: Task[]; today: string }) {
  const [date, setDate] = useState<string>()
  const day = date ?? today
  const opts = useHabitOptions()
  const rows = habitRowsOf(tasks)(task)
  const instances = useInstancesView(useMemo(() => [task], [task]))
  const state = checkStateOf(task, rows, today, opts)
  const [cell] = day && day <= today ? habitDays(task, rows, day, day, today, opts) : []
  const key = cell && dayKey(cell)
  const active = !!key && (day === today ? !isAvoidHabit(task) || cell.state !== 'blank' : editableDay(cell, today, !!habitTarget(task)))
  const kept = day === today ? state === 'kept' : cell?.state === 'done' || cell?.state === 'tiny'
  const avoid = isAvoidHabit(task)
  const amount = habitGoal(task) > 0
  const label = avoid ? (kept ? t('Log slip') : t('Clear slip')) : amount ? t('Log amount') : kept ? t('Undo check-in') : t('Check in')
  function check() {
    if (!active || !key) return
    if (day === today) {
      if (state === 'due' && hasInstances(task, instances.timesOf(task))) return act(checkInInstanceWithUndo(task.id, null))
      return act(onCheck(task, state, today))
    }
    if (amount) return openSetAmount(task.id, day)
    act(pickDay(task.id, key, cell.clearOnly ? 'clear' : avoid ? (kept ? 'slipped' : 'clear') : kept ? 'clear' : 'done'))
  }
  return <>
    <div className="flex items-center gap-1">
      <button type="button" className="min-w-0 flex-1 rounded-control p-2 text-start hover:bg-sunken"
        aria-label={avoid || amount ? `${label}: ${task.title}` : t('Check in {title}', { title: task.title })} aria-pressed={amount ? undefined : kept}
        disabled={!active} onClick={check}>
        <span className="block truncate font-semibold">{task.title}</span>
        <span className="text-meta text-muted">{active ? label : t('Not scheduled')}</span>
      </button>
      <Details name={task.title} onClick={() => openHabit(task.id)} />
    </div>
    <Input type="date" className="min-w-0 text-meta" aria-label={t('Day for {name}', { name: task.title })} max={today} value={day}
      onChange={(e) => setDate(e.target.value === today ? undefined : e.target.value)} />
  </>
}
