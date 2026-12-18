// New habit, Make it a habit and Edit (OpenSpec changes habits-home D9 and
// habits-polish D4): a side drawer with title, frequency, amount, minimum on hard
// days, routine trigger, visual part-of-day picker, times with their reminder (habit-times D7)
// and colour.
import { useState, type FormEvent } from 'react'
import { createHabit, habitRuleProblem, makeHabit, proposedRule, type HabitInput } from '../../lib/habitActions'
import { habitTimesOf, normaliseTimes, remindBeforeOf, type RemindBefore } from '../../lib/habitTimes'
import { t } from '../../lib/i18n'
import { useTask, useLoadedReminderRows } from '../../lib/localData'
import type { Reminder, Task } from '../../lib/types'
import { Button, Checkbox, Dialog, Field, HUES, hueFor, Icon, IconPicker, type IconName, Input, Menu, Switch } from '../../ui'
import { hueName } from '../../lib/colourNames'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { closeHabitForm, useHabitForm, type HabitFormRequest } from './habitFormStore'
import { DAY_LABEL, DAYS, oftenOf, partOf, type Often, type Part } from './habitRule'
import { HabitTimesField } from './HabitTimesField'
import { HabitTile } from './HabitTile'
import { ActivityFields, useActivityFields } from './ActivityFields'
import { HabitMeasureFields, useHabitMeasureDraft } from './HabitMeasureFields'

const PART_TILES: { id: Part; label: () => string; icon: IconName }[] = [
  { id: 'morning', label: () => t('Morning'), icon: 'sunrise' },
  { id: 'afternoon', label: () => t('Afternoon'), icon: 'sun' },
  { id: 'evening', label: () => t('Evening'), icon: 'moon' },
  { id: 'any', label: () => t('Any time'), icon: 'clock' },
]

