// The Projects page as a timeline (OpenSpec change projects-timeline): every project a bar from its
// start to its deadline, unfolding into its sub-projects as the table does, each moved through the
// dates rule by those who may change it, and a clash sync kept flagged.
import { Suspense, useMemo, useState } from 'react'
import { t } from '../lib/i18n'
import { preloadable } from '../lib/lazy'
import { datesClash, projectRow, roadmapEditor } from '../lib/projectDates'
import type { ProjectNode } from '../lib/projects'
import { canEditProject, roleOf } from '../lib/sharing'
import type { Membership, Project } from '../lib/types'
import { Skeleton, hueFor } from '../ui'
import { navigate } from './router'
import type { TimelineGroup } from './TimelineView'

const TimelineView = preloadable(() => import('./TimelineView').then((m) => ({ default: m.TimelineView })))

export function ProjectsTimeline({ rows, projects, memberships, today, zone }: {
  /** The table's rows: its order and folding. */
  rows: readonly ProjectNode[]
  projects: readonly Project[]
  memberships: Map<string, Membership>
  today: string
  zone: string
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const { group, editor, byId } = useMemo(() => {
    const outside = t("Outside the parent project's dates")
    const lines = rows.map((n) => ({ task: projectRow(n.item), depth: n.depth, flag: datesClash(n.item, projects) ? outside : undefined }))
    // An undated parent keeps its place above its dated children (PR 166 review).
    const group: TimelineGroup = { key: 'projects', heading: null, unit: 'projects', rows: lines, keepUndated: true }
    return {
      group,
      editor: roadmapEditor(new Set(rows.map((n) => n.id)), (id) => canEditProject(roleOf(id, memberships))),
      byId: new Map(lines.map((l) => [l.task.id, l.task])),
    }
  }, [rows, projects, memberships])
  return (
    <div data-projects-timeline>
      <Suspense fallback={<Skeleton shape="row" count={5} />}>
        <TimelineView groups={[group]} today={today} zone={zone} editable={false} selectedId={selectedId} onSelect={setSelectedId}
          onOpen={(id) => navigate({ view: 'project', id })} byId={byId} editor={editor} hue={hueFor(null)} />
      </Suspense>
    </div>
  )
}
