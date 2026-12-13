# Calendar zoom Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the Day and Week views, Ctrl/⌘ + wheel, a two-finger pinch, and three menu items change the time grid's hour height. The zoom is anchored on the pointer and is not remembered.

**Architecture:** The pure maths lives in `web/src/lib/gridScale.ts`. A React context in `web/src/app/calendar/gridScale.tsx` carries the live px-per-minute; its default is upstream's `PX_PER_MIN`, so anything outside the provider is unchanged. Every grid measure that used the `PX_PER_MIN` constant reads `useGridScale()` instead. `useGridZoom` (state, wheel, pinch, anchoring) lives in `CalendarView`, so the zoom resets when the page unmounts.

**Tech Stack:** React 19 + TypeScript, Vitest with happy-dom, Tailwind.

**Spec:** `fork/plans/2026-12-11-calendar-zoom-design.md` (decisions Z1–Z8). Read it first.

## Global Constraints

- Scale range: `MIN_SCALE = 0.4`, `MAX_SCALE = 2.4`, `DEFAULT_SCALE = PX_PER_MIN` (0.8), all in px per minute (Z1).
- Not remembered: no localStorage, no meta, no sync. Plain React state in `CalendarView` (Z2).
- Day and Week time grids only. Month, Plan, the agenda list and the all-day band are unchanged (Z3).
- Wheel step: `scale × 1.1^(−deltaY / 100)`, only with `ctrlKey || metaKey`, only over the grid scroller, and `preventDefault` only then (Z4).
- Menu step: × 1.25 / ÷ 1.25. Strings, exactly: "Larger time slots", "Smaller time slots", "Default size" (Z7). English only: run `node scripts/i18n/extract.mjs --write`, and add nothing to the other catalogs (fork/AGENTS.md).
- `PX_PER_MIN` and `GRID_HEIGHT` stay exported from `web/src/app/calendar/grid.ts` with the same values. Change upstream files only as much as needed.
- Lint: `eslint --max-warnings 0`, max 250 lines per function. `CalendarView` is close to that limit, so add at most 4 lines to it and put any new logic in the new files.
- Every commit message ends with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01YZYgp8BEvmeyryBNasWx9p
  ```
- Run tests as CI does: `TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run <files>` from `web/`.

## Review Focus

1. **Click and drop at a non-default scale.** Double-clicking or long-pressing the grid at scale 1.6 creates at the slot under the pointer, and a drag drops at the time under the pointer. Pinned in Task 2 (click) and Task 3 (`useCalendarDrag` gets the live scale).
2. **A trackpad pinch on macOS** arrives as wheel events with `ctrlKey` and small `deltaY` (±1…10). It must zoom smoothly, neither stuck nor jumping. Pinned in Task 1 (`wheelScale` with deltaY 3).
3. **Hitting a limit.** Repeated zoom stays at 0.4 or 2.4, the scroll position does not drift, and the menu item for that direction is disabled. Pinned in Task 1 (clamp) and Task 4 (disabled items).
4. **Leaving and coming back.** Unmounting CalendarView and mounting it again shows 48 px an hour. Pinned in Task 3.
5. **A pinch never drops a task.** When a second finger lands during a one-finger drag, the drag is cancelled, not dropped. Pinned in Task 3: the pinch handler calls the drag's cancel, or the test proves the existing drag ignores a second pointer.

---

### Task 1: Pure scale maths

**Files:**
- Create: `web/src/lib/gridScale.ts`
- Test: `web/src/lib/gridScale.test.ts`

**Interfaces:**
- Produces:
  - `MIN_SCALE: 0.4`, `MAX_SCALE: 2.4`, `DEFAULT_SCALE: number` (= `PX_PER_MIN`)
  - `clampScale(s: number): number`
  - `wheelScale(scale: number, deltaY: number): number`
  - `pinchScale(startScale: number, startDistance: number, distance: number): number`
  - `stepScale(scale: number, dir: 'in' | 'out'): number`
  - `minuteAtPointer(clientY: number, gridTop: number, scale: number): number`
  - `anchoredScrollTop(scrollTop: number, minute: number, oldScale: number, newScale: number): number`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { anchoredScrollTop, clampScale, DEFAULT_SCALE, MAX_SCALE, MIN_SCALE, minuteAtPointer, pinchScale, stepScale, wheelScale } from './gridScale'

describe('grid scale (fork: calendar-zoom Z1, Z4–Z7)', () => {
  it('defaults to upstream 48 px an hour and clamps to 0.4–2.4', () => {
    expect(DEFAULT_SCALE).toBe(0.8)
    expect(clampScale(0.1)).toBe(MIN_SCALE)
    expect(clampScale(9)).toBe(MAX_SCALE)
    expect(clampScale(1.2)).toBe(1.2)
  })
  it('a wheel notch up (negative deltaY) zooms in by 10 %, down zooms out', () => {
    expect(wheelScale(1, -100)).toBeCloseTo(1.1)
    expect(wheelScale(1, 100)).toBeCloseTo(1 / 1.1)
  })
  it('a trackpad pinch (small deltaY) moves a little, never a jump', () => {
    const s = wheelScale(1, -3)
    expect(s).toBeGreaterThan(1)
    expect(s).toBeLessThan(1.01)
  })
  it('wheel and pinch stay inside the limits', () => {
    expect(wheelScale(MAX_SCALE, -1000)).toBe(MAX_SCALE)
    expect(pinchScale(0.8, 100, 10)).toBe(MIN_SCALE)
  })
  it('a pinch scales by the ratio of finger distances', () => {
    expect(pinchScale(0.8, 100, 200)).toBeCloseTo(1.6)
  })
  it('menu steps are x1.25 and /1.25', () => {
    expect(stepScale(0.8, 'in')).toBeCloseTo(1)
    expect(stepScale(1, 'out')).toBeCloseTo(0.8)
    expect(stepScale(MAX_SCALE, 'in')).toBe(MAX_SCALE)
  })
  it('the minute under the pointer stays under the pointer (Z6)', () => {
    // grid top on screen at 100 px, pointer at 340 px, 0.8 px/min: minute 300 (05:00)
    const minute = minuteAtPointer(340, 100, 0.8)
    expect(minute).toBe(300)
    // scrolled 50 px, zoom 0.8 -> 1.6: the minute moves 240 px down the content, so scroll 240 more
    expect(anchoredScrollTop(50, minute, 0.8, 1.6)).toBe(290)
    expect(anchoredScrollTop(0, 0, 0.8, 1.6)).toBe(0)
  })
})
```