export function HabitFormDialog({ req, task, reminders = [] }: { req: HabitFormRequest; task: Task | null; reminders?: readonly Reminder[] }) {
  const start = proposedRule(task)
  const first = oftenOf(start)
  const [title, setTitle] = useState(task?.title ?? req.title ?? '')
  const [often, setOften] = useState<Often>(task?.habit_target && (task.habit_period === 'week' || task.habit_period === 'month') ? task.habit_period : first.often)
  const [days, setDays] = useState<string[]>(first.days.length ? first.days : ['mon', 'wed', 'fri'])
  const [other, setOther] = useState(first.often === 'other' ? start : '')
  const [tiny, setTiny] = useState(task?.habit_tiny ?? '')
  const [anchor, setAnchor] = useState(task?.habit_anchor ?? '')
  const [part, setPart] = useState<Part>(partOf(task))
  const [color, setColor] = useState(task?.habit_color ?? '')
  const [icon, setIcon] = useState(task?.habit_icon ?? '')
  const [times, setTimes] = useState(String(task?.habit_target || 3))
  const [goal, setGoal] = useState(task?.habit_amount ? String(task.habit_amount) : '')
  const [unit, setUnit] = useState(task?.habit_unit ?? '')
  const [step, setStep] = useState(String(task?.habit_step || 1))
  // A measured habit (habit-measure D5): a number a day in its unit; not with a daily target.
  const [measure, setMeasure] = useState(!!task?.habit_measure && !task?.habit_amount)
  const [linkDraft, setLinkDraft] = useState<Record<string, string | null>>({})
  const links = useHabitMeasureDraft(task?.id ?? '', linkDraft)
  const activityFields = useActivityFields(task?.id ?? '')
  const own = reminders.filter((r) => r.task_id === task?.id)
  const shownTimes = task ? habitTimesOf(task, own) : []
  const [at, setAt] = useState<(string | null)[]>(shownTimes)
  // A habit without times reminds at the time once one is added (D5).
  const shownBefore: RemindBefore = task && shownTimes.length ? remindBeforeOf(task, own) : 0
  const [before, setBefore] = useState<RemindBefore>(shownBefore)
  const [ask, setAsk] = useState(!!task?.habit_ask)
  const [tried, setTried] = useState(habitRuleProblem(start) === 'after-completion')
  const periodic = often === 'week' || often === 'month'
  const rule = often === 'daily' || periodic ? 'every day' : often === 'days' ? `every ${DAYS.filter((d) => days.includes(d)).join(', ')}` : other
  const count = Number(times)
  const problem = (often === 'days' && days.length === 0) || (periodic && !(count >= 1 && count <= (often === 'week' ? 7 : 31))) ? 'invalid' : habitRuleProblem(rule)
  const ruleError = !tried || !problem ? undefined
    : problem === 'after-completion' ? t('A habit repeats on the calendar. Choose a rule such as every day.')
      : periodic ? t('Choose how many times, from 1 to {max}.', { max: often === 'week' ? 7 : 31 }) : t('Type a rule such as every weekday.')
  const timesError = tried && sameTimes(at) ? t('Choose different times.') : undefined
  const making = !!req.taskId
  const editing = making && !!task?.habit

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!title.trim() || problem || sameTimes(at) || links.invalid) return
    const amount = measure ? 0 : Number(goal)
    const input: HabitInput = {
      title, rule, tiny, anchor, part: part === 'any' ? null : part, color, icon,
      target: periodic ? { count, period: often } : null,
      amount: !periodic && amount > 0 ? { goal: amount, unit, step: Number(step) > 0 ? Number(step) : 1, ask } : null,
      measure: measure ? { unit } : null,
      measureLinks: links.edits,
      activityLinks: activityFields.edits,
      ...timesInput(at, before, shownTimes, shownBefore),
    }
    act((async () => {
      const r = making && task ? await makeHabit(task.id, input) : await createHabit(input)
      if (r?.entry) showUndoToast(r.label, r.entry.id)
      closeHabitForm()
    })())
  }

  const freqOptions: { id: Often; label: string }[] = [
    { id: 'daily', label: t('Every day') },
    { id: 'days', label: t('Specific days') },
    { id: 'week', label: t('Times per week') },
    { id: 'month', label: t('Times per month') },
  ]

  return (
    <Dialog
      placement="side"
      size="md"
      title={editing ? t('Edit habit') : making ? t('Make it a habit') : t('New habit')}
      onClose={closeHabitForm}
      testId="habit-form"
      footer={(
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={closeHabitForm}>{t('Cancel')}</Button>
          <Button type="submit" form="habit-drawer-form" variant="primary" size="sm" disabled={!title.trim()} data-habit-save>
            {editing ? t('Save') : making ? t('Make it a habit') : t('Create habit')}
          </Button>
        </div>
      )}
    >
      <form id="habit-drawer-form" className="space-y-5 pb-6" onSubmit={submit} data-habit-form>
        <Field label={t('Title')}>
          <Input autoFocus value={title} maxLength={500} placeholder={t('e.g. Read 10 minutes')} onChange={(e) => setTitle(e.target.value)} data-habit-title />
        </Field>

        <Field label={t('How often')} error={ruleError}>
          <div className="space-y-3" data-habit-often>
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t('How often')}>
              {freqOptions.map((opt) => {
                const active = often === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setOften(opt.id)}
                    className={`rounded-control border px-3 py-2 text-start text-body transition-colors ${active ? 'border-accent bg-selected font-medium text-strong' : 'border-default bg-surface text-default hover:bg-hover'}`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>

            {often === 'days' && (
              <div className="grid grid-cols-7 gap-1.5" role="group" aria-label={t('Days of the week')}>
                {DAYS.map((d) => {
                  const active = days.includes(d)
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={active}
                      data-habit-day={d}
                      onClick={() => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))}
                      className={`flex h-9 items-center justify-center rounded-full border text-meta font-medium transition-colors ${active ? 'border-accent bg-accent text-surface' : 'border-default bg-surface text-muted hover:bg-hover hover:text-default'}`}
                    >
                      {DAY_LABEL[d]()}
                    </button>
                  )
                })}
              </div>
            )}

            {periodic && (
              <div className="flex flex-wrap items-center gap-2 rounded-control border border-default bg-surface p-2.5">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={often === 'week' ? 7 : 31}
                  value={times}
                  onChange={(e) => setTimes(e.target.value)}
                  aria-label={often === 'week' ? t('Times per week') : t('Times per month')}
                  className="w-20"
                  data-habit-times
                />
                <span className="text-body text-muted">{often === 'week' ? t('times per week') : t('times per month')}</span>
                <div className="ms-auto flex gap-1">
                  {(often === 'week' ? [2, 3, 4, 5] : [4, 8, 12, 20]).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setTimes(String(n))}
                      className={`rounded-control px-2 py-1 text-meta tabular-nums transition-colors ${Number(times) === n ? 'bg-selected font-medium text-strong' : 'text-muted hover:bg-hover'}`}
                    >
                      {n}×
                    </button>
                  ))}
                </div>
              </div>
            )}

            {often === 'other' ? (
              <Input value={other} onChange={(e) => setOther(e.target.value)} placeholder="every weekday" aria-label={t('Repeat rule')} data-habit-rule />
            ) : (
              <button type="button" onClick={() => setOften('other')} className="text-meta text-muted underline-offset-2 hover:text-default hover:underline">
                {t('Use a custom repeat rule…')}
              </button>
            )}
          </div>
        </Field>

        {!periodic && !measure && (
          <Field label={t('Daily target (optional)')} hint={t('Leave blank for a simple yes/no check-in.')}>
            <div className="space-y-2" data-habit-amount>
              <div className="grid grid-cols-2 gap-2">
                <Input type="number" inputMode="decimal" min={0} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="8" aria-label={t('Amount per day')} data-habit-goal />
                <Input value={unit} maxLength={40} onChange={(e) => setUnit(e.target.value)} placeholder={t('glasses')} aria-label={t('Unit')} data-habit-unit />
              </div>
              {Number(goal) > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-meta text-muted">{t('Each check-in adds')}</span>
                  <Input type="number" inputMode="decimal" min={0} value={step} onChange={(e) => setStep(e.target.value)} aria-label={t('Each check adds')} placeholder="1" className="w-24" data-habit-step />
                </div>
              )}
              {Number(goal) > 0 && <Checkbox label={t('Ask how much at each check-in')} checked={ask} onChange={(e) => setAsk(e.target.checked)} data-habit-ask />}
            </div>
          </Field>
        )}

        {!(Number(goal) > 0 && !periodic) && (
          <div className="space-y-2" data-habit-measure>
            <Switch checked={measure} onChange={setMeasure} label={t('Log a number at check-in')} />
            {measure && (
              <Input value={unit} maxLength={40} onChange={(e) => setUnit(e.target.value)} placeholder={t('pages')} aria-label={t('Unit')} className="w-40" data-habit-measure-unit />
            )}
          </div>
        )}

        <HabitMeasureFields fields={links.fields} change={(id, text) => setLinkDraft((old) => ({ ...old, [id]: text }))} />
        <ActivityFields {...activityFields} />

        <Field label={t('Part of the day')}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={t('Part of the day')} data-habit-part>
            {PART_TILES.map((tile) => {
              const active = part === tile.id
              return (
                <button
                  key={tile.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPart(tile.id)}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-card border px-2 py-3 text-meta transition-colors ${active ? 'border-accent bg-selected font-medium text-strong' : 'border-default bg-surface text-muted hover:bg-hover hover:text-default'}`}
                >
                  <Icon name={tile.icon} size="sm" />
                  <span>{tile.label()}</span>
                </button>
              )
            })}
          </div>
        </Field>

        <Field
          label={t('Routine trigger (habit stacking)')}
          hint={t('Tie this habit to something you already do every day so you remember automatically.')}
        >
          <Input value={anchor} maxLength={200} onChange={(e) => setAnchor(e.target.value)} placeholder={t('After morning coffee')} data-habit-anchor />
        </Field>

        <Field
          label={t('Minimum on hard days (tiny version)')}
          hint={t('A 2-minute fallback that still counts and keeps your streak alive when energy is low.')}
        >
          <Input value={tiny} maxLength={200} onChange={(e) => setTiny(e.target.value)} placeholder={t('Just 2 minutes')} data-habit-tiny />
        </Field>

        <HabitTimesField times={at} onTimes={setAt} before={before} onBefore={setBefore} error={timesError}
          explain={normaliseTimes(at.filter((x): x is string => !!x)).length >= 2 && (periodic || !(Number(goal) > 0))} />

        <HabitColours value={color} onPick={setColor} />
        <HabitIcon title={title} icon={icon} color={color} onPick={setIcon} />
      </form>
    </Dialog>
  )
}

/** Whether two of the times are the same (the form refuses them, D7). */
function sameTimes(times: readonly (string | null)[]): boolean {
  const set = times.filter((x): x is string => !!x)
  return new Set(set).size !== set.length
}

/**
 * Times and Remind as the form's input (habit-times D7): both when either changed, so a habit
 * saved without touching them keeps its old meaning (D8); neither otherwise.
 */
function timesInput(at: readonly (string | null)[], before: RemindBefore, shownTimes: readonly string[], shownBefore: RemindBefore): Pick<HabitInput, 'times' | 'remindBefore'> {
  const times = normaliseTimes(at.filter((x): x is string => !!x))
  if (times.join() === shownTimes.join() && before === shownBefore) return {}
  return { times, remindBefore: before }
}

/** Automatic and the 12 palette colours as one radio group (habits-polish D5). */
function HabitColours({ value, onPick }: { value: string; onPick: (hex: string) => void }) {
  const current = value ? hueFor(value) : null
  const ring = 'ring-2 ring-accent ring-offset-2 ring-offset-surface'
  return (
    <div className="space-y-1.5">
      <p className="text-body font-medium text-default" id="habit-colour-label">{t('Colour')}</p>
      <div role="radiogroup" aria-labelledby="habit-colour-label" className="flex flex-wrap gap-1" data-habit-colours>
        <button type="button" role="radio" aria-checked={current === null} aria-label={t('Automatic')} data-habit-colour=""
          className="touch-target inline-flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus" onClick={() => onPick('')}>
          <span className={`block h-5 w-5 rounded-full border border-dashed border-strong ${current === null ? ring : ''}`} />
        </button>
        {HUES.map((h) => (
          <button key={h.name} type="button" role="radio" aria-checked={h.name === current} aria-label={hueName(h.name)} data-habit-colour={h.hex}
            className="touch-target inline-flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus" onClick={() => onPick(h.hex)}>
            <span data-hue={h.name} className={`block h-5 w-5 rounded-full bg-hue-solid ${h.name === current ? ring : ''}`} />
          </button>
        ))}
      </div>
    </div>
  )
}

/** The open form, if any: mounted by the shell, loaded on first use. */
export default function HabitFormHost() {
  const req = useHabitForm()
  const task = useTask(req?.taskId ?? null)
  const taskId = req?.taskId ?? null
  const reminders = useLoadedReminderRows(taskId)
  if (!req || (req.taskId && (task === undefined || reminders?.taskId !== taskId))) return null
  return <HabitFormDialog key={req.taskId ?? req.title ?? ''} req={req} task={task ?? null} reminders={reminders?.rows ?? []} />
}

/** The card's icon (fork: habits-cards): Automatic (the title's emoji or first letter) or one from the catalogue. */
function HabitIcon({ title, icon, color, onPick }: { title: string; icon: string; color: string; onPick: (name: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-3" data-hue={hueFor(color || null)}>
      <p className="text-body font-medium text-default">{t('Icon')}</p>
      <Menu kind="dialog" label={t('Choose icon')} align="end" className="p-1 in-data-[overlay=sheet]:px-2" triggerClassName="ui-btn ui-btn--secondary ui-btn--md" triggerProps={{ 'data-habit-icon': icon } as Record<string, string>}
        trigger={<><HabitTile series={{ title, habit_icon: icon }} size="sm" />{icon ? t('Change') : t('Automatic')}</>}>
        {(close) => <IconPicker value={icon || null} onClose={close} onPick={(name) => { onPick(name ?? ''); close() }} />}
      </Menu>
    </div>
  )
}
