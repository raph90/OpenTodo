# Today Slot Rows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** While Today or Upcoming follows the clock, a calendar slot is one row at its start with its tasks gathered under it, foldable, with drags onto, within and out of it.

**Architecture:** A pure step in `lib/slotRows.ts` runs at the end of `listGroups` (so `rows`, keyboard order and drags see the same order as the screen): it gathers each slot's task rows in the slot's order, marks them `slot`, and puts a `slot` day entry on the group, anchored before the first of them. The screen draws that entry as the slot row (desktop and phone) through the fork's existing day-entry renderer. Drags add a slot layer in front of Today's and Upcoming's existing `today` drop resolver.

**Tech Stack:** React 19, TypeScript, Vitest + happy-dom, Dexie (fake-indexeddb in tests), Tailwind v4 CSS in `web/src/index.css`.

**Spec:** `openspec/changes/today-slot-rows/` (proposal, design D1–D6, `specs/calendar-slots/spec.md`).

## Global Constraints

- Only while the list follows the clock: grouped by `day` (Upcoming's day groups, Today's day/part groups) and ordered by `due` ascending (`followsClock`). Any other layout is unchanged.
- Nothing new is stored; drags write only the slot's `task_ids` and, when adding, the task's date (existing `addChanges`).
- With day parts on, a slot's rows and row go in the group of the slot's start (`partOfTime(slot.start)`); a completed task Today keeps in its Done group stays there.
- Slot task rows stay task rows (selection, counts, Today limit); the slot row is never selectable.
- Fold state: per device, `collapsedGroups` key `groupKey(view, 'slot:<id>')`, slots start open.
- `useListModel` is at 249 of 250 lines (`max-lines-per-function`): change existing lines only, add none.
- No new i18n strings unless unavoidable: reuse `slotCount` ("2 of 5 done" / "50m in 45m"), `slotName`, `t('Collapse subtasks')`/`t('Expand subtasks')` style existing labels; a new string is English only (`fork/AGENTS.md`, "Strings are English only"): `t()` and `node scripts/i18n/extract.mjs --write`, no other catalog.
- Tests run as CI does: `TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run <files>` from `web/`. Known local-only failures: the PullToSync case clash (`src/phone/**`), `generated/help.json` (calendarSyncSettings).
- Every commit ends with the session's `Co-Authored-By` / `Claude-Session` lines.

## Review Focus

1. A slot whose tasks are all filtered out or done: its row still shows at its start ("0 of 0 done" or "2 of 2 done") and accepts a drop — test in Task 1 (empty slot) and Task 3.
2. A task with its own due time inside a slot: keeps its time column, still gathered under the slot — test in Task 1.
3. Subtasks of a slotted task: move with their parent and keep their depth — test in Task 1.
4. A habit or event whose time falls before the slot's start must not be drawn between the slot row and its tasks — test in Task 3 (`withEntries` order).
5. Two slots in one day group, and a slot of another day in Upcoming: each gathers only its own tasks — test in Task 1.

---

### Task 1: The pure gathering step

**Files:**
- Create: `web/src/lib/slotRows.ts`, `web/src/lib/slotRows.test.ts`
- Modify: `web/src/lib/listGroups.ts` (`ListRow` gets `slot?: string`), `web/src/lib/dayTimeline.ts` (`DayEntry` gets the `slot` kind; `followsClock` moves here), `web/src/app/today/useTodayTimeline.ts` (re-export `followsClock` from lib)

**Interfaces:**
- Produces:
  - `ListRow.slot?: string` — the id of the slot a row is gathered under.
  - `DayEntry` member `{ kind: 'slot'; key: string; time: string; end: string; view: SlotView }` (`key` = `slot:<id>`, `time`/`end` = `HH:MM`).
  - `followsClock(display: Pick<ListDisplay,'groupBy'|'sortBy'|'sortDir'> | undefined): boolean` exported from `lib/dayTimeline.ts`.
  - `gatherSlotRows(groups: ListGroup[], views: ReadonlyMap<string, SlotView[]>, o: { dateOf: (g: ListGroup) => string | null; partKeyOf: ((start: string) => string) | null }): ListGroup[]`