- [ ] **Step 2: Run the test and see it fail**

Run: `cd web && TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run src/lib/gridScale.test.ts`
Expected: FAIL. Cannot resolve `./gridScale`.

- [ ] **Step 3: Implement**

```ts
// The time grid's zoom (fork: calendar-zoom, fork/plans/2026-12-11-calendar-zoom-design.md):
// the hour height as px per minute, and the maths that keeps the pointer's minute in place.
// lib never imports app (web layering): grid.ts's PX_PER_MIN is defined from DEFAULT_SCALE instead.

export const MIN_SCALE = 0.4
export const MAX_SCALE = 2.4
/** Upstream's 48 px an hour. */
export const DEFAULT_SCALE = 0.8

export function clampScale(s: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, s))
}

/** One wheel event with Ctrl/⌘ (Z4): a mouse notch (|deltaY| ≈ 100) is 10 %; a trackpad pinch's small deltas move a little. */
export function wheelScale(scale: number, deltaY: number): number {
  return clampScale(scale * 1.1 ** (-deltaY / 100))
}

/** A two-finger pinch (Z5): the start scale times how far the fingers have spread. */
export function pinchScale(startScale: number, startDistance: number, distance: number): number {
  return startDistance > 0 ? clampScale((startScale * distance) / startDistance) : clampScale(startScale)
}

/** The menu items (Z7). */
export function stepScale(scale: number, dir: 'in' | 'out'): number {
  return clampScale(dir === 'in' ? scale * 1.25 : scale / 1.25)
}

/** The minute of the day under a screen y, given the grid's top on screen. */
export function minuteAtPointer(clientY: number, gridTop: number, scale: number): number {
  return (clientY - gridTop) / scale
}

/** The scroll offset that keeps `minute` at the same screen y after the scale changes (Z6). */
export function anchoredScrollTop(scrollTop: number, minute: number, oldScale: number, newScale: number): number {
  return Math.max(0, scrollTop + minute * (newScale - oldScale))
}
```

Then, in `web/src/app/calendar/grid.ts`, change `export const PX_PER_MIN = 0.8` to:

