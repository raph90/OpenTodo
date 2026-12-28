// What an internal link in rendered Markdown reads as (OpenSpec change note-links,
// D2, D4), from the device's rows. Imported only by the lazy link chip.
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { t } from './i18n'
import type { TargetKind } from './noteLinkGrammar'
import type { Project, Task } from './types'

/**
 * What a link to a task, note or project reads as (note-links D2, D4): its title
 * and whether it is done, or null when it is missing or deleted.
 */
export function useRefTarget(kind: TargetKind, id: string): { title: string; done: boolean; habit: boolean; priority?: number } | null | undefined {
  return useLiveQuery(async () => {
    // note-links-goals: a goal, stat or measure by its title; an activity is a task flagged as one.
    if (kind === 'goal' || kind === 'stat' || kind === 'measure') {
      const p = await db[`${kind}s` as 'goals'].get(id)
      return p && !p.deleted_at ? { title: p.title.trim() || t('Untitled'), done: false, habit: false } : null
    }
    if (kind === 'activity') {
      const a = await db.tasks.get(id)
      return a?.habit_activity && !a.deleted_at ? { title: a.title, done: false, habit: false } : null
    }
    const r = (await db[`${kind}s` as 'tasks'].get(id)) as (Task & Project) | undefined
    return r && !r.deleted_at ? { title: r.name ?? (r.title.trim() || t('Untitled note')), done: !!(r.completed_at || r.archived), habit: kind === 'task' && !!r.habit, priority: kind === 'task' ? r.priority : undefined } : null
  }, [kind, id])
}

