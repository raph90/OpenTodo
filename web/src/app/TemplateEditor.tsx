import { useState } from 'react'
import { OP_DEFAULTS } from '../generated/opSchema'
import { t } from '../lib/i18n'
import { useLabelsOfEveryWorkspace, useProjectsOfEveryWorkspace } from '../lib/localData'
import { fullPatch, planRecurrence, planReminders } from '../lib/ops'
import { useCurrentUserId } from '../lib/sharing'
import { datedTree, updateTaskTemplate, type TemplateStep } from '../lib/taskTemplates'
import type { Reminder, Task, TaskTemplate } from '../lib/types'
import { Button, Dialog, ErrorText, IconButton } from '../ui'
import { Facets } from './task-detail/Facets'
import { FieldsGroup } from './task-detail/FieldsGroup'
import { TaskEffects } from './task-detail/TaskEffectsEditor'
import { TaskNotes } from './task-detail/TaskNotes'
import { TaskDraftContext, type TaskDraft } from './task-detail/taskDraft'
import { TitleField } from './TitleField'
import { actionErrorMessage } from './actionError'

// Keep draft indices stable while editing. On save, walk each branch in its
// displayed order, omitting removed branches and assigning fresh parent indices.
function flatten(steps: TemplateStep[], children: number[][]) {
  const result: TemplateStep[] = []
  function add(index: number, parent: number) {
    const next = result.length
    result.push({ ...steps[index], parent })
    for (const child of children[index]) add(child, next)
  }
  add(0, -1)
  return result
}