- [ ] **Step 1: Write the failing tests** in `web/src/lib/slotRows.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { gatherSlotRows } from './slotRows'
import type { ListGroup, ListRow } from './listGroups'
import type { Slot, Task } from './types'
import type { SlotView } from './slots'

const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: id, due: { date: '2026-11-13' }, completed_at: null, deleted_at: null, ...extra }) as Task
const row = (t: Task, depth = 0, parent: string | null = null): ListRow => ({ task: t, depth, parent, hasChildren: false, collapsed: false, breadcrumb: null })
const view = (id: string, start: string, end: string, open: Task[], done: Task[] = []): SlotView => {
  const [h, m] = start.split(':').map(Number); const [eh, em] = end.split(':').map(Number)
  return { key: `slot:${id}`, slot: { id, title: id, date: '2026-11-13', start, minutes: (eh * 60 + em) - (h * 60 + m), task_ids: [...open, ...done].map((x) => x.id) } as Slot,
    start: h * 60 + m, end: eh * 60 + em, open, done, estimate: 0, counted: 0, overfull: false }
}
const group = (key: string, rows: ListRow[]): ListGroup => ({ key, heading: key, rows })
const ids = (g: ListGroup) => g.rows.map((r) => `${r.task.id}${r.slot ? '@' + r.slot : ''}`)
const today = (o: Partial<Parameters<typeof gatherSlotRows>[2]> = {}) => ({ dateOf: () => '2026-11-13', partKeyOf: null, timeOf: (x: Task) => x.due?.time ?? null, ...o })

describe('gatherSlotRows (today-slot-rows D2)', () => {
  it("gathers a slot's rows in the slot's order where the first stood, and anchors its entry before them", () => {
    const [a, b, c, x] = [task('a'), task('b'), task('c'), task('x', { due: { date: '2026-11-13', time: '09:00' } })]
    const g = group('today', [row(c), row(x), row(a), row(b)])
    const [out] = gatherSlotRows([g], new Map([['2026-11-13', [view('s', '16:00', '16:45', [a, b, c])]]]), today())
    expect(ids(out)).toEqual(['a@s', 'b@s', 'c@s', 'x'])
    expect(out.entries).toEqual([expect.objectContaining({ before: 'a', entry: expect.objectContaining({ kind: 'slot', key: 'slot:s', time: '16:00', end: '16:45' }) })])
  })

  it('moves subtasks with their parent and keeps their depth', () => {
    const [a, a1, b] = [task('a'), task('a1', { parent_id: 'a' }), task('b')]
    const g = group('today', [row(b), row(a), row(a1, 1, 'a')])
    const [out] = gatherSlotRows([g], new Map([['2026-11-13', [view('s', '10:00', '11:00', [a])]]]), today())
    expect(ids(out)).toEqual(['b', 'a@s', 'a1@s'])
    expect(out.rows[2].depth).toBe(1)
  })

  it('keeps a timed task its time and still gathers it; leaves other slots and days alone', () => {
    const [a, t, o] = [task('a'), task('t', { due: { date: '2026-11-13', time: '10:15' } }), task('o')]
    const g = group('today', [row(o), row(t), row(a)])
    const [out] = gatherSlotRows([g], new Map([['2026-11-13', [view('s', '10:00', '11:00', [t, a]), view('u', '14:00', '15:00', [o])]]]), today())
    expect(ids(out)).toEqual(['o@u', 't@s', 'a@s'])
    expect(out.rows[1].task.due?.time).toBe('10:15')
    expect(out.entries!.map((e) => e.before)).toEqual(['o', 't'])
  })

  it('an empty slot still gets its entry, anchored by its start', () => {
    const [early, late] = [task('e', { due: { date: '2026-11-13', time: '08:00' } }), task('l', { due: { date: '2026-11-13', time: '18:00' } })]
    const g = group('today', [row(early), row(late)])
    const [out] = gatherSlotRows([g], new Map([['2026-11-13', [view('s', '12:00', '13:00', [])]]]), today())
    expect(out.entries).toEqual([expect.objectContaining({ before: 'l' })])
  })

  it("with day parts, gathers into the group of the slot's start", () => {
    const [a, b] = [task('a', { evening: true }), task('b')]
    const groups = [group('afternoon', [row(b)]), group('evening', [row(a)])]
    const out = gatherSlotRows(groups, new Map([['2026-11-13', [view('s', '16:00', '17:00', [a, b])]]]), today({ partKeyOf: () => 'afternoon' }))
    expect(out.map(ids)).toEqual([['a@s', 'b@s'], []])
  })

  it('leaves groups without a date (Earlier, Done) alone', () => {
    const a = task('a')
    const g = group('done', [row(a)])
    const [out] = gatherSlotRows([g], new Map([['2026-11-13', [view('s', '10:00', '11:00', [a])]]]), today({ dateOf: () => null }))
    expect(ids(out)).toEqual(['a'])
    expect(out.entries).toBeUndefined()
  })
})
```

