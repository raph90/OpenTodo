// Several activities at once (OpenSpec change activities-select): the Activities table's selection,
// on the model of the All projects table and the Notes page (Ctrl or ⌘+click and Space tick a row,
// Shift extends, "Select activities" shows the boxes on touch), and its bar's Actions: Log (each
// one's usual serving), Move to section and Labels. Each writes one batch with one Undo.
import { useState, type KeyboardEvent } from 'react'
import { logActivities } from '../../../lib/activityActions'
import { applyBulk } from '../../../lib/bulk'
import { t } from '../../../lib/i18n'
import { setTrackerSections } from '../../../lib/trackerSections'
import type { Label, Task, TrackerSection } from '../../../lib/types'
import { ActionMenu, MenuItem, type ActionGroup } from '../../../ui'
import { act } from '../../actionError'
import { SelectionBar } from '../../bulk/BulkActions'
import { showUndoToast } from '../../bulk/toastStore'
import { useSelection } from '../../selection'

const activitiesWord = (n: number) => t('{n, plural, one {# activity} other {# activities}}', { n })

/** A row's tick: its state, whether the boxes show, and the tick (a range with Shift). */
export interface ActivityTick { ticked: boolean; shown: boolean; onTick: (range: boolean) => void }

type SectionPick = { id: string | null; name: string }

/** The bar's Actions for the ticked activities: Log, Move to section (while sections exist) and Labels. */
export function activityBulkGroups(ticked: readonly Task[], d: { sections: readonly TrackerSection[]; labels: readonly Label[]; today: string; onDone: () => void }): ActionGroup[] {
  const ids = ticked.map((a) => a.id)
  const live = d.labels.filter((l) => !l.deleted_at)
  const done = (r: { undoId?: string | null; label: string; entry?: { id: string } } | null) => {
    d.onDone()
    const undo = r?.undoId ?? r?.entry?.id
    if (r && undo) showUndoToast(r.label, undo)
  }
  const sections: SectionPick[] = [...d.sections.map((s) => ({ id: s.id, name: s.name })), { id: null, name: t('No section') }]
  return [{ items: [
    { kind: 'action', id: 'log', label: t('Log'), icon: 'plus', onSelect: () => act(logActivities(ids, { today: d.today }).then(done)) },
    { kind: 'picker', id: 'section', label: t('Move to section'), icon: 'folder-input', disabled: d.sections.length === 0, reason: t('There are no sections yet'), picker: {
      title: t('Move to section'), placeholder: t('Find a section…'), source: sections, rankContext: 'section',
      getKey: (s: SectionPick) => s.id ?? 'none', getLabel: (s: SectionPick) => s.name,
      onPick: (s: SectionPick) => void act(setTrackerSections('activities', ids, s.id, s.name).then(done)),
    } },
    { kind: 'picker', id: 'labels', label: t('Labels'), icon: 'tag', disabled: live.length === 0, reason: t('There are no labels yet'), picker: {
      title: t('Labels'), placeholder: t('Add to all, or remove from all…'), source: live, rankContext: 'label',
      getKey: (l: Label) => l.id, getLabel: (l: Label) => l.name,
      // Every ticked activity has it already: the pick removes it from all; otherwise it adds it to all.
      onPick: (l: Label) => void act(applyBulk(ids, { kind: 'label', labelId: l.id, add: !ticked.every((a) => (a.labels ?? []).includes(l.id)) }).then(done)),
    } },
  ] }]
}

/**
 * The Activities table's selection: `rows` are the listed activities in order. Returns each row's
 * tick, the keys, the bar, and "Select activities" and "Select all" for the page's menu.
 */
export function useActivityBulk(rows: readonly Task[], d: { sections: readonly TrackerSection[]; labels: readonly Label[]; today: string }) {
  const ids = rows.map((a) => a.id)
  const selection = useSelection(ids, () => false)
  const [selectMode, setSelectMode] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const ticked = rows.filter((a) => selection.ticked.has(a.id))
  const showing = selectMode || ticked.length > 0
  const clear = () => { selection.clear(); setSelectMode(false) }

  const tickOf = (id: string): ActivityTick => ({
    ticked: selection.ticked.has(id), shown: showing,
    onTick: (range) => { if (range) selection.extendTo(id); else selection.toggle(id) },
  })

  /** A key on the row of activity `id`: true when the selection took it; `move` moves the focus by one row. */
  const onKey = (e: KeyboardEvent, id: string): { handled: boolean; move?: number } => {
    const mod = e.ctrlKey || e.metaKey
    if ((e.key === ' ' || e.key === 'x') && !mod && !e.altKey && !e.shiftKey) { selection.toggle(id); return { handled: true } }
    if (e.shiftKey && !mod && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const next = ids[ids.indexOf(id) + (e.key === 'ArrowDown' ? 1 : -1)]
      if (!next) return { handled: true }
      if (ticked.length === 0) selection.toggle(id)
      selection.extendTo(next)
      return { handled: true, move: e.key === 'ArrowDown' ? 1 : -1 }
    }
    if (ticked.length === 0) return { handled: false }
    if (mod && e.key.toLowerCase() === 'a') { selection.selectAll(); return { handled: true } }
    if (mod || e.altKey) return { handled: false }
    if (e.key === 'Escape') { clear(); return { handled: true } }
    return { handled: false }
  }

  const bar = showing ? (
    <SelectionBar ids={ticked.map((a) => a.id)} onClear={clear} menuOpen={menuOpen} onMenuOpenChange={setMenuOpen} onDone={selectMode ? clear : undefined}
      menu={(trigger, cls) => (
        <ActionMenu label={t('Actions for {activities}', { activities: activitiesWord(ticked.length) })} title={activitiesWord(ticked.length)}
          groups={activityBulkGroups(ticked, { ...d, onDone: selection.clear })} open={menuOpen} onOpenChange={setMenuOpen}
          trigger={trigger} triggerClassName={cls} width="sm:w-72" />
      )} />
  ) : null
  const selectItem = <MenuItem label={t('Select activities')} icon="list-checks" onSelect={() => setSelectMode(true)} data-activities-select />
  const selectAllItem = <MenuItem label={t('Select all')} icon="list-checks" onSelect={() => { setSelectMode(true); selection.selectAll() }} data-activities-select-all />
  return { tickOf, onKey, bar, selectItem, selectAllItem, ticked, clear }
}
