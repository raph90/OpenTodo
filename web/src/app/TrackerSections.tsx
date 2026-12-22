// Sections of the Activities and Measures tabs (OpenSpec change tracker-sections): the
// header of a section with its menu, Add section, and the Section field of an item's form.
import { useState, type ReactNode } from 'react'
import { composing } from '../lib/composeKey'
import { t } from '../lib/i18n'
import { useTrackerSections } from '../lib/localData'
import { createTrackerSection, deleteTrackerSection, moveTrackerSection, renameTrackerSection, type TrackerTab } from '../lib/trackerSections'
import type { TrackerSection } from '../lib/types'
import { ActionMenu, Button, Field, ListGroupHeader, Select, type ActionGroup } from '../ui'
import { act } from './actionError'
import { showUndoToast } from './bulk/toastStore'

/** The server's limit on a section's name (tracker_section.name, kinds.go kObjectiveTitle). */
export const SECTION_NAME_MAX = 140

function NameInput({ initial, label, onDone }: { initial: string; label: string; onDone: (name: string | null) => void }) {
  const [name, setName] = useState(initial)
  const done = () => onDone(name.trim() || null)
  return (
    <input className="ui-input max-w-xs py-0.5 text-body font-semibold" autoFocus aria-label={label} value={name} maxLength={SECTION_NAME_MAX}
      onChange={(e) => setName(e.target.value)} onBlur={done}
      onKeyDown={(e) => {
        if (composing(e)) return
        if (e.key === 'Enter') { e.preventDefault(); done() }
        if (e.key === 'Escape') { e.stopPropagation(); onDone(null) }
      }} data-tracker-section-name />
  )
}

/** A section's header: its name (renamed in place), its count and its menu. "No section" has no menu. */
export function TrackerSectionHeader({ section, title, count, first, last, className, bar }: {
  section: TrackerSection | null; title: string; count?: number; first?: boolean; last?: boolean; className?: string; bar?: boolean
}) {
  const [renaming, setRenaming] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const groups: ActionGroup[] = section ? [
    { items: [
      // The phone's sheet lets go of the page first, so the name field can take focus.
      { kind: 'action', id: 'rename', label: t('Rename'), icon: 'pencil', closeBeforeSelect: true, onSelect: () => setRenaming(true) },
      { kind: 'action', id: 'up', label: t('Move up'), icon: 'arrow-up', disabled: first, onSelect: () => act(moveTrackerSection(section.id, -1)) },
      { kind: 'action', id: 'down', label: t('Move down'), icon: 'arrow-down', disabled: last, onSelect: () => act(moveTrackerSection(section.id, 1)) },
    ] },
    { items: [
      { kind: 'action', id: 'delete', label: t('Delete section'), icon: 'trash-2', tone: 'danger', onSelect: () => act(deleteTrackerSection(section).then((id) => showUndoToast(t('Deleted {title}', { title: section.name }), id))) },
    ] },
  ] : []
  const name: ReactNode = renaming && section
    ? <NameInput initial={section.name} label={t('Section name')} onDone={(n) => { setRenaming(false); if (n && n !== section.name) act(renameTrackerSection(section.id, n)) }} />
    : title
  return (
    <div data-tracker-section={section?.id ?? ''}>
      <ListGroupHeader title={name} count={count} countLabel={count === undefined ? undefined : (n) => t('{n, plural, one {# item} other {# items}}', { n })}
        kind={section ? 'named' : 'generated'} bar={bar} className={className}
        actions={section ? (
          <ActionMenu label={t('Section menu for {title}', { title })} title={title} groups={groups} width="sm:w-60" open={menuOpen} onOpenChange={setMenuOpen}
            triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-1.5 py-0.5 text-meta" />
        ) : undefined} />
    </div>
  )
}

/** "Add section" at the end of a tab grouped by section: a name, then Enter. */
export function AddTrackerSection({ tab }: { tab: TrackerTab }) {
  const [adding, setAdding] = useState(false)
  if (adding) return <div className="mb-6 px-2"><NameInput initial="" label={t('Section name')} onDone={(n) => { setAdding(false); if (n) act(createTrackerSection(tab, n)) }} /></div>
  return <div className="mb-6"><Button variant="ghost" size="sm" icon="plus" onClick={() => setAdding(true)} data-add-tracker-section>{t('Add section')}</Button></div>
}

/** The Section field of an activity's or a measure's form; hidden until the tab has a section. */
export function TrackerSectionField({ tab, value, onChange }: { tab: TrackerTab; value: string | null; onChange: (id: string | null) => void }) {
  const sections = useTrackerSections(tab)
  if (sections.length === 0) return null
  return (
    <Field label={t('Section')}>
      <Select value={value && sections.some((s) => s.id === value) ? value : ''} onChange={(e) => onChange(e.target.value || null)} data-tracker-section-field>
        <option value="">{t('No section')}</option>
        {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </Select>
    </Field>
  )
}