```ts
import { DEFAULT_SCALE } from '../../lib/gridScale'
/** 48 px per hour, 12 px per 15-minute slot: the default of the zoomable scale (fork: calendar-zoom). */
export const PX_PER_MIN = DEFAULT_SCALE
```

- [ ] **Step 4: Run the test and see it pass**

Run: `cd web && TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run src/lib/gridScale.test.ts src/lib/calendar.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/gridScale.ts web/src/lib/gridScale.test.ts web/src/app/calendar/grid.ts
git commit -m "feat(calendar): grid scale maths (fork: calendar-zoom)"
```

---

### Task 2: The grid draws at the live scale

**Files:**
- Create: `web/src/app/calendar/gridScale.tsx`
- Modify:
  - `web/src/app/calendar/DayColumn.tsx`: `HourGutter` (line 65), `DayColumn` (lines 237–328), `TaskBlock` (353–355), `OverflowStack` (440)
  - `web/src/app/calendar/FrameBand.tsx:37`
  - `web/src/app/calendar/SlotBlock.tsx:53-54`
- Test: `web/src/app/calendar/gridScale.test.tsx`

**Interfaces:**
- Consumes: `DEFAULT_SCALE` (Task 1).
- Produces:
  - `GridScaleContext` (React context, default `DEFAULT_SCALE`)
  - `useGridScale(): number` (px per minute)
  - `gridHeight(scale: number): number` (`DAY_MINUTES * scale`)
  - `data-hour-gutter` on `HourGutter`'s root, which Task 3 measures for the anchor

- [ ] **Step 1: Write the failing test**

```tsx
// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { render } from '../../ui/test-utils'
import { HourGutter } from './DayColumn'
import { GridScaleContext } from './gridScale'

describe('the grid draws at the live scale (fork: calendar-zoom)', () => {
  it('outside a provider the gutter is upstream 48 px an hour', async () => {
    const r = await render(<HourGutter />)
    const labels = r.container.querySelectorAll<HTMLElement>('[data-hour-label]')
    expect(labels[1].style.top).toBe('48px')
    expect(r.container.querySelector<HTMLElement>('[data-hour-gutter]')!.style.height).toBe(`${24 * 48}px`)
    await r.unmount()
  })
  it('at 1.6 px a minute an hour is 96 px', async () => {
    const r = await render(<GridScaleContext value={1.6}><HourGutter /></GridScaleContext>)
    expect(r.container.querySelectorAll<HTMLElement>('[data-hour-label]')[1].style.top).toBe('96px')
    expect(r.container.querySelector<HTMLElement>('[data-hour-gutter]')!.style.height).toBe(`${24 * 96}px`)
    await r.unmount()
  })
})
```

Also add a DayColumn test, for Review Focus 1. Copy how `web/src/app/calendarAdd.test.tsx` renders `CalendarView` and starts an add (grep it for `data-cal-grid` or the double-click helper it uses). Wrap `CalendarView`'s rendered day in `<GridScaleContext value={1.6}>`, or for Task 2 alone render `<DayColumn …>` with the props that test uses. A double-click at `clientY = gridTop + 192` (2 hours at 96 px an hour) must open the add at 02:00. Name the test `'at 1.6 px a minute a double-click at 192 px adds at 02:00'`.

- [ ] **Step 2: Run the tests and see them fail**

Run: `cd web && TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run src/app/calendar/gridScale.test.tsx`
Expected: FAIL. `./gridScale` is missing.

- [ ] **Step 3: Implement**

`web/src/app/calendar/gridScale.tsx`:

```tsx
// The live hour height of the Day and Week grids (fork: calendar-zoom): CalendarView provides it,
// anything outside the provider draws at upstream's PX_PER_MIN.
import { createContext, useContext } from 'react'
import { DAY_MINUTES } from '../../lib/calendar'
import { DEFAULT_SCALE } from '../../lib/gridScale'

export const GridScaleContext = createContext(DEFAULT_SCALE)

/** Px per minute of the grid being drawn. */
export function useGridScale(): number {
  return useContext(GridScaleContext)
}

export function gridHeight(scale: number): number {
  return DAY_MINUTES * scale
}
```

Then in each component that uses `PX_PER_MIN` or `GRID_HEIGHT`, add `const pxm = useGridScale()` as the component's first line, and replace each `PX_PER_MIN` in that component's body with `pxm` and each `GRID_HEIGHT` with `gridHeight(pxm)`:

- `HourGutter`: the root also gets `data-hour-gutter`: `<div data-hour-gutter className="relative w-12 shrink-0" style={{ height: gridHeight(pxm) }} aria-hidden>`.
- `DayColumn`: every use from line 237 to line 328, including `slotFromOffset(…, PX_PER_MIN)`, `pxPerMinute={PX_PER_MIN}` passed to `EventBlockView`, and the `backgroundSize` string.
- `TaskBlock` (353, 355) and `OverflowStack` (440).
- `FrameBand` (37) and `SlotBlock` (53–54).

Remove `PX_PER_MIN` and `GRID_HEIGHT` from those files' imports of `./grid` where no use remains. `CalendarView.tsx` is changed in Task 3, not here.

- [ ] **Step 4: Run the tests and see them pass**

Run: `cd web && TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run src/app/calendar src/app/calendarAdd.test.tsx src/lib/calendar.test.ts`
Expected: PASS. No test changes at the default scale.

- [ ] **Step 5: Commit**

```bash
git add web/src/app/calendar
git commit -m "feat(calendar): the Day and Week grids draw at a live scale (fork: calendar-zoom)"
```

---

### Task 3: Ctrl/⌘ + wheel and pinch zoom the grid, anchored, reset on leave

**Files:**
- Create: `web/src/app/calendar/useGridZoom.ts`
- Modify: `web/src/app/CalendarView.tsx`: line 176 (initial scroll), 216 (`useCalendarDrag`), the JSX around line 336 (the scroller). Net +4 lines at most.
- Test: `web/src/app/calendarZoom.test.tsx`

**Interfaces:**
- Consumes: `wheelScale`, `pinchScale`, `minuteAtPointer`, `anchoredScrollTop`, `clampScale`, `DEFAULT_SCALE` (Task 1); `GridScaleContext`, `data-hour-gutter` (Task 2).
- Produces: `useGridZoom(scroller: RefObject<HTMLDivElement | null>, enabled: boolean): { scale: number; zoomTo(next: number, clientY?: number): void }`. `enabled` is false in agenda mode. Task 4 uses `zoomTo`.

- [ ] **Step 1: Write the failing tests**

`web/src/app/calendarZoom.test.tsx`. Copy the setup (fake IndexedDB, `viewport`, `beforeEach`) from `web/src/app/calendarCompleted.test.tsx` lines 1–55, then:

```tsx
const hourTop = () => document.querySelectorAll<HTMLElement>('[data-hour-label]')[1].style.top
const scroller = () => document.querySelector<HTMLElement>('[data-hour-gutter]')!.closest<HTMLElement>('.overflow-auto')!
function wheel(el: HTMLElement, deltaY: number, mods: { ctrlKey?: boolean; metaKey?: boolean } = {}) {
  const e = new WheelEvent('wheel', { deltaY, clientY: 300, bubbles: true, cancelable: true, ...mods })
  act(() => { el.dispatchEvent(e) })
  return e
}

describe('calendar zoom (fork: calendar-zoom)', () => {
  it('Ctrl + wheel over the Week grid makes hours taller and blocks page zoom; a plain wheel only scrolls', async () => {
    const r = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    expect(hourTop()).toBe('48px')
    const plain = wheel(scroller(), -100)
    expect(plain.defaultPrevented).toBe(false)
    expect(hourTop()).toBe('48px')
    const zoom = wheel(scroller(), -100, { ctrlKey: true })
    expect(zoom.defaultPrevented).toBe(true)
    await waitFor(() => parseFloat(hourTop()) > 48, 'taller hours')
    wheel(scroller(), -100, { metaKey: true })
    await waitFor(() => parseFloat(hourTop()) > 55, 'Cmd zooms too')
    await r.unmount()
  })
  it('Ctrl + wheel outside the grid is left to the browser', async () => {
    const r = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    const e = wheel(document.body, -100, { ctrlKey: true })
    expect(e.defaultPrevented).toBe(false)
    expect(hourTop()).toBe('48px')
    await r.unmount()
  })
  it('a two-finger pinch spreading to twice the distance doubles the hour height', async () => {
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    const el = scroller()
    const p = (type: string, id: number, y: number) => act(() => { el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: 100, clientY: y, bubbles: true })) })
    p('pointerdown', 1, 200); p('pointerdown', 2, 300)
    p('pointermove', 2, 400)
    p('pointerup', 2, 400); p('pointerup', 1, 200)
    await waitFor(() => hourTop() === '96px', 'doubled')
    await r.unmount()
  })
  it('leaving the calendar and coming back shows the default height (Z2)', async () => {
    const a = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
    wheel(scroller(), -300, { ctrlKey: true })
    await waitFor(() => parseFloat(hourTop()) > 48, 'zoomed')
    await a.unmount()
    const b = await render(<CalendarView mode="week" date={DATE} />)
    await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid again')
    expect(hourTop()).toBe('48px')
    await b.unmount()
  })
})
```