- [ ] **Step 2: Run them and see them fail**

Run: `cd web && TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run src/lib/slotRows.test.ts`
Expected: FAIL, `Failed to resolve import "./slotRows"`.

- [ ] **Step 3: Implement**

In `web/src/lib/listGroups.ts`, `ListRow`, after `subtaskAdds`:

```ts
  /** The calendar slot this row is gathered under while the list follows the clock (fork: today-slot-rows D2). */
  slot?: string
```

In `web/src/lib/dayTimeline.ts`: import `type SlotView` from `./slots` and `type ListDisplay` from `./listDisplay`; extend `DayEntry`:

```ts
  | { kind: 'slot'; key: string; time: string; end: string; view: SlotView }
```

move `followsClock` here unchanged (export it), and in `app/today/useTodayTimeline.ts` replace its definition with `export { followsClock } from '../../lib/dayTimeline'` plus an import for local use. In `title()` add the slot case: `e.kind === 'slot' ? e.view.slot.title : …`; `entryPart` for a slot: `parts ? partOfTime(entry.time) : 'none'` (same as events, so no change needed beyond the type).

Create `web/src/lib/slotRows.ts`:

```ts
// A calendar slot as one row in Today and Upcoming (fork: today-slot-rows, design D2): its
// tasks' rows gathered under it in the slot's order, the slot itself a day entry anchored
// before them. Pure; listGroups runs it last, so rows, keyboard order and drags match the screen.
import { formatTime } from './calendar'
import type { ListGroup, ListRow } from './listGroups'
import type { SlotView } from './slots'
import type { Task } from './types'

export interface GatherOptions {
  /** The day a group lists, or null for groups that are not a day (Earlier, Done, Waiting). */
  dateOf: (g: ListGroup) => string | null
  /** With day parts: the key of the group a slot starting at `start` ("HH:MM") belongs in; null without parts. */
  partKeyOf: ((start: string) => string) | null
  /** A task's time in the day, for anchoring an empty slot (its due time or its slot's start). */
  timeOf: (task: Task) => string | null
}

const LAST = '99:99'

/** A top-level row and the subtasks drawn under it. */
function blockAt(rows: ListRow[], i: number): ListRow[] {
  const out = [rows[i]]
  for (let j = i + 1; j < rows.length && rows[j].depth > rows[i].depth; j++) out.push(rows[j])
  return out
}

export function gatherSlotRows(groups: ListGroup[], views: ReadonlyMap<string, SlotView[]>, o: GatherOptions): ListGroup[] {
  if (!views.size) return groups
  const out = groups.map((g) => ({ ...g, rows: [...g.rows] }))
  const byDate = new Map<string, ListGroup[]>()
  for (const g of out) {
    const d = o.dateOf(g)
    if (d) byDate.set(d, [...(byDate.get(d) ?? []), g])
  }
  for (const [date, days] of byDate) {
    for (const v of views.get(date) ?? []) {
      // With day parts, the group of the slot's start (D2); else, or when that part has no group, the day's first group.
      const home = (o.partKeyOf && days.find((g) => g.key === o.partKeyOf!(v.slot.start))) || days[0]
      const order = [...v.open, ...v.done].map((x) => x.id)
      const member = (r: ListRow) => r.depth === 0 && !r.contextual && !r.slot && order.includes(r.task.id)
      // Where the first of them stands in its home group; removals after it keep the index right.
      let at = home.rows.findIndex(member)
      const blocks: ListRow[][] = []
      for (const g of days) {
        for (let i = 0; i < g.rows.length; i++) {
          if (!member(g.rows[i])) continue
          const block = blockAt(g.rows, i)
          g.rows.splice(i, block.length)
          blocks.push(block.map((x) => ({ ...x, slot: v.slot.id })))
          i--
        }
      }
      blocks.sort((a, b) => order.indexOf(a[0].task.id) - order.indexOf(b[0].task.id))
      const gathered = blocks.flat()
      if (at < 0) {
        // No row of its own in the home group: by its start among the group's top rows, as an event anchors.
        const tops = home.rows.map((r, i) => ({ r, i })).filter(({ r }) => r.depth === 0 && !r.slot)
        at = tops.find(({ r }) => (o.timeOf(r.task) ?? LAST) > v.slot.start)?.i ?? home.rows.length
      }
      home.rows.splice(at, 0, ...gathered)
      const before = gathered[0]?.task.id ?? home.rows[at]?.task.id ?? null
      home.entries = [...(home.entries ?? []), { entry: { kind: 'slot', key: v.key, time: v.slot.start, end: formatTime(v.end), view: v }, before }]
    }
  }
  return out
}
```

