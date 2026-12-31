// A dashboard (OpenSpec `custom-views`): a saved view of kind `dashboard` whose
// `panels` are saved list views or item cards. List panels show the view's open-task count and
// first tasks; all list panels are evaluated in one pass. Tab / Shift+Tab move between
// panels, j / k move inside one. A panel whose view has an on-drop rule (rule-boards)
// is a drop target: dragging a card onto it, or Shift+← / Shift+→, applies the rule.
import { blockedMap } from '../lib/dependencies'
import { beginDrag } from '../lib/dnd'
import { Badge, Button, EmptyState, ErrorText, hueFor, Icon, IconButton, PageBody, PageHeader, ReadAs, Tooltip } from '../ui'
import { groupKey, setGroupCollapsed, useCollapsedGroups } from './collapsedGroups'
import { useId, useMemo, useRef, useState } from 'react'
import { resolveLabels } from '../lib/labels'
import { hasTimeColumn } from '../lib/rowTime'
import { listSlotsOff } from '../lib/rowSlots'
import { useLiveSections } from '../lib/localData'
import { completeWithUndo } from './undoable'
import { describeRule, type RuleNames } from '../lib/rules'
import type { Label, Project, Task, View } from '../lib/types'
import { MAX_PANELS, addPanel, dashboardPanels, evaluateViews, isDashboard, movePanel, removePanel, updateView, type PanelState } from '../lib/views'
import { ActivityCard, ViewCards } from './views/ViewCards'
import { RuleEditor } from './RuleEditor'
import { useBoardDrop } from './useBoardDrop'
import { setPanelTaskId, usePanelTaskId } from './panel'
import { TaskRow } from './TaskRow'
import { navigate } from './router'
import { ViewMark, ViewMenu } from './ViewsView'
import type { ViewData } from './useViews'
import { isActivationTarget, useShortcutScope } from './shortcuts'
import { t } from '../lib/i18n'
import { act } from './actionError'
import { messageOf } from '../lib/errorText'
import { useAction } from '../lib/useAction'
import { dashboardKinds, dashboardRef } from '../lib/dashboardItems'
import { DashboardItems, type DashboardItem } from './DashboardItems'

export function DashboardView({ dashboard, data }: { dashboard: View; data: ViewData }) {
  return <DashboardItems dashboard={dashboard} data={data}>
    {(items) => <DashboardBoard dashboard={dashboard} data={data} items={items} />}
  </DashboardItems>
}