Add one more test for Review Focus 5: start a one-finger drag of a task block (copy the drag helper from an existing calendar drag test; grep `web/src/app` for `useCalendarDrag` tests or `data-cal-id` pointerdown). Then land a second `pointerdown` (pointerId 2, touch) on the scroller, then lift both. The task's due time is unchanged. Name it `'a second finger during a drag cancels the drag, it never drops'`.

- [ ] **Step 2: Run the tests and see them fail**

Run: `cd web && TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run src/app/calendarZoom.test.tsx`
Expected: FAIL. The hour stays at 48px after the Ctrl+wheel.

- [ ] **Step 3: Implement `useGridZoom`**

```ts
// Ctrl/⌘ + wheel and a two-finger pinch over the Day/Week grid change its hour height, keeping
// the minute under the pointer in place (fork: calendar-zoom Z4–Z6). State only: leaving resets it (Z2).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { anchoredScrollTop, clampScale, DEFAULT_SCALE, minuteAtPointer, pinchScale, wheelScale } from '../../lib/gridScale'

export function useGridZoom(scroller: RefObject<HTMLDivElement | null>, enabled: boolean) {
  const [scale, setScale] = useState(DEFAULT_SCALE)
  const live = useRef(scale)
  live.current = scale
  const pending = useRef<{ minute: number; old: number } | null>(null)

  const zoomTo = useCallback((next: number, clientY?: number) => {
    const el = scroller.current
    const old = live.current
    const s = clampScale(next)
    if (s === old) return
    const gutter = el?.querySelector<HTMLElement>('[data-hour-gutter]')
    if (el && gutter) {
      const box = el.getBoundingClientRect()
      const y = clientY ?? box.top + el.clientHeight / 2
      pending.current = { minute: minuteAtPointer(y, gutter.getBoundingClientRect().top, old), old }
    }
    setScale(s)
  }, [scroller])

  // After the grid has redrawn at the new scale, move the scroll so the anchored minute is where it was.
  useLayoutEffect(() => {
    const el = scroller.current, p = pending.current
    if (!el || !p) return
    pending.current = null
    el.scrollTop = anchoredScrollTop(el.scrollTop, p.minute, p.old, scale)
  }, [scale, scroller])

  useEffect(() => {
    const el = scroller.current
    if (!el || !enabled) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      zoomTo(wheelScale(live.current, e.deltaY), e.clientY)
    }
    const touches = new Map<number, { x: number; y: number }>()
    let start: { dist: number; scale: number } | null = null
    const dist = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size === 2) start = { dist: dist(), scale: live.current }
    }
    const move = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (start && touches.size === 2) {
        const [a, b] = [...touches.values()]
        zoomTo(pinchScale(start.scale, start.dist, dist()), (a.y + b.y) / 2)
      }
    }
    const up = (e: PointerEvent) => { touches.delete(e.pointerId); if (touches.size < 2) start = null }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
  }, [scroller, enabled, zoomTo])

  return { scale, zoomTo }
}
```

The pinch must also stop a drag (Review Focus 5). Read `web/src/app/calendarDrag.ts` and find how a drag ends without dropping (a cancel function, or `pointercancel` handling). If `useCalendarDrag` returns a cancel, call it from `down` when `touches.size === 2`. If it already ignores a second pointer, the test proves that and no change is needed. Write down which case applied in the report.

- [ ] **Step 4: Wire it into `CalendarView`**