(`formatTime(minutes)` from `./calendar` gives `HH:MM`; check its signature — `eventEntries` already uses it on minutes.)

- [ ] **Step 4: Run and see them pass**

Run: `cd web && TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run src/lib/slotRows.test.ts src/lib/dayTimeline.test.ts src/app/todayTimeline.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/slotRows.ts web/src/lib/slotRows.test.ts web/src/lib/listGroups.ts web/src/lib/dayTimeline.ts web/src/app/today/useTodayTimeline.ts
git commit -m "lib: gather a calendar slot's rows under a slot entry (today-slot-rows D2)"
```

---

### Task 2: Run it in Today and Upcoming

**Files:**
- Modify: `web/src/lib/listGroups.ts` (`GroupInput` gets `slotViews`; `listGroups` calls `gatherSlotRows` last), `web/src/lib/slots.ts` (`useSlotStart` → `useSlotLists` returning `{ start, viewsOn }`), `web/src/app/task-list/useListModel.ts` (swap the hook on its existing line, pass `slotViews` on the existing `listGroups` line), `web/src/lib/dayTimeline.ts` (`placeDayEntries` keeps existing entries), `web/src/app/today/useDayEntryRenderer.tsx` + `web/src/app/TaskListView.tsx` (active for Upcoming too)
- Test: `web/src/app/todaySlotRows.test.tsx` (new)

**Interfaces:**
- Consumes: `gatherSlotRows`, `followsClock`, `GatherOptions` (Task 1).
- Produces: `GroupInput.slotViews?: (date: string) => SlotView[]`; groups of Today/Upcoming carry `slot` entries and `slot`-marked rows.

- [ ] **Step 1: Failing component test** `web/src/app/todaySlotRows.test.tsx` (copy the `beforeEach`/`afterEach` and imports block of `todayTimeline.test.tsx`; system time Wednesday 11 November 2026 07:00):

```tsx
import { createSlot } from '../lib/slots'

it('Today shows a slot as one row with its tasks under it, in its order', async () => {
  const b = await createTask({ title: 'Second', due: { date: '2026-11-11' } })
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const other = await createTask({ title: 'Loose', due: { date: '2026-11-11', time: '09:00' } })
  const { id } = await createSlot({ title: 'Admin', date: '2026-11-11', start: '16:00', minutes: 45, task_ids: [a, b], color: '' })
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  const head = () => document.querySelector<HTMLElement>(`[data-entry-key="slot:${id}"]`)
  await waitFor(() => !!head(), 'the slot row')
  expect(head()!.textContent).toContain('Admin')
  expect(head()!.textContent).toContain('16:00')
  expect(head()!.textContent).toContain('16:45')
  const order = [...document.querySelectorAll<HTMLElement>(`[data-entry-key="slot:${id}"], [data-task-id]`)].map((el) => el.dataset.taskId ?? 'SLOT')
  expect(order).toEqual([other, 'SLOT', a, b])
  expect(document.querySelector(`[data-task-id="${a}"]`)!.hasAttribute('data-in-slot')).toBe(true)
  await r.unmount()
})

it('a layout that does not follow the clock keeps one row per task and no slot row', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const b = await createTask({ title: 'Second', due: { date: '2026-11-11' } })
  await createSlot({ title: 'Admin', date: '2026-11-11', start: '16:00', minutes: 45, task_ids: [a, b], color: '' })
  await setListDisplay({ kind: 'today' }, { sortBy: 'priority' })
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!document.querySelector(`[data-task-id="${a}"]`) && !!document.querySelector(`[data-task-id="${b}"]`), 'both rows')
  expect(document.querySelector('[data-entry-key^="slot:"]')).toBeNull()
  expect(document.querySelector('[data-in-slot]')).toBeNull()
  await r.unmount()
})
```

