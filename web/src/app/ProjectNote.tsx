// A project's note at the top of the project (OpenSpec change project-notes,
// design D4): the Markdown projection at rest, the task-notes editor in place
// when an editor activates it or presses Shift+P (a `project.note` entry of the
// shortcut registry, resolved by the dispatcher in the project's `view` scope).
// Long notes fold after about eight lines; the fold is a per-device preference
// in Dexie meta, never synced. It sits above the sections, the board and the
// timeline, below the quick add, so chrome stays together above content; an empty
// note draws nothing, and the project menu offers "Add a note" (header-diet).
import { resettable } from '../lib/moduleState'
import { useEffect, useState } from 'react'
import { useMembership } from '../lib/localData'
import { canEditProjectNote, roleOf } from '../lib/sharing'
import { keysOf } from '../lib/shortcuts'
import type { Project } from '../lib/types'
import { useShortcutScope } from './shortcuts'
import { t } from '../lib/i18n'
import { EntityNote } from './EntityNote'

/** "Add a note" from the project menu: an empty note shows no line (phone-v2 D1, header-diet). */
const noteRequests = new Set<(id: string) => void>()
/** A request made before the project's page is on screen (the Notes page opens a project note): taken by its note when it mounts. */
let pendingNote: string | null = null
resettable('projectNote.pending', () => (pendingNote = null))
export function requestProjectNote(projectId: string): void {
  pendingNote = projectId
  noteRequests.forEach((fn) => fn(projectId))
}

export function ProjectNote({ project }: { project: Project }) {
  // null: a personal project; undefined: still loading (render nothing rather than flash "Add a note" to a viewer).
  const membership = useMembership(project.id)
  const editable = canEditProjectNote(roleOf(project.id, new Map(membership ? [[project.id, membership]] : [])))
  const [editing, setEditing] = useState(false)

  // Shift+P edits the note. The dispatcher keeps it out of text fields and dialogs
  // (keyboard-shortcuts "One shortcut registry with scopes"); a viewer lets it fall through.
  useShortcutScope('view', {
    'project.note': () => { if (!editable) return false; setEditing(true) },
  }, { view: 'project' })

  useEffect(() => {
    const on = (id: string) => { if (id === project.id) { pendingNote = null; setEditing(true) } }
    if (pendingNote === project.id) on(project.id)
    noteRequests.add(on)
    return () => { noteRequests.delete(on) }
  }, [project.id])

  if (membership === undefined || (!editable && !(project.description ?? '').trim())) return null
  return (
    <EntityNote entity="project" row={project} editable={editable} editing={editing} onEditingChange={setEditing}
      label={t('Project note')} editLabel={t('Edit the project note ({keys})', { keys: keysOf('project.note') })}
      dataKey="data-project-note" measureKey={membership} />
  )
}