In `web/src/app/CalendarView.tsx`, at most 4 net lines:
- After `const scroller = useRef<HTMLDivElement>(null)` (line 165), add `const zoom = useGridZoom(scroller, !agenda)`. Move the line below `agenda`'s declaration if `agenda` is declared later.
- Line 176: `prefs.startHour * 60 * PX_PER_MIN` becomes `prefs.startHour * 60 * zoom.scale`. That effect's dependencies must stay as they are, so the initial scroll does not re-run on zoom. If the linter asks for `zoom.scale`, read it through a ref instead.
- Line 216: `pxPerMinute: PX_PER_MIN` becomes `pxPerMinute: zoom.scale`.
- Wrap the scroller `<div ref={scroller} …>` (line 336) and its children in `<GridScaleContext value={zoom.scale}>…</GridScaleContext>`. Add `style={{ touchAction: agenda ? undefined : 'pan-x pan-y' }}` to the scroller div, so a pinch over the grid is the grid's (Z5). If the div already has a `style`, merge into it.
- Drop `PX_PER_MIN` from the `./calendar/grid` import if no use remains.

- [ ] **Step 5: Run the tests and see them pass**

Run: `cd web && TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run src/app/calendarZoom.test.tsx src/app/calendarAdd.test.tsx src/app/calendarCompleted.test.tsx src/app/calendar`
Expected: PASS.

Then run `cd web && npx eslint --max-warnings 0 src/app/CalendarView.tsx src/app/calendar src/lib/gridScale.ts`.
Expected: no output. If `CalendarView` passes 250 lines, move the scroller JSX wrapper into `CalendarGrid` (line 389), which renders inside it, rather than adding lines.

- [ ] **Step 6: Commit**

```bash
git add web/src/app/calendar/useGridZoom.ts web/src/app/CalendarView.tsx web/src/app/calendarZoom.test.tsx web/src/app/calendarDrag.ts
git commit -m "feat(calendar): Ctrl/Cmd + wheel and pinch zoom the time grid, anchored on the pointer (fork: calendar-zoom)"
```

---

### Task 4: Menu items, accessibility map, CHANGES row, full checks, PR

**Files:**
- Create: `web/src/app/calendar/CalendarScaleItems.tsx`
- Modify:
  - `web/src/app/CalendarView.tsx`: the `overflow` fragment (around line 311), one line
  - `scripts/ux-audit/drag-alternatives.json`, if the audit flags the pinch
  - `fork/CHANGES.md`, one row placed **mid-table**
  - `web/src/locales/messages.json`, via the extractor
- Test: `web/src/app/calendarZoom.test.tsx` (extend)

**Interfaces:**
- Consumes: `useGridZoom` → `{ scale, zoomTo }` (Task 3), `stepScale`, `MIN_SCALE`, `MAX_SCALE`, `DEFAULT_SCALE` (Task 1).
- Produces: `CalendarScaleItems({ scale, zoomTo }: { scale: number; zoomTo: (s: number) => void })`, menu items with `data-scale-in`, `data-scale-out` and `data-scale-reset`.

- [ ] **Step 1: Write the failing test** (append to `calendarZoom.test.tsx`)

```tsx
it('the menu makes time slots larger, smaller and back to default; limits disable their item (Z7)', async () => {
  const r = await render(<CalendarView mode="week" date={DATE} />)
  await waitFor(() => !!document.querySelector('[data-hour-gutter]'), 'the grid')
  const item = async (sel: string) => {
    if (!document.querySelector(sel)) await click(r.container.querySelector('[aria-label="More actions"]')!)
    await waitFor(() => !!document.querySelector(sel), sel)
    return document.querySelector<HTMLElement>(sel)!
  }
  expect(document.querySelector('[data-scale-reset]')).toBeNull()
  await click(await item('[data-scale-in]'))
  await waitFor(() => hourTop() === '60px', 'x1.25')
  await click(await item('[data-scale-reset]'))
  await waitFor(() => hourTop() === '48px', 'default again')
  for (let i = 0; i < 4; i++) await click(await item('[data-scale-out]'))
  await waitFor(() => (document.querySelector('[data-scale-out]') ?? { getAttribute: () => null }).getAttribute('aria-disabled') === 'true' || hourTop() === `${0.4 * 60}px`, 'at the smallest')
  expect(hourTop()).toBe(`${0.4 * 60}px`)
  expect((await item('[data-scale-out]')).getAttribute('aria-disabled')).toBe('true')
  await r.unmount()
})
```