function DashboardBoard({ dashboard, data, items }: { dashboard: View; data: ViewData; items: DashboardItem[] }) {
  const { views, projects, labels, ctx } = data
  const panelViews = useMemo(() => views.filter((v) => dashboard.panels.includes(v.id)), [views, dashboard.panels])
  const summaries = useMemo(() => evaluateViews(panelViews, ctx), [panelViews, ctx])
  const panels = useMemo(() => dashboardPanels(dashboard, views, summaries), [dashboard, views, summaries])
  const candidates = views.filter((v) => !isDashboard(v) && !dashboard.panels.includes(v.id))
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  const blocked = useMemo(() => blockedMap(ctx.tasks), [ctx.tasks])
  const byRef = new Map(items.map((item) => [`${item.kind}:${item.id}`, item]))
  const availableItems = items.filter((item) => !dashboard.panels.includes(`${item.kind}:${item.id}`))
  const kindNames = { stat: t('Stats'), goal: t('Goals'), measure: t('Measures'), activity: t('Activities'), project: t('Projects') }
  const nameOf = (id: string) => dashboardRef(id) ? byRef.get(id)?.name ?? t('Item unavailable') : views.find((v) => v.id === id)?.name ?? t('View removed')
  const sections = useLiveSections()
  const names = useMemo<RuleNames>(() => ({ labels, projects, sections }), [labels, projects, sections])
  const { held, drop } = useBoardDrop(panels, ctx, sections)
  // A panel takes drops when its view's rule changes something (the same test the panel shows).
  const isTarget = (v: View) => !!describeRule(v.on_drop, names)
  // What each panel lists: its held card first (rule-boards D6), then its first tasks.
  const lists = useMemo(() => panels.map((p) => {
    if (p.kind !== 'view' || !p.summary.ok) return []
    const h = held.get(p.id)
    return h ? [h, ...p.summary.tasks] : p.summary.tasks
  }), [panels, held])

  const [editing, setEditing] = useState(false)
  const cards = dashboard.cards ?? []
  const changeCards = (cards: string[]) => run(() => updateView(dashboard.id, { cards }))
  const [ruleFor, setRuleFor] = useState<View | null>(null)
  const { error, run: attempt } = useAction({ describe: messageOf, concurrent: true })
  const [focusIdx, setFocusIdx] = useState<number | null>(null)
  // The selection is a task id within a panel, so a card moved by a rule stays selected.
  const [selected, setSelected] = useState<{ panel: number; id: string } | null>(null)
  const openId = usePanelTaskId()
  const setOpenId = setPanelTaskId
  const gridRef = useRef<HTMLDivElement>(null)
  // Folded panels (board-polish D1): per device, keyed by the dashboard; a folded panel keeps only its header and still takes drops.
  const collapsed = useCollapsedGroups()
  const foldScope = `dashboard:${dashboard.id}`
  const isFolded = (p: PanelState) => collapsed.has(groupKey(foldScope, p.id))
  const fold = (p: PanelState, on: boolean) => setGroupCollapsed(foldScope, p.id, on)

  const run = (fn: () => Promise<void>) => void attempt(fn)
  const focusPanel = (i: number) => gridRef.current?.querySelector<HTMLElement>(`[data-panel-index="${i}"]`)?.focus()

  // The dashboard's `view` scope: Tab moves between panels, j / k inside the focused
  // panel, Enter opens, o opens the view, c completes, Esc clears; nothing while a task is open.
  const grid = () => {
    const active = document.activeElement as HTMLElement | null
    return { inGrid: !!active && !!gridRef.current?.contains(active), onPage: !active || active === document.body }
  }
  const focused = () => {
    if (openId || focusIdx === null || !grid().inGrid) return null
    const panel = panels[focusIdx]
    const tasks = panel && isFolded(panel) ? [] : lists[focusIdx] ?? []
    return { panel, tasks, cur: selected?.panel === focusIdx ? tasks.findIndex((tk) => tk.id === selected.id) : -1, at: focusIdx }
  }
  // Drop a task on panel `to` (rule-boards D5); the card stays selected there.
  const dropOn = (taskId: string, to: number) => {
    const p = panels[to]
    if (p?.kind !== 'view' || !isTarget(p.view)) return
    run(async () => {
      const id = await drop(taskId, p.view)
      if (id) { setSelected({ panel: to, id }); focusPanel(to) }
    })
  }
  // Shift+← / Shift+→: the nearest panel in that direction whose view has a rule.
  const moveSelected = (dir: -1 | 1) => {
    const f = focused()
    if (!f || f.cur < 0 || !f.tasks[f.cur]) return false
    for (let j = f.at + dir; j >= 0 && j < panels.length; j += dir) {
      const p = panels[j]
      if (p.kind === 'view' && isTarget(p.view)) { dropOn(f.tasks[f.cur].id, j); return }
    }
  }
  useShortcutScope('view', {
    'dashboard.panels': (e) => {
      const { inGrid, onPage } = grid()
      if (isActivationTarget(e.target) || (onPage && cards.length) || (focusIdx !== null && cards.includes(`panel:log:${panels[focusIdx]?.id}`))) return false
      if (openId || !(inGrid || onPage) || panels.length === 0) return false
      const cur = focusIdx ?? (e.shiftKey ? panels.length : -1)
      focusPanel((cur + (e.shiftKey ? panels.length - 1 : 1)) % panels.length)
    },
    'dashboard.down': () => { const f = focused(); if (!f || !f.tasks.length) return false; setSelected({ panel: f.at, id: f.tasks[Math.min(f.tasks.length - 1, f.cur + 1)].id }) },
    'dashboard.up': () => { const f = focused(); if (!f || !f.tasks.length) return false; setSelected({ panel: f.at, id: f.tasks[Math.max(0, f.cur - 1)].id }) },
    'dashboard.move-prev': () => moveSelected(-1),
    'dashboard.move-next': () => moveSelected(1),
    'dashboard.open': (e) => {
      const f = focused()
      if (!f || isActivationTarget(e.target)) return false
      if (f.cur >= 0 && f.tasks[f.cur]) setOpenId(f.tasks[f.cur].id)
      else if (f.panel?.kind === 'view') navigate({ view: 'view', id: f.panel.id })
      else if (f.panel?.kind === 'item') {
        const item = byRef.get(f.panel.id)
        if (item && cards.includes(`panel:log:${f.panel.id}`)) gridRef.current?.querySelector<HTMLButtonElement>(`[data-panel-index="${f.at}"] button`)?.click()
        else if (item) navigate(item.route)
      }
    },
    'dashboard.open-view': () => { const f = focused(); if (f?.panel?.kind !== 'view') return false; navigate({ view: 'view', id: f.panel.id }) },
    'dashboard.complete': () => { const f = focused(); if (!f || f.cur < 0 || !f.tasks[f.cur]) return false; act(completeWithUndo(f.tasks[f.cur].id, !f.tasks[f.cur].completed_at)) },
    'dashboard.escape': () => {
      if (openId) { setOpenId(null); return }
      if (!focused()) return false
      setSelected(null)
    },
  }, { view: 'dashboard' })
  // `z` folds or unfolds the focused panel (board-polish D5).
  useShortcutScope('board', {
    'board.fold': () => {
      const p = focusIdx === null || openId || !grid().inGrid ? undefined : panels[focusIdx]
      if (!p) return false
      setSelected(null)
      fold(p, !isFolded(p))
    },
  })

  return (
    <PageBody width="full">
        {/* No bare count; the add select only while a panel can be added; Arrange is an item of the menu (header-diet). */}
        <PageHeader title={dashboard.name}
          leading={dashboard.icon ? <span className="flex h-5 w-5 shrink-0 items-center justify-center text-muted" aria-hidden="true"><ViewMark view={dashboard} /></span> : undefined} help="dashboard"
          actions={panels.length < MAX_PANELS && (candidates.length > 0 || availableItems.length > 0) ? <>
            <select className="ui-input w-auto py-1 text-meta" aria-label={t('Add panel')} value=""
              onChange={(e) => { const id = e.target.value; if (id) run(() => addPanel(dashboard.id, id)) }}>
              <option value="">{t('+ Add panel…')}</option>
              {candidates.length > 0 && <optgroup label={t('Views')}>{candidates.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</optgroup>}
              {dashboardKinds.map((kind) => {
                const choices = availableItems.filter((i) => i.kind === kind)
                return choices.length > 0 && <optgroup key={kind} label={kindNames[kind]}>
                  {choices.map((i) => <option key={i.id} value={`${kind}:${i.id}`}>{i.name}</option>)}
                </optgroup>
              })}
            </select>
          </> : undefined}
          menu={<ViewMenu view={dashboard} first={[{ kind: 'check', id: 'arrange', label: t('Arrange'), icon: 'chevrons-up-down', checked: editing, onSelect: () => setEditing((x) => !x) }]} />} />
        {error && <ErrorText className="mb-3">{error}</ErrorText>}
        <ViewCards today={ctx.today} cards={cards} editing={editing} onChange={changeCards} />
        {editing && (
          <ol className="mb-4 space-y-1 rounded-control border border-default p-2 text-body" aria-label={t('Arrange panels')}>
            {dashboard.panels.map((id, i) => (
              <li key={id} className="flex flex-wrap items-center gap-2">
                <span className="w-5 text-end text-meta text-faint">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{nameOf(id)}</span>
                {byRef.get(id)?.activity && <select aria-label={t('Action for {name}', { name: nameOf(id) })} className="ui-input w-auto text-meta"
                  value={cards.includes(`panel:log:${id}`) ? 'log' : 'open'}
                  onChange={(e) => changeCards(e.target.value === 'log' ? [...cards, `panel:log:${id}`] : cards.filter((ref) => ref !== `panel:log:${id}`))}>
                  <option value="open">{t('Open details')}</option><option value="log">{t('Log activity')}</option>
                </select>}
                <ArrangeRule view={views.find((v) => v.id === id && !v.deleted_at && !isDashboard(v))} names={names} onEdit={setRuleFor} />
                <Button variant="ghost" size="sm" className="px-2 py-0.5 text-meta" disabled={i === 0} aria-label={t('Move {nameOf} earlier', { nameOf: nameOf(id) })} onClick={() => run(() => movePanel(dashboard.id, id, -1))}><Icon name="arrow-up" /></Button>
                <Button variant="ghost" size="sm" className="px-2 py-0.5 text-meta" disabled={i === dashboard.panels.length - 1} aria-label={t('Move {nameOf} later', { nameOf: nameOf(id) })} onClick={() => run(() => movePanel(dashboard.id, id, 1))}><Icon name="arrow-down" /></Button>
                <Button variant="danger" size="sm" className="px-2 py-0.5 text-meta" aria-label={t('Remove {nameOf} from the dashboard', { nameOf: nameOf(id) })} onClick={() => run(() => removePanel(dashboard.id, id))}>{t('Remove')}</Button>
              </li>
            ))}
            {dashboard.panels.length === 0 && !cards.length && <li className="text-meta text-faint">{t('No panels yet.')}</li>}
          </ol>
        )}
        {ruleFor && <RuleEditor view={ruleFor} labels={labels} projects={projects} sections={sections} onClose={() => setRuleFor(null)} />}
        {panels.length === 0 ? !cards.length && (
          <p className="rounded-control border border-dashed border-input p-6 text-center text-body text-muted">
            {items.length > 0 ? t('Add up to six items with “Add panel”.') : t('Add up to six views with “Add panel”.')}
          </p>
        ) : (
          <div ref={gridRef} className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {panels.map((p, i) => (
              <Panel key={p.id} index={i} panel={p} item={byRef.get(p.id)} blocked={blocked} folded={isFolded(p)} onFold={(on) => fold(p, on)} selectedId={selected?.panel === i ? selected.id : null}
                logDay={cards.includes(`panel:log:${p.id}`) ? ctx.today : undefined}
                tasks={lists[i]} held={held.get(p.id) ?? null} names={names} projectMap={projectMap} labelMap={labelMap}
                onDragTask={(task, e) => beginDrag(e, {
                  label: task.title,
                  onDrop: (target) => {
                    const to = panels.findIndex((x) => `panel:${x.id}` === target)
                    if (to >= 0 && to !== i) dropOn(task.id, to)
                  },
                })}
                onFocus={() => setFocusIdx(i)} onBlur={() => setFocusIdx((x) => (x === i ? null : x))}
                onOpenTask={(id) => setOpenId(id)} onRemove={() => run(() => removePanel(dashboard.id, p.id))} />
            ))}
          </div>
        )}
    </PageBody>
  )
}

/** The Arrange row's rule wording and its Rule button (rule-boards D7). */
function ArrangeRule({ view, names, onEdit }: { view: View | undefined; names: RuleNames; onEdit: (v: View) => void }) {
  if (!view) return null
  const text = describeRule(view.on_drop, names)
  return (
    <>
      {text && <span className="hidden max-w-56 truncate text-meta text-muted sm:inline">{text}</span>}
      <Button variant="ghost" size="sm" icon="zap" className="px-2 py-0.5 text-meta" aria-label={t('Rule for {name}', { name: view.name })} onClick={() => onEdit(view)}>{t('Rule')}</Button>
    </>
  )
}

function Panel({ index, panel, item, logDay, selectedId, tasks, held, names, projectMap, labelMap, blocked, onFocus, onBlur, onOpenTask, onRemove, onDragTask, folded = false, onFold }: {
  item?: DashboardItem
  logDay?: string
  blocked: Map<string, number>
  /** Folded on this device (board-polish): only the header shows, and it unfolds the panel. */
  folded?: boolean
  onFold?: (on: boolean) => void
  index: number
  panel: PanelState
  selectedId: string | null
  tasks: Task[]
  held: Task | null
  names: RuleNames
  onDragTask: (task: Task, e: React.PointerEvent<HTMLLIElement>) => void
  projectMap: Map<string, Project>
  labelMap: Map<string, Label>
  onFocus: () => void
  onBlur: () => void
  onOpenTask: (id: string) => void
  onRemove: () => void
}) {
  const ruleId = useId()
  const ring = 'rounded-card border border-default p-3 outline-none focus-within:ring-2 focus-within:ring-focus/60'
  if (panel.kind === 'item' && item) {
    return <section data-panel-index={index} tabIndex={0} aria-label={item.name} onFocus={onFocus} onBlur={onBlur} className={ring}>
      {item.activity && logDay ? <ActivityCard task={item.activity} today={logDay} reading={item.reading()} /> : <button type="button" className="block w-full text-start" onClick={() => navigate(item.route)}>
        <span className="block truncate text-body font-semibold">{item.name}</span>
        <span className="mt-2 flex items-center justify-between gap-2 text-body tabular-nums text-muted">{item.reading()}</span>
      </button>}
    </section>
  }
  if (panel.kind !== 'view') {
    return (
      <section data-panel-index={index} tabIndex={0} onFocus={onFocus} onBlur={onBlur} aria-label={panel.kind === 'item' ? t('Item unavailable') : t('Removed view')} className={`${ring} border-dashed`}>
        <p className="text-body font-medium text-muted">{panel.kind === 'item' ? t('Item unavailable') : t('View removed')}</p>
        {panel.kind === 'removed' && <p className="mt-1 text-meta text-faint">{t('The saved view shown here was deleted.')}</p>}
        <Button variant="ghost" size="sm" className="mt-2 border border-input text-meta" tabIndex={-1} onClick={onRemove}>{t('Remove panel')}</Button>
      </section>
    )
  }
  const { view, summary } = panel
  // A rule whose only parts name deleted labels changes nothing, so it makes no target either.
  const rule = describeRule(view.on_drop, names)
  const ruled = !!rule
  // The time column (rows-v2 D2): one fact of the panel's list.
  const timeColumn = hasTimeColumn(tasks)
  const slotsOff = listSlotsOff(tasks)
  if (folded) {
    // A folded panel (board-polish D2, adapted to the dashboard's grid): one line that unfolds it; still a drop target.
    const count = summary.ok ? summary.count : 0
    return (
      <section data-panel-index={index} tabIndex={-1} onFocus={onFocus} onBlur={onBlur} aria-label={view.name} aria-describedby={ruled ? ruleId : undefined}
        data-drop-target={ruled ? `panel:${view.id}` : undefined} data-has-rule={ruled ? '' : undefined} data-folded=""
        className={`${ring} p-0 data-drop-active:ring-2 data-drop-active:ring-accent data-drop-active:border-dashed`}>
        <button type="button" aria-expanded={false} onClick={() => onFold?.(false)} data-panel-strip
          aria-label={t('{name}, {n, plural, one {# open task} other {# open tasks}}, folded', { name: view.name, n: count })}
          className="flex w-full items-center gap-2 rounded-card p-3 text-start outline-none hover:shadow-2 focus-visible:ring-2 focus-visible:ring-focus">
          <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-hue-solid" data-hue={hueFor(view.color)} aria-hidden />
          <span className="truncate text-body font-semibold">{view.name}</span>{' '}
          <span className="text-body tabular-nums text-faint">{count}</span>
          <span className="flex-1" />
          <Icon name="chevron-down" className="text-faint" />
        </button>
        {rule && <span id={ruleId} className="sr-only">{t('On drop: {rule}', { rule })}</span>}
      </section>
    )
  }
  return (
    <section data-panel-index={index} tabIndex={0} onFocus={onFocus} onBlur={onBlur} aria-label={view.name} aria-describedby={ruled ? ruleId : undefined}
      data-drop-target={ruled ? `panel:${view.id}` : undefined} data-has-rule={ruled ? '' : undefined}
      className={`${ring} data-drop-active:ring-2 data-drop-active:ring-accent`}>
      <div className="mb-2 flex items-center gap-2">
        <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-hue-solid" data-hue={hueFor(view.color)} aria-hidden />
        <h2 className="truncate text-body font-semibold">{view.name}</h2>
        {summary.ok && <span className="text-body text-faint"><ReadAs label={t('{count} open tasks', { count: summary.count })}>{summary.count}</ReadAs></span>}
        {rule && (
          <Tooltip label={t('On drop: {rule}', { rule })}>
            <span className="inline-flex text-faint" tabIndex={-1} data-rule-icon><Icon name="zap" /></span>
          </Tooltip>
        )}
        {rule && <span id={ruleId} className="sr-only">{t('On drop: {rule}', { rule })}</span>}
        <span className="flex-1" />
        <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap px-2 py-0.5 text-meta" tabIndex={-1} onClick={() => navigate({ view: 'view', id: view.id })}>{t('Open view')}</Button>
        {onFold && <IconButton icon="chevrons-down-up" size="sm" tabIndex={-1} label={t('Fold panel')} aria-expanded onClick={() => onFold(true)} data-panel-fold />}
      </div>
      {!summary.ok ? (
        <ErrorText>{summary.error}</ErrorText>
      ) : tasks.length === 0 ? (
        // The empty-state pattern with the sentence this panel needs (ux-audit-three-widths F2, F13).
        <EmptyState compact title={t('No tasks match this panel.')} />
      ) : (
        <ul>
          {tasks.map((tk) => {
            const row = (
              <TaskRow key={tk.id} task={tk} project={tk.project_id ? projectMap.get(tk.project_id) : undefined} labels={resolveLabels(tk.labels, labelMap)}
                showProject selected={tk.id === selectedId} timeColumn={timeColumn} slotsOff={slotsOff} blockedBy={blocked.get(tk.id)} onToggle={() => act(completeWithUndo(tk.id, !tk.completed_at))} onOpen={() => onOpenTask(tk.id)}
                onPointerDown={(e) => onDragTask(tk, e)} />
            )
            // A held card (rule-boards D6): shown first, marked, until it matches or changes again.
            return tk !== held ? row : (
              <li key={tk.id} data-held className="rounded-control border border-dashed border-input pt-1">
                <Badge hue="orange" className="ms-2">{t('Not matching')}</Badge>
                <ul>{row}</ul>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
