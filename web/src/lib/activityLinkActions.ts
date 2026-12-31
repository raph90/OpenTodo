import { db } from './db'
import { fitsTextValue } from './docfields'
import { applyChanges } from './habitActions'
import { t } from './i18n'
import { closesCycle, effectiveTallies, isPair, linkConfig, linkId, logId, originalTallies, positive, privateActivity, reviewRows } from './linkedActivities'
import { withTallyLock } from './tallyLock'

export type LinkDraft = { source: string; target: string; amount: number; per?: number; edit?: boolean }

export async function linkInputs(...include: string[]) {
  const effects = (await db.effects.toArray()).filter(isPair)
  const ids = [...new Set([...include, ...effects.flatMap((e) => [e.source_id, e.target_id])])]
  const tasks = (await db.tasks.bulkGet(ids)).flatMap((task) => task && privateActivity(task) ? [task] : [])
  return { effects, tasks, tallies: await db.habitTallies.where('series_id').anyOf(ids).toArray() }
}

export async function previewLink(draft: LinkDraft) {
  const { source, target, amount, per, edit } = draft
  if (source === target || !positive(amount) || (per !== undefined && !positive(per))) return null
  const id = linkId(source, target)
  const { tasks, effects, tallies } = await linkInputs(source, target)
  const from = tasks.find((x) => x.id === source)
  const to = tasks.find((x) => x.id === target)
  const old = effects.find((e) => e.id === id)
  if (!from || !to || !!edit !== !!old || closesCycle(source, target, effects)) return null
  const config = old ? linkConfig(old) : null
  const original = originalTallies(tallies)
  const rows = reviewRows(original.filter((x) => x.series_id === source), original.filter((x) => x.series_id === target),
    amount, { ...config, per }, Infinity).sort((a, b) => b.source.date!.localeCompare(a.source.date!))
  if (rows.some((row) => !positive(row.amount))) return null
  const sum = (except?: string) => effectiveTallies(tasks, effects.filter((e) => e.id !== except), tallies)
    .reduce((total, row) => row.series_id === target && !row.deleted_at && row.count > 0 ? total + row.count : total, 0)
  return { draft, id, from, to, rows, before: sum(), base: sum(id), version: JSON.stringify([tasks, effects, tallies]) }
}

export type LinkPreview = NonNullable<Awaited<ReturnType<typeof previewLink>>>

export function saveLink(preview: LinkPreview, choices: Record<string, string>) {
  return withTallyLock(async () => {
    const current = await previewLink(preview.draft)
    if (!current || current.version !== preview.version) return null
    const matches: Record<string, string> = {}
    const separate: Record<string, string[]> = {}
    for (const row of current.rows) {
      const choice = choices[row.id] ?? row.choice
      if (choice === 'add') {
        if (row.targets.length || row.aggregate) separate[row.id] = row.targets.map(logId)
      } else if (choice === 'skip' || row.targets.some((x) => logId(x) === choice)) matches[row.id] = choice
      else return null
    }
    const { source, target, amount, per } = current.draft
    const config = JSON.stringify({ per, matches, separate })
    if (!fitsTextValue(config)) throw new Error(t('Too many matches to save in one link.'))
    const patch = { source_kind: 'activity', source_id: source, target_kind: 'activity', target_id: target, amount,
      activity_link: config, created_at: Date.now(), deleted_at: null }
    return applyChanges([{ entity: 'effect', entityId: current.id, patch }], t('Saved activity link'))
  })
}