If `MenuItem`'s `disabled` renders a different attribute, check `web/src/ui/Menu.tsx` line 41 onwards and assert that attribute instead.

- [ ] **Step 2: Run the test and see it fail**

Run: `cd web && TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run src/app/calendarZoom.test.tsx -t "menu makes"`
Expected: FAIL. `[data-scale-in]` never appears.

- [ ] **Step 3: Implement**

```tsx
// The time grid's zoom without a gesture (fork: calendar-zoom Z7, WCAG 2.5.1): three items in the calendar's menu.
import { t } from '../../lib/i18n'
import { DEFAULT_SCALE, MAX_SCALE, MIN_SCALE, stepScale } from '../../lib/gridScale'
import { MenuItem } from '../../ui'

export function CalendarScaleItems({ scale, zoomTo }: { scale: number; zoomTo: (s: number) => void }) {
  return (
    <>
      <MenuItem label={t('Larger time slots')} icon="plus" disabled={scale >= MAX_SCALE} keepOpen data-scale-in onSelect={() => zoomTo(stepScale(scale, 'in'))} />
      <MenuItem label={t('Smaller time slots')} icon="minus" disabled={scale <= MIN_SCALE} keepOpen data-scale-out onSelect={() => zoomTo(stepScale(scale, 'out'))} />
      {scale !== DEFAULT_SCALE && <MenuItem label={t('Default size')} icon="rotate-ccw" data-scale-reset onSelect={() => zoomTo(DEFAULT_SCALE)} />}
    </>
  )
}
```

`keepOpen` lets the owner press "Larger" several times. If `MenuItem` does not pass `data-*` through `...hooks`, use whatever attribute pattern `CalendarCompletedToggle` uses. In `CalendarView`'s `overflow`, after `<CalendarCompletedToggle shown={showCompleted} />`, add `{!agenda && <CalendarScaleItems scale={zoom.scale} zoomTo={zoom.zoomTo} />}`. Then run `node scripts/i18n/extract.mjs --write` from the repo root. Add nothing to other catalogs.

- [ ] **Step 4: Run the tests and see them pass**

Run: `cd web && TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run src/app/calendarZoom.test.tsx src/lib/a11y/dragAlternatives.test.ts src/lib/i18n`
Expected: PASS. If `dragAlternatives.test.ts` flags the new pointer listeners in `useGridZoom.ts`, add an entry for that file to `scripts/ux-audit/drag-alternatives.json`, following the file's format: `contains: "Larger time slots"`, plus a reason naming the pinch and the menu items. Then rerun until it passes.

- [ ] **Step 5: CHANGES row** (mid-table, not at the end)

```
| Calendar zoom | In Day and Week, Ctrl/⌘ + wheel or a two-finger pinch over the time grid changes the hour height (24–144 px, default 48), keeping the time under the pointer in place; the calendar's menu has Larger time slots, Smaller time slots and Default size. Not remembered: leaving the page resets it | Fixed 48 px hours could not show more of the day or give room to short slots | Fork only; offered on OpenTodoApp/OpenTodo#2678 |
```

- [ ] **Step 6: Full pre-PR checks** (fork/AGENTS.md, "Before a pull request")

```bash
git fetch origin && git merge origin/main
make ci-checks && make docs-check
cd web && npm run typecheck && npm run lint && TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 npx vitest run
cd .. && npx --prefix web vite build --config web/vite.config.ts >/dev/null && make bundle-budget
```

Read each exit status. Every check must pass. A failure counts only if the same command fails the same way on an unchanged `origin/main`, and you then name it in the PR body. There are no Go changes, so the Go suite is not needed; say so in the PR body. If `make bundle-budget` needs a different build command, use the one `Makefile` names for `bundle-budget`.

- [ ] **Step 7: Commit, push, PR, auto-merge**

```bash
git add -A web/src fork/CHANGES.md scripts/ux-audit/drag-alternatives.json
git commit -m "feat(calendar): Larger and Smaller time slots in the calendar menu; CHANGES row (fork: calendar-zoom)"
git push -u origin fork/calendar-zoom
gh pr create --repo raph90/OpenTodo --base main --title "Calendar: zoom the time grid with Ctrl/Cmd + wheel, pinch or the menu"   # body: what, the checks run with results, ends with the Claude Code attribution lines
gh pr merge --auto --merge
```