export function TemplateEditor({ item, close }: { item: TaskTemplate; close: () => void }) {
  const [tree] = useState(() => datedTree(item.tree))
  const [steps, setSteps] = useState(tree.steps)
  const [children, setChildren] = useState(() => {
    const lists = tree.steps.map((): number[] => [])
    tree.steps.forEach(({ parent }, i) => { if (parent >= 0) lists[parent].push(i) })
    return lists
  })
  const [index, setIndex] = useState(0)
  const [history, setHistory] = useState<{ index: number; steps: TemplateStep[]; children: number[][] }[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const step = steps[index]
  const [effectsOpen, setEffectsOpen] = useState(false)
  const projects = useProjectsOfEveryWorkspace()
  const labels = useLabelsOfEveryWorkspace()
  const userId = useCurrentUserId() ?? undefined
  const task: Task = { ...OP_DEFAULTS.task, ...step.task, id: `template-${index}`, _clock: {} }
  const change = (fn: (s: TemplateStep) => TemplateStep) => setSteps(all => all.map((s, i) => i === index ? fn(s) : s))
  const patch = (p: Partial<Task>) => change(s => {
    const current = { ...task, ...s.task }
    const plan = p.recurrence ? planRecurrence({ ...current, ...p }, p.recurrence) : null
    return { ...s, task: { ...s.task, ...fullPatch(current, { ...p, ...(plan?.ok ? plan.patch : {}) }) } }
  })
  const effect = { ...OP_DEFAULTS.effect, source_kind: 'task', source_id: task.id, _clock: {} }
  const draft: TaskDraft = {
    task, patch, destination,
    openEffects: () => setEffectsOpen(true),
    effects: [
      ...(step.activity ? [{ ...effect, id: 'activity', target_kind: 'activity', target_id: step.activity }] : []),
      ...(step.stats ?? []).map((stat, i) => ({ ...effect, ...stat, cap: stat.cap ?? null, id: String(i), target_kind: 'stat' })),
    ],
    activity: activity => change(s => ({ ...s, activity: activity ?? undefined })),
    points: (id, amount, target) => change(s => {
      const stats = [...(s.stats ?? [])]
      if (target) stats.push({ target_id: target, amount, position: Math.max(0, ...stats.map(x => x.position ?? 0)) + 1 })
      else if (amount) stats[Number(id)] = { ...stats[Number(id)], amount }
      else stats.splice(Number(id), 1)
      return { ...s, stats: stats.length ? stats : undefined }
    }),
    reminders: step.reminders.map((r, i) => ({ ...OP_DEFAULTS.reminder, ...r, task_id: task.id, id: String(i), _clock: {} })),
    reminder: (id, values) => change(s => {
      const reminders = [...s.reminders]
      if (!values) reminders.splice(Number(id), 1)
      else if (id) reminders[Number(id)] = { ...reminders[Number(id)], ...values }
      else reminders.push(values)
      return { ...s, reminders }
    }),
  }
  function destination(project_id: string | null, section_id: string | null) {
    const moved = task.project_id !== project_id
    setSteps(all => all.map(s => ({ ...s, task: { ...s.task, project_id, section_id,
      ...(moved ? { fields: undefined, assignee_id: null, rotation: undefined } : {}) } })))
  }
  function changeChildren(list: number[]) {
    setChildren(children.map((ids, i) => i === index ? list : ids))
  }
  function enter(child: number) {
    setHistory([...history, { index, steps, children }])
    setIndex(child)
  }
  function back(discard: boolean) {
    const previous = history.at(-1)
    if (!previous) { close(); return }
    if (discard) {
      setSteps(previous.steps)
      setChildren(previous.children)
    }
    setIndex(previous.index)
    setHistory(history.slice(0, -1))
  }
  function add() {
    setSteps([...steps, { parent: index, task: { title: '', project_id: task.project_id, section_id: task.section_id }, reminders: [] }])
    setChildren([...children.map((ids, i) => i === index ? [...ids, steps.length] : ids), []])
    enter(steps.length)
  }
  async function save() {
    if (busy) return
    setBusy(true)
    try {
      await updateTaskTemplate(item, flatten(steps, children), tree.day)
      close()
    } catch (e) { setError(actionErrorMessage(e)) }
    finally { setBusy(false) }
  }
  const valid = !!task.title?.trim()
  const finish = () => index ? back(false) : void save()
  return <TaskDraftContext.Provider value={draft}>
    <Dialog title={index ? t('Edit subtask') : t('Edit template')} onClose={() => back(true)} size="md"
      actions={<div className="flex items-center gap-1">
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => back(true)}>{t('Cancel')}</Button>
        <Button size="sm" variant="primary" onClick={finish} busy={busy} disabled={!valid}>{index ? t('Done') : t('Save')}</Button>
      </div>}>
    <div key={index} id="edit-task-template" className="space-y-3">
      <TitleField multiline title={task.title} value={task.title} due={task.due} projects={projects} labels={labels}
        onChange={title => patch({ title })} onCommit={plan => {
          if (plan.patch.project_id !== undefined) destination(plan.patch.project_id, null)
          if (plan.labels.length) {
            const ids = labels.filter(l => plan.labels.some(name => name.toLowerCase() === l.name.toLowerCase())).map(l => l.id)
            patch({ labels: [...new Set([...task.labels, ...ids])] })
          }
          for (const r of planReminders(task.id, plan.patch.due ?? task.due, plan.reminders)) {
            const { kind, offset_minutes, fire_at } = r.patch
            draft.reminder('', { kind, offset_minutes, fire_at } as Partial<Reminder>)
          }
          patch(plan.patch)
        }}
        ariaLabel={t('Title')} placeholder={t('Untitled')} dataAttrs={{ 'data-task-title': true }}
        className="block w-full resize-none overflow-hidden rounded-control bg-transparent text-title font-semibold text-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-focus/30" />
      <Facets task={task} readOnly={false} projects={projects} userId={userId} childCount={children[index].length}
        labelMap={new Map(labels.map(l => [l.id, l]))} />
      <FieldsGroup task={task} readOnly={false} />
      <TaskNotes task={task} readOnly={false} />
      <div className="border-t border-soft pt-2">
        <h3 className="text-meta font-medium text-muted">{t('Subtasks')}</h3>
        {children[index].map((id, i, ids) => <div key={id} className="flex items-center gap-1">
          <button type="button" disabled={!valid} className="min-h-11 min-w-0 flex-1 truncate text-start text-body" onClick={() => enter(id)}>{steps[id].task.title}</button>
          {i > 0 && <IconButton icon="arrow-up" size="sm" label={t('Move up')} onClick={() => {
            const next = [...ids]
            next.splice(i - 1, 0, ...next.splice(i, 1))
            changeChildren(next)
          }} />}
          <IconButton icon="x" size="sm" label={t('Remove subtask')} onClick={() => changeChildren(ids.filter(n => n !== id))} />
        </div>)}
        <Button size="sm" icon="plus" variant="ghost" disabled={!valid} onClick={add}>{t('Add a subtask')}</Button>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
    </Dialog>
    {effectsOpen && <Dialog title={t('Effects')} onClose={() => setEffectsOpen(false)} size="sm"
      actions={<Button size="sm" onClick={() => setEffectsOpen(false)}>{t('Done')}</Button>}>
      <TaskEffects task={task} userId={userId ?? ''} close={() => setEffectsOpen(false)} />
    </Dialog>}
  </TaskDraftContext.Provider>
}