Imports: `setListDisplay` from `../lib/listDisplay`. Match `createSlot`'s `NewSlot` fields in `lib/slots.ts` (line ~285) exactly before running.

- [ ] **Step 2: Run, see it fail** — `npx vitest run src/app/todaySlotRows.test.tsx` → FAIL (no slot row).

- [ ] **Step 3: Implement**
  - `lib/slots.ts`: replace `useSlotStart` with

```ts
/** For Today's and Upcoming's lists: a task's slot start (slot-list-order D1) and a day's slot views (today-slot-rows D2). */
export function useSlotLists(tasks: ReadonlyMap<string, Task>): { start: ((task: Pick<Task, 'id' | 'due' | 'deleted_at'>) => string | null) | undefined; viewsOn: ((date: string) => SlotView[]) | undefined } {
  const slots = useSlots()
  return useMemo(() => slots.length ? {
    start: (task) => (task.due?.time ? null : slotOf(task, slots)?.start ?? null),
    viewsOn: (date) => slotsOnDate(slots, date, tasks),
  } : { start: undefined, viewsOn: undefined }, [slots, tasks])
}
```

  and update every caller of `useSlotStart` (`git grep useSlotStart`) to `useSlotLists(taskMap).start`.
  - `useListModel.ts`: on the existing `const slotStart = useSlotStart() // …` line write `const slots = useSlotLists(taskMap) // …`; on the `listGroups({…})` line pass `slotStart: slots.start, slotViews: slots.viewsOn` and in the deps list replace `slotStart` with `slots`. Line count must not change.
  - `lib/listGroups.ts`: `GroupInput` gets `slotViews?: (date: string) => SlotView[]`; at the end of `listGroups`:

```ts
  if ((p.view === 'today' || p.view === 'upcoming') && p.slotViews && followsClock(p.display)) {
    const dates = [...new Set(groups.map((g) => g.dropDay ?? (TODAY_DAY_KEY_SET.has(g.key) ? p.today : null)).filter(Boolean))] as string[]
    return gatherSlotRows(groups, new Map(dates.map((d) => [d, p.slotViews!(d)])), {
      dateOf: (g) => g.dropDay ?? (TODAY_DAY_KEY_SET.has(g.key) ? p.today : null),
      partKeyOf: p.dayParts ? (start) => TODAY_DAY_KEYS[partOfTime(start)] : null,
      timeOf: (task) => localDueOf(task.due)?.time ?? p.slotStart?.(task) ?? null,
    })
  }
```

  with `const TODAY_DAY_KEY_SET = new Set(Object.values(TODAY_DAY_KEYS))` next to `TODAY_DAY_KEYS`. Check the exact field names `p.display`, `p.dayParts` against `GroupInput` and use those. `partKeyOf` applies to Today only: in Upcoming pass `null` (a day group holds every part).
  - `lib/dayTimeline.ts` `placeDayEntries`: `out[i] = { ...out[i], entries: [...(out[i].entries ?? []), ...anchor(out[i], list, o.timeOf)] }`, and in `anchor` skip rows with `r.slot` when choosing `tops` (an entry anchors to the slot's first row only through the slot entry).
  - `useDayEntryRenderer(active, …)`: `TaskListView` passes `route.view === 'today' || route.view === 'upcoming'`.

- [ ] **Step 4: Run** `npx vitest run src/app/todaySlotRows.test.tsx src/app/todayTimeline.test.tsx src/lib` → PASS (the slot row may render empty until Task 3; assert only what Task 2 owns if needed, then complete in Task 3).

- [ ] **Step 5: Commit** `git commit -m "Today, Upcoming: gather slot rows while the list follows the clock (today-slot-rows D1)"`

---

### Task 3: Draw the slot row, the slot's rows, folding

**Files:**
- Modify: `web/src/app/today/DayEntryRow.tsx` (slot kind, desktop + phone), `web/src/app/task-list/ListGroups.tsx` (`withEntries` order + folded rows; `useRowRenderer` passes `inSlot`), `web/src/app/TaskRow.tsx` (`inSlot` prop: `data-in-slot`, no slot in the time column), `web/src/phone/screens/PhoneTaskRow.tsx` (`data-in-slot` attr), `web/src/index.css` (indent)
- Test: `web/src/app/todaySlotRows.test.tsx`

**Interfaces:**
- Consumes: `DayEntry` slot kind, `ListRow.slot`.
- Produces: `TaskRowProps.inSlot?: boolean`; `withEntries(rows, render, entries, renderEntry, folded?: (slotId: string) => boolean)`.

- [ ] **Step 1: Failing tests** (append to `todaySlotRows.test.tsx`):

```tsx
it('the slot row shows its progress, folds its tasks away and remembers it, and opens the slot', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const { id } = await createSlot({ title: 'Admin', date: '2026-11-11', start: '16:00', minutes: 45, task_ids: [a], color: '' })
  navigate({ view: 'today' })
  let r = await render(<TaskListView route={{ view: 'today' }} />)
  const head = () => document.querySelector<HTMLElement>(`[data-entry-key="slot:${id}"]`)
  await waitFor(() => !!head(), 'the slot row')
  expect(head()!.textContent).toContain('0 of 1 done')
  await click(head()!.querySelector<HTMLElement>('[data-slot-fold]')!)
  await waitFor(() => !document.querySelector(`[data-task-id="${a}"]`), 'folded')
  await r.unmount()
  r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!head(), 'the slot row again')
  expect(document.querySelector(`[data-task-id="${a}"]`)).toBeNull()
  await click(head()!.querySelector<HTMLElement>('[data-slot-fold]')!)
  await waitFor(() => !!document.querySelector(`[data-task-id="${a}"]`), 'open again')
  await click(head()!.querySelector<HTMLElement>('[data-entry-open]')!)
  await waitFor(() => !!document.querySelector(`[data-slot-details="${id}"]`), 'the slot popover')
  await r.unmount()
})

it('a habit before the slot is drawn before the slot row, never between it and its tasks', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const stretch = await habit('Stretch', { date: '2026-11-11', time: '15:30' }) // the helper of todayTimeline.test, copied
  const { id } = await createSlot({ title: 'Admin', date: '2026-11-11', start: '16:00', minutes: 45, task_ids: [a], color: '' })
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!document.querySelector(`[data-entry-key="slot:${id}"]`) && !!document.querySelector(`[data-entry-key="habit:${stretch}"]`), 'both entries')
  const order = [...document.querySelectorAll<HTMLElement>('[data-entry-key], [data-task-id]')].map((el) => el.dataset.taskId ?? el.dataset.entryKey)
  expect(order.indexOf(`habit:${stretch}`)).toBeLessThan(order.indexOf(`slot:${id}`))
  expect(order.indexOf(`slot:${id}`) + 1).toBe(order.indexOf(a))
  await r.unmount()
})

it('on the phone screens the slot row is a phone row and its tasks are indented', async () => {
  const a = await createTask({ title: 'First', due: { date: '2026-11-11' } })
  const { id } = await createSlot({ title: 'Admin', date: '2026-11-11', start: '16:00', minutes: 45, task_ids: [a], color: '' })
  navigate({ view: 'today' })
  const r = await render(<GroupBarContext value={false}><TaskListView route={{ view: 'today' }} /></GroupBarContext>)
  const head = () => document.querySelector<HTMLElement>(`[data-entry-key="slot:${id}"]`)
  await waitFor(() => !!head() && !!document.querySelector(`[data-task-id="${a}"]`), 'the slot and its task')
  expect(head()!.hasAttribute('data-phone-row')).toBe(true)
  expect(head()!.hasAttribute('data-task-id')).toBe(false)
  expect(document.querySelector(`[data-task-id="${a}"]`)!.hasAttribute('data-in-slot')).toBe(true)
  await r.unmount()
})
```

Imports: `GroupBarContext` from `../ui`; copy `habit()` from `todayTimeline.test.tsx` (line 38). Note the phone screens draw task rows through `PhoneChrome`'s `TaskRowDrawContext`; if `GroupBarContext` alone leaves desktop task rows, assert `data-in-slot` on whichever row element carries `data-task-id`.

- [ ] **Step 2: Run, see them fail.**

- [ ] **Step 3: Implement**
  - `withEntries`: render entries anchored before a row as non-slot entries first, then slot entries; skip a row whose `slot` is folded (`folded?.(r.slot)`), including its subtasks (they carry the same `slot`). `HeadedGroup` passes `(id) => collapsedGroups.has(groupKey(view, 'slot:' + id))`.
  - `DayEntryRow`: for `entry.kind === 'slot'` render `<SlotEntryRow view={entry.view} />`. It reads `useCollapsedGroups()` and the route view (pass `view` through `DayEntryContext`), toggles with `setGroupCollapsed(view, 'slot:' + id, !folded)`, and opens `SlotDetails` in the app's popover (follow how `TimedEvent` opens its event popover in `calendar/TodayAgenda.tsx`). Desktop anatomy: a task row's (`row-pad`, `@container/row`, lead slot, a 20 px chevron button `data-slot-fold` with `aria-expanded`, `data-row-time` holding `formatWallTime(time)–formatWallTime(end)`, then the open button `data-entry-open data-row-open` with the `layers` icon tinted `data-hue` from the slot colour, `slotName(view.slot)` and `slotCount(view)` in muted meta). Phone anatomy: the habit phone row's markup with the chevron in the check column and `data-phone-row={entry.key}`. `data-drop-target={'slot:' + id}` on the `li` (Task 4 uses it).
  - `TaskRow`: `inSlot` → `data-in-slot` on the `li`, and pass `slot={inSlot ? null : slotInColumn}` to `TimeCell`. `useRowRenderer` passes `inSlot={!!r.slot}`; `PhoneTaskRow` adds `'data-in-slot': inSlot ? '' : undefined` to `attrs`.
  - `index.css` next to the phone row rules: `li[data-in-slot] { padding-inline-start: 1.75rem; }` and `[data-phone-row][data-in-slot] { padding-inline-start: 1.5rem; }` (the tree's `--row-step` values).

- [ ] **Step 4: Run** the new tests plus `src/app/todayTimeline.test.tsx src/app/task-list` → PASS.

- [ ] **Step 5: Commit** `git commit -m "Today, Upcoming: draw the slot row, fold it, indent its tasks (today-slot-rows D3, D4)"`

---

### Task 4: Drags onto, within and out of a slot

**Files:**
- Create: `web/src/app/task-list/slotDrop.ts`, `web/src/app/task-list/slotDrop.test.ts`
- Modify: `web/src/lib/slots.ts` (`placeChanges`, `placeTaskInSlot`), `web/src/app/task-list/useListScreen.tsx` (wrap `todayDrop`), `web/src/app/task-list/TaskListRow.tsx` (`dropKey` for slot rows and their neighbours in the clock layout), `web/src/lib/viewOrderMove.ts` type union
- Test: `slotDrop.test.ts`, `src/lib/slots.test.ts`, `todaySlotRows.test.tsx`

**Interfaces:**
- Consumes: `ListRow.slot`, slot row `data-drop-target="slot:<id>"`, `addChanges`, `takeOutOfSlot`, `runSlot`.
- Produces: `type SlotDrop = { slot: string; before: string | null } | { leave: string }`; `slotDrop(groups, task, target, y): { indicator?: DropAt; drop: SlotDrop } | null`; `placeChanges(slot, task, viewedDue, slots, canEdit, before): SlotBatch`; `placeTaskInSlot(slotId, taskId, before, zone?)`.

- [ ] **Step 1: Failing tests.** `src/lib/slots.test.ts`:

```ts
it('placeChanges puts the task before another of the slot, moving it when it is already there', () => {
  const slot = { id: 's', date: '2026-11-13', task_ids: ['a', 'b', 'c'], deleted_at: null } as Slot
  const r = placeChanges(slot, { id: 'c', due: { date: '2026-11-13' } }, { date: '2026-11-13' }, [slot], true, 'a')
  expect('changes' in r && r.changes[0].patch).toEqual({ task_ids: ['c', 'a', 'b'] })
  const add = placeChanges(slot, { id: 'x', due: { date: '2026-11-13' } }, { date: '2026-11-13' }, [slot], true, 'b')
  expect('changes' in add && add.changes[0].patch).toEqual({ task_ids: ['a', 'x', 'b', 'c'] })
})
```

`slotDrop.test.ts` (pure; build groups with `slot`-marked rows as in Task 1, stub `document.querySelector` rects with happy-dom elements carrying `data-drop-target` and a mocked `getBoundingClientRect`):

```ts
it('onto the slot row: join at the end', () => expect(slotDrop(groups, free, 'slot:s', 0)?.drop).toEqual({ slot: 's', before: null }))
it('over a slot row, upper half: before it', () => expect(slotDrop(groups, free, 'task:b', 5)?.drop).toEqual({ slot: 's', before: 'b' }))
it('a slot task over a row outside its slot: leave', () => expect(slotDrop(groups, a, 'task:loose', 5)?.drop).toEqual({ leave: 's' }))
it('a free task over a free row: not a slot drop', () => expect(slotDrop(groups, free, 'task:loose', 5)).toBeNull())
```

and one component test: dragging is hard to drive in happy-dom, so test the writers through `applySlotDrop(drop, taskId)` instead: join, reorder, leave; assert the slot's `task_ids` in `db.slots` and that the left task keeps its date.

- [ ] **Step 2: Run, see them fail.**

- [ ] **Step 3: Implement**
  - `lib/slots.ts`: `placeChanges` = `addChanges(...)`, then replace its slot patch's `task_ids` with the list less the task, the task inserted before `before` (end when null or not found); when the task is already listed and `addChanges` returned no slot patch, push one. `placeTaskInSlot(slotId, taskId, before, zone?)` mirrors `addTaskToSlot` (line ~247) with `placeChanges`.
  - `slotDrop.ts`: `slot:<id>` target → `{ slot: id, before: null }`; `task:<id>` target whose row has `slot` → upper half (`y < rect.top + rect.height / 2`) `before: id`, lower half `before:` the next row of that slot or `null`; indicator `{ id, zone: 'before' | 'after' }`. A dragged row with `slot` and a target outside its slot (another row, another slot is handled above) → `{ leave: slotId }`. Otherwise `null`.
  - `useListScreen.tsx`: where `today: ownOrder?.todayDrop` is passed to `useListDrag`, pass `withSlotDrops(ownOrder?.todayDrop, upcomingCal.groups)` (defined in `slotDrop.ts`): `resolve` tries `slotDrop` first, `move` runs `applySlotDrop` for a `SlotDrop` (`'slot' in d || 'leave' in d`) and the base `move` otherwise. `applySlotDrop` uses `runSlot(placeTaskInSlot(...))` or `runSlot(takeOutOfSlot(slot, taskId))` and returns the task id when it ran. Widen `TodayListDrop` in `useListDrag.ts` to `GroupDrop | DayDrop | SlotDrop`.
  - `TaskListRow.tsx`: `dropKey={reorderable || slotDrops ? `task:${task.id}` : undefined}` with a new prop `slotDrops` set by `useRowRenderer` when the list follows the clock and the row is top-level (`c.slotDrops && r.depth === 0`); `RowContext.slotDrops` comes from `useListScreen` (Today/Upcoming and `followsClock(m.display)`).

- [ ] **Step 4: Run** the new tests and `src/app/task-list src/lib/slots.test.ts` → PASS.

- [ ] **Step 5: Commit** `git commit -m "Today, Upcoming: drag onto, within and out of a slot (today-slot-rows D5)"`

---

### Task 5: Wrap-up and checks

**Files:** `docs/slots.md`, `fork/CHANGES.md`, `openspec/changes/today-slot-rows/tasks.md` (tick), spec text if the drag-out Undo differs (see below).

- [ ] **Step 1:** `docs/slots.md`: a short "In Today and Upcoming" paragraph (under 600 words total for the page, `make docs-check`). `fork/CHANGES.md`: a row "Slot rows in Today and Upcoming … | Issue #2677". Tick `tasks.md`.
- [ ] **Step 2:** Drag out is two writes when it also changes the part (leave + the list's own drop). If implemented as `takeOutOfSlot` only (the task keeps its part), the spec's "one action with Undo" holds; keep it that way and say so in the design D5 text.
- [ ] **Step 3:** Run from `web/`: `TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run src/lib src/app/today src/app/task-list src/app/todayTimeline.test.tsx src/app/todaySlotRows.test.tsx src/app/calendar src/phone` (phone failures only from the PullToSync clash), `npx eslint <changed files>`, `npx tsc -b --noEmit`, `npm run --silent knip`, `node scripts/i18n-check.mjs`; from the root `make openspec-validate docs-check`; bundle budget as in `fork/AGENTS.md`.
- [ ] **Step 4:** Commit, push `fork/today-slot-rows`, open the fork PR with the checks and what was not checked on a device.
