import { addDaysISO, daysBetweenISO, instantToLocalDue, logicalToday, viewerZone, zonedInstant } from './dates'
import { db } from './db'
import { t } from './i18n'
import { nameId, uuid } from './ids'
import { mutateMany, type Change } from './ops'
import { currentUserId, membershipMap, roleOf } from './sharing'
import type { Task, Reminder } from './types'

// Persist a tree of local parent indices. Live task IDs and completion history never enter the copy.
const fields = ['title', 'description', 'notes_doc', 'project_id', 'section_id', 'labels', 'priority', 'energy', 'estimate_minutes',
  'due', 'deadline', 'start', 'start_time', 'evening', 'span', 'day_part', 'recurrence', 'location', 'sector', 'flow_mode',
  'assignee_id', 'rotation', 'reopen_subtasks', 'tiny', 'fields'] as const
const alarmFields = ['kind', 'offset_minutes', 'fire_at', 'radius_m', 'urgent', 'repeat_minutes'] as const
type Step = { parent: number; task: Partial<Task>; reminders: Partial<Reminder>[]; activity?: string }
interface Tree { version: 1; day: string; steps: Step[] }

function pick<T extends object>(row: T, keys: readonly (keyof T)[]) {
  return Object.fromEntries(keys.filter(k => row[k] != null).map(k => [k, row[k]]))
}

function invalid(): never { throw new Error(t('This task template is unavailable.')) }

export function readTree(raw: string): Tree {
  const tree: Tree = JSON.parse(raw)
  if (tree.version !== 1 || !/^\d{4}-\d\d-\d\d$/.test(tree.day) || !Array.isArray(tree.steps) || !tree.steps.length || tree.steps.length > 1000) invalid()
  tree.steps.forEach(({ parent, task, reminders }, i) => {
    if (!Number.isInteger(parent) || (i ? parent < 0 || parent >= i : parent !== -1) || typeof task.title !== 'string' || !Array.isArray(reminders)) invalid()
  })
  return tree
}

export async function saveTaskTemplate(id: string) {
  const [tasks, reminders, effects] = await Promise.all([db.tasks.toArray(), db.reminders.toArray(), db.effects.toArray()])
  const root = tasks.find(x => x.id === id && !x.deleted_at)
  if (!root) return invalid()
  const tree: Tree = { version: 1, day: logicalToday(), steps: [] }
  const queue = [{ source: root, parent: -1 }]
  const children = new Map<string, Task[]>()
  for (const task of tasks) {
    if (task.deleted_at || !task.parent_id || task.series_id) continue
    const list = children.get(task.parent_id) ?? []
    list.push(task)
    children.set(task.parent_id, list)
  }
  for (const [i, { source, parent }] of queue.entries()) {
    if (i >= 1000) invalid()
    const activity = effects.find(x => !x.deleted_at && x.source_kind === 'task' && x.source_id === source.id && x.target_kind === 'activity')?.target_id
    tree.steps.push({ parent, task: pick(source, fields), activity,
      reminders: reminders.filter(x => !x.deleted_at && x.task_id === source.id).map(x => pick(x, alarmFields)) })
    for (const child of (children.get(source.id) ?? []).sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))) queue.push({ source: child, parent: i })
  }
  const raw = JSON.stringify(tree)
  if (new TextEncoder().encode(JSON.stringify(raw)).length > 48000) throw new Error(t('This task is too large to save as a template.'))
  const template = uuid()
  await mutateMany([{ entity: 'task_template', entityId: template, patch: { name: root.title, tree: raw, created_at: Date.now() } }])
  return template
}

export async function createFromTemplate(template: string) {
  const saved = await db.taskTemplates.get(template)
  if (!saved || saved.deleted_at) return invalid()
  const { day, steps } = readTree(saved.tree)
  const delta = daysBetweenISO(day, logicalToday())
  const shift = (date: string) => addDaysISO(date, delta)
  const memberships = await membershipMap()
  const user = await currentUserId()
  const ids = steps.map(() => uuid())
  const changes: Change[] = []
  const now = Date.now()
  for (const [i, { parent, task, reminders, activity }] of steps.entries()) {
    const id = ids[i]
    if (task.project_id) {
      const project = await db.projects.get(task.project_id)
      if (!project || project.deleted_at || roleOf(project.id, memberships) === 'viewer') throw new Error(t('The template project is unavailable.'))
    }
    if (task.section_id) {
      const section = await db.sections.get(task.section_id)
      if (!section || section.deleted_at || section.project_id !== task.project_id) invalid()
    }
    const patch = pick(task, fields)
    if (task.due) patch.due = { ...task.due, date: shift(task.due.date) }
    if (task.deadline) patch.deadline = shift(task.deadline)
    if (task.start && /^\d{4}-/.test(task.start)) patch.start = shift(task.start)
    changes.push({ entity: 'task', entityId: id, patch: { ...patch, parent_id: ids[parent] ?? null, position: now + i, created_at: now } })
    if (activity) {
      const linked = await db.tasks.get(activity)
      if (!linked?.habit_activity || linked.deleted_at) invalid()
      changes.push({ entity: 'effect', entityId: nameId('task-activity', `${user ?? ''}:${id}`), patch: {
        source_kind: 'task', source_id: id, target_kind: 'activity', target_id: activity, created_at: now } })
    }
    for (const alarm of reminders) {
      const copy = pick(alarm, alarmFields)
      if (alarm.fire_at != null && delta) {
        const { date, time } = instantToLocalDue(alarm.fire_at)
        copy.fire_at = zonedInstant(shift(date), time, viewerZone())
      }
      changes.push({ entity: 'reminder', entityId: uuid(), patch: { ...copy, task_id: id, created_at: now } })
    }
  }
  await mutateMany(changes)
  return ids[0]
}

export function deleteTaskTemplate(id: string) {
  return mutateMany([{ entity: 'task_template', entityId: id, patch: { deleted_at: Date.now() } }])
}
