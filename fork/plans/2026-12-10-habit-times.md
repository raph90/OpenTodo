# Habit Times Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give a habit times separate from its reminders: each time an instance checked in, done tiny, skipped, moved within its day or slotted on its own, the day kept only when every instance is done, and reminders relative to the times.

**Architecture:** A synced task field `habit_times` lists a habit's times; a new synced entity `habit_instance` (beside `habit_tally`, never a task) records one instance of one day. Pure planners in `web/src/lib/habitInstances.ts` turn check-ins into instance writes plus, when the day completes, the existing day-record writes, in one batch. Today, the calendar, slots and the Habits page read instances through one hook; the push service stays quiet for an instance that is done, skipped or moved.

**Tech Stack:** Go (internal/sync, internal/push), TypeScript + React 19 + Dexie (web), Vitest + happy-dom, Go testing.

**Spec:** `openspec/changes/habit-times/` (proposal.md, design.md D1–D9, specs/habits/spec.md). Read design.md before any task.

## Global Constraints

- Work in the worktree `/private/tmp/claude-501/-Users-raph-Documents-Sites-PROJECTS/c0bcde41-0967-4869-a2a5-292dd1b0d561/scratchpad/ot-habit-times`, branch `fork/habit-times`. Run `npm ci` in `web/` once.
- Web tests: `cd web && TZ=UTC npx vitest run <files>`. Go tests: `go test ./internal/sync/... ./internal/push/...`.
- A habit with zero or one time behaves exactly as before; every new rule applies from two times (D1).
- Times: distinct "HH:MM", sorted, at most 6 (`MAX_HABIT_TIMES = 1 + MAX_REMIND_ALSO`).
- `habit_instance` id: `nameId('habit-instance', `${seriesId}:${date}:${time}`)` (Go: `ids.NameID("habit-instance", series+":"+date+":"+time)`), `time` the **set** time.
- An amount habit (`habitGoal(task) > 0`) writes no instance records (D3).
- `internal/sync/ops.go` must not grow past its current length (1100 lines): the habit record schemas move out (D2).
- Op schema is additive; after any Schema change run `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema` (regenerates `web/src/generated/opSchema.ts` and fixtures).
- Every new user-visible string goes into every catalog: `node scripts/i18n-check.mjs` must say "every shipped catalog complete".
- Settings/form copy rules: settings descriptions come from `lib/settingsCopy.ts` (`settingsCopy.test.ts`); no unused exports (knip, `npm run lint`).
- Lint `eslint --max-warnings 0`; function line limits (useListModel and FullRow 250 lines); web-layering: `src/app` screens don't import `lib/db` directly where the rule forbids it; only `Shell.tsx` imports `src/phone`.
- Bundle budget 712 KB gzip (`web/bundle-budget.json`); lazy-load new UI that is not on first paint.
- Known local-only failures (macOS): the PullToSync filename case clash, a missing `generated/help.json`, date-format tests. Compare any failure against `origin/main` before treating it as yours.
- Commit messages end with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01YZYgp8BEvmeyryBNasWx9p
  ```

## Review Focus

1. Two devices checking in the same instance offline: both write the same instance id; the merge must leave one done instance and at most one day record, never a double-counted day.
2. Editing a habit's times mid-day (14:00 → 14:30 after 14:00 was done): today must not demand a fourth instance; the done 14:00 record counts and 14:30 is not pending today (D3 "a record whose time is no longer a set time").
3. Undo of the instance check-in that completed the day removes both the instance record and the day record, and the habit's due goes back.
4. A habit's reminder ids are reused by upstream's form semantics: an old device saving the form (remindAt/remindAlso) must not delete `habit_times`; a new device reading a habit with `habit_times` and stale reminder rows still shows `habit_times`.
5. A slot's `task_ids` holding an instance id: every place that maps slot ids to tasks (slotsOnDate, calendar slot blocks, slot popover, MCP list_slots) must skip it without crashing; the slot's count includes it only where D4 says so.

Each line has a test in the owning task (marked **RF1**–**RF5**).

---

## File Structure

Server:
- Create `internal/sync/habitschema.go` — `habit_tally` and `habit_instance` field maps, merged into `Schema` (D2).
- Rename/extend `internal/sync/habittally.go` → `internal/sync/habitrecords.go` — one resolver for both record kinds, keyed per entity.
- Modify `internal/sync/ops.go` (remove the `habit_tally` block, add `habit_times` on one existing line), `scope.go`, `reach.go`, `members.go`, `trash.go`, `internal/httpapi/export.go`, fixtures.
- Create `internal/sync/habitinstance_test.go`.
- Modify `internal/push/service.go` — `instanceQuiet` in `eligible`; create `internal/push/instance_test.go`.

Web:
- Create `web/src/lib/habitTimes.ts` — read a habit's times; plan the time reminders.
- Create `web/src/lib/habitInstances.ts` — pure: ids, a day's instances, share, next pending, planners.
- Create `web/src/lib/habitInstanceActions.ts` — apply planners with one Undo (lazy-loaded by callers).
- Modify `lib/types.ts`, `lib/db.ts`, `lib/ops.ts`, `lib/outboxBatches.ts`, `lib/readableExport.ts`, `lib/localData.ts` — the entity.
- Modify `lib/habitActions.ts` — `checkIn` / `setPastDay` accept extra changes; whole-day writes set instances.
- Modify `app/today/useTodayTimeline.ts`, `lib/dayTimeline.ts`, `app/habits/TodayStrip.tsx` — rows and card.
- Modify `lib/occurrences.ts`, `app/calendar/projections.tsx`, `app/calendar/DayColumn.tsx`, `app/calendar/habitBlockMenu.tsx` — blocks.
- Modify `lib/slots.ts`, `lib/slotRows.ts`, `app/today/SlotEntryRow.tsx` — instances in slots.
- Modify `lib/habits.ts` (`DayCell.share`), `app/habits/HabitBoard.tsx`, `app/habits/Thread.tsx` — partly done days.
- Modify `app/habits/HabitForm.tsx`, create `app/habits/HabitTimesField.tsx` — Times and Remind.

---

### Task 1: Server — `habit_times` and the `habit_instance` entity

**Files:**
- Create: `internal/sync/habitschema.go`, `internal/sync/habitinstance_test.go`
- Rename: `internal/sync/habittally.go` → `internal/sync/habitrecords.go` (git mv), extend
- Modify: `internal/sync/ops.go:194-206` (task habit fields), `ops.go:524-534` (remove `habit_tally`), `internal/sync/scope.go:197-198,227,232,374,535`, `internal/sync/reach.go:147`, `internal/sync/members.go:598-608`, `internal/sync/trash.go:744-752`, `internal/httpapi/export.go:147`
- Regenerate: `web/src/generated/opSchema.ts`, `internal/sync/testdata/schema_fixture.json`, `internal/httpapi/testdata/v1_surface.json`, `docs/openapi.json` (follow each generator's `UPDATE_*` env var named in its test failure message)

**Interfaces:**
- Produces: entity `habit_instance` with fields `series_id` (kID), `date` (kDate), `time` (kString), `moved_to` (kNullableString), `state` (kString, default `"open"`), `completed_at` (kNullableNumber), `created_at` (kNumber), `deleted_at` (kNullableNumber); task field `habit_times` (kStringList or the kind `tags`-like lists use — check `kinds.go` for a string-list kind; use it, default `[]`).

- [ ] **Step 1: Write the failing Go test** `internal/sync/habitinstance_test.go`:

```go
package sync

import "testing"

// instanceOps builds the ops of one instance record of a habit day (habit-times D2).
func (f *sharingFixture) instanceOps(id, series, date, at, state string) []Op {
	return []Op{
		f.op("habit_instance", id, "series_id", `"`+series+`"`),
		f.op("habit_instance", id, "date", `"`+date+`"`),
		f.op("habit_instance", id, "time", `"`+at+`"`),
		f.op("habit_instance", id, "state", `"`+state+`"`),
		f.op("habit_instance", id, "created_at", `1`),
	}
}

// An instance lives in its habit's scope like a tally; its series, date and time never
// change; a viewer may not write one; it goes with a purged habit; it is never a task.
func TestHabitInstances(t *testing.T) {
	t.Parallel()
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	f.add("alice", "carol", RoleViewer)
	if res := f.apply("bob", "B", f.instanceOps("i1", "t1", "2026-11-14", "09:00", "done")...); len(res.Rejected) != 0 {
		t.Fatalf("B rejected: %v", res.Rejected)
	}
	// Two devices write the same instance id: both land, one row.
	if res := f.apply("alice", "A", f.instanceOps("i1", "t1", "2026-11-14", "09:00", "done")...); len(res.Rejected) != 0 {
		t.Fatalf("A rejected: %v", res.Rejected)
	}
	list, err := f.s.List(f.ctx, "carol", "habit_instance", false)
	if err != nil || len(list) != 1 {
		t.Fatalf("carol reads %v, %v", list, err)
	}
	if res := f.apply("carol", "C", f.instanceOps("i2", "t1", "2026-11-14", "13:00", "done")...); res.Applied != 0 || len(res.Rejected) == 0 || res.Rejected[0].Reason != ReasonForbidden {
		t.Fatalf("viewer instance = %+v", res)
	}
	if res := f.apply("bob", "B", f.op("habit_instance", "i1", "time", `"10:00"`), f.op("habit_instance", "i1", "date", `"2026-11-15"`)); len(res.Rejected) != 2 {
		t.Fatalf("re-keyed instance = %+v", res)
	}
	if res := f.apply("bob", "B", f.op("habit_instance", "i1", "moved_to", `"16:30"`), f.op("habit_instance", "i1", "state", `"open"`)); len(res.Rejected) != 0 {
		t.Fatalf("move = %+v", res)
	}
	if tasks, _ := f.s.List(f.ctx, "alice", "task", false); len(tasks) != 1 {
		t.Fatalf("an instance became a task: %v", tasks)
	}
	f.apply("alice", "A", f.op("task", "t1", "deleted_at", `9000`))
	if _, err := f.s.Purge(f.ctx, "alice", "task", []string{"t1"}); err != nil {
		t.Fatal(err)
	}
	if left, _ := f.s.List(f.ctx, "alice", "habit_instance", true); len(left) != 0 {
		t.Fatalf("instances left: %v", left)
	}
}

// habit_times is a plain task field, merged as a whole list.
func TestHabitTimesField(t *testing.T) {
	t.Parallel()
	f := newSharing(t)
	if res := f.apply("alice", "A", f.op("task", "t1", "habit_times", `["09:00","13:00","18:00"]`)); len(res.Rejected) != 0 {
		t.Fatalf("habit_times rejected: %v", res.Rejected)
	}
	got, _ := f.s.Get(f.ctx, "alice", "task", "t1")
	if string(got["habit_times"]) != `["09:00","13:00","18:00"]` {
		t.Fatalf("habit_times = %s", got["habit_times"])
	}
}
```

(`newSharing`'s fixture already has task `t1` in project `p` shared with members; check `sharingFixture` in `sharing_test.go` and adjust the expected task count in the "never a task" check to what the fixture holds.)

- [ ] **Step 2: Run it to see it fail**

Run: `go test ./internal/sync -run 'TestHabitInstances|TestHabitTimesField' -count=1`
Expected: FAIL — unknown entity `habit_instance` / unknown field `habit_times`.

- [ ] **Step 3: Move the habit record schemas and add the entity**

`internal/sync/habitschema.go`:

```go
package sync

// The habit record entities (OpenSpec changes habit-targets D2, habit-times D2), kept out of
// ops.go so it stays within its length. Both live in their habit's scope (habitrecords.go).
func init() {
	// habit_tally: one device's count toward a day of an amount habit (habit-targets D2),
	// id NameID(series_id:date:device); series_id, date and device never change.
	Schema["habit_tally"] = map[string]Field{
		"series_id":  {Kind: kID, Default: `""`},
		"date":       {Kind: kDate, Default: `null`},
		"device":     {Kind: kString, Default: `""`},
		"count":      {Kind: kNumber, Default: `0`},
		"created_at": {Kind: kNumber, Default: `0`},
		"deleted_at": {Kind: kNullableNumber, Default: `null`},
	}
	// habit_instance: one time of one day of a habit with two or more times (habit-times D2),
	// id NameID(series_id:date:time), time the set time; series_id, date and time never change.
	// state is open (moved, not done), done, tiny or skipped; moved_to the time it was moved to that day.
	Schema["habit_instance"] = map[string]Field{
		"series_id":    {Kind: kID, Default: `""`},
		"date":         {Kind: kDate, Default: `null`},
		"time":         {Kind: kString, Default: `""`},
		"moved_to":     {Kind: kNullableString, Default: `null`},
		"state":        {Kind: kString, Default: `"open"`},
		"completed_at": {Kind: kNullableNumber, Default: `null`},
		"created_at":   {Kind: kNumber, Default: `0`},
		"deleted_at":   {Kind: kNullableNumber, Default: `null`},
	}
}
```

Delete the `habit_tally` block (comment + map, `ops.go:524-534`) from `ops.go`. Add `habit_times` on an existing task-field line near `habit_amount` (ops.go:199), e.g. append `"habit_times": {Kind: <string-list kind>, Default: `[]`},` to the line holding `"habit_step"` so the file does not grow; add one comment word to the block above: `// … habit_times (habit-times D1): the habit's times, sorted "HH:MM".` within the existing comment lines. If a Go init order issue appears (another `init` reads `Schema` before this runs), replace `init()` with a package-level `var _ = registerHabitSchemas()` placed in `habitschema.go` and call order documented; run `go vet ./internal/sync`.

- [ ] **Step 4: Generalise the resolver**

`git mv internal/sync/habittally.go internal/sync/habitrecords.go`, then make the key fields per entity:

```go
// recordKeyFields: the fields that never change on each habit record kind, in key order.
var recordKeyFields = map[string]map[string]int{
	"habit_tally":    {"series_id": 0, "date": 1, "device": 2},
	"habit_instance": {"series_id": 0, "date": 1, "time": 2},
}

func isHabitRecord(entity string) bool { _, ok := recordKeyFields[entity]; return ok }
```

- `noteTally(op)`: `fields, ok := recordKeyFields[op.Entity]; i, ok2 := fields[op.Field]` — return unless both; key the batch map by `op.Entity+"\x00"+op.EntityID`.
- `keyChanged(op, key)`: look the index up in `recordKeyFields[op.Entity]`.
- `tally(id)` → `record(entity, id)`: `pairHome(entity, id, "series_id", <third key field name>)`; the SQL `entity = ?` with the entity bound; map the scanned field through `recordKeyFields[entity]`; cache key `entity+"\x00"+id`.
- `resolveTally(op)` → `resolveRecord(op)` using the above; same rules.
- `scope.go:232`: `r.noteTally(op)` unchanged name or renamed to `noteRecord`; `scope.go:374` and `:535`: `case "habit_tally", "habit_instance":` calling `resolveRecord` / reading the cache with the composite key.
- `reach.go:147`: `case "habit_tally", "habit_instance": return p.Task(e.String("series_id"))`.
- `members.go:598-608` and `trash.go:744-752`: loop over `[]string{"habit_tally", "habit_instance"}` instead of the one entity.
- `httpapi/export.go:147`: add `{key: "habit_instances", entity: "habit_instance", prep: identity},` after the tallies line, and `"habit_instances": []opsync.Entity(nil),` beside `"habit_tallies"` at line 50.

- [ ] **Step 5: Regenerate schemas and fixtures**

Run: `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema -count=1` then `go test ./internal/... 2>&1 | grep -E "UPDATE_|FAIL" | head` and re-run each failing golden test with the `UPDATE_*` variable its message names (schema_fixture.json, v1_surface.json, openapi.json, upgrade export fixtures if they list entities).
Expected: the generated files gain `habit_instance` and `habit_times`; `git diff --stat` shows only generated/fixture files besides the edits above.

- [ ] **Step 6: Run the Go tests**

Run: `go test ./internal/sync/... ./internal/httpapi/... ./internal/habits/... -count=1`
Expected: PASS (including `TestHabitTallies`, unchanged). `wc -l internal/sync/ops.go` ≤ 1100.

- [ ] **Step 7: Commit**

```bash
git add -A internal docs web/src/generated
git commit -m "feat(sync): habit_times field and habit_instance entity (habit-times D1, D2)"
```

---

### Task 2: Web — the entity on the device and reading a habit's times

**Files:**
- Modify: `web/src/lib/types.ts` (Entity union, ENTITIES, `HabitInstance`, `Task.habit_times` comes from the generated `TaskFields`), `web/src/lib/db.ts:193,264-266,344`, `web/src/lib/ops.ts:104,111`, `web/src/lib/outboxBatches.ts:26`, `web/src/lib/readableExport.ts:24`, `web/src/lib/localData.ts:326-334`
- Create: `web/src/lib/habitTimes.ts`, `web/src/lib/habitTimes.test.ts`

**Interfaces:**
- Consumes: Task 1's generated `HabitInstanceFields`, `TaskFields.habit_times`.
- Produces:
  - `interface HabitInstance extends HabitInstanceFields { id: string; series_id: string; date: string; time: string; moved_to: string | null; state: 'open' | 'done' | 'tiny' | 'skipped'; completed_at: number | null; created_at: number; deleted_at: number | null; _clock: Clock }`
  - `db.habitInstances: Table<HabitInstance, string>` (index `'id, series_id, date'`)
  - `useHabitInstances(): HabitInstance[]` (localData)
  - `MAX_HABIT_TIMES = 6`
  - `habitTimesOf(task: Pick<Task,'id'|'due'|'habit_times'>, reminders: readonly Reminder[]): string[]` — `habit_times` when non-empty, else `[remindTimeOf, ...remindAlsoOf]` filtered (D8), sorted, distinct.
  - `normaliseTimes(times: readonly string[]): string[]` — valid `HH:MM` only, distinct, sorted, first 6.
  - `hasInstances(task, times): boolean` — `times.length >= 2 && habitGoal(task) === 0`.

- [ ] **Step 1: Write the failing test** `web/src/lib/habitTimes.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { habitExtraReminderId, habitReminderId } from './habitReminders'
import { habitTimesOf, hasInstances, normaliseTimes } from './habitTimes'
import type { Reminder, Task } from './types'

const rem = (id: string, task: string, offset: number): Reminder =>
  ({ id, task_id: task, kind: 'relative', offset_minutes: offset, fire_at: null, deleted_at: null } as unknown as Reminder)

describe('a habit\'s times (habit-times D1, D8)', () => {
  it('reads habit_times when set, sorted and distinct', () => {
    const t = { id: 'h', due: { date: '2026-11-14', time: '09:00' }, habit_times: ['18:00', '09:00', '13:00', '13:00'] } as unknown as Task
    expect(habitTimesOf(t, [])).toEqual(['09:00', '13:00', '18:00'])
  })
  it('falls back to the reminders of a habit saved before this change', () => {
    const t = { id: 'h', due: { date: '2026-11-14', time: '10:50' }, habit_times: [] } as unknown as Task
    const r = [rem(habitReminderId('h'), 'h', 0), rem(habitExtraReminderId('h', 1), 'h', 190), rem(habitExtraReminderId('h', 2), 'h', 430)]
    expect(habitTimesOf(t, r)).toEqual(['10:50', '14:00', '18:00'])
  })
  it('keeps valid times only, at most six', () => {
    expect(normaliseTimes(['7:00', '25:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00'])).toEqual(['08:00', '09:00', '10:00', '11:00', '12:00', '13:00'])
  })
  it('an amount habit and a one-time habit have no instances', () => {
    expect(hasInstances({ habit_amount: 3 } as unknown as Task, ['09:00', '13:00'])).toBe(false)
    expect(hasInstances({ habit_amount: 0 } as unknown as Task, ['09:00'])).toBe(false)
    expect(hasInstances({ habit_amount: 0 } as unknown as Task, ['09:00', '13:00'])).toBe(true)
  })
})
```

- [ ] **Step 2: Run it** — `cd web && TZ=UTC npx vitest run src/lib/habitTimes.test.ts` — Expected: FAIL, module not found.

- [ ] **Step 3: Implement** `web/src/lib/habitTimes.ts`:

```ts
// A habit's times (OpenSpec change habit-times D1, D8): habit_times when set, else the times its
// reminders give (Remind at + Also at, as before this change). Pure and small: read by Today,
// the calendar and the Habits page.
import { habitGoal } from './habits'
import { MAX_REMIND_ALSO, remindAlsoOf, remindTimeOf } from './habitReminders'
import type { Reminder, Task } from './types'

export const MAX_HABIT_TIMES = 1 + MAX_REMIND_ALSO
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

/** Valid "HH:MM" times only, distinct, sorted, at most MAX_HABIT_TIMES. */
export function normaliseTimes(times: readonly string[]): string[] {
  return [...new Set(times.filter((x) => HHMM.test(x)))].sort().slice(0, MAX_HABIT_TIMES)
}

/** The habit's times: its own field when set, else its reminder times (D8). */
export function habitTimesOf(task: Pick<Task, 'id' | 'due'> & { habit_times?: readonly string[] | null }, reminders: readonly Reminder[]): string[] {
  if (task.habit_times?.length) return normaliseTimes(task.habit_times)
  const own = reminders.filter((r) => r.task_id === task.id)
  return normaliseTimes([remindTimeOf(task, own), ...remindAlsoOf(task, own)].filter(Boolean))
}

/** Whether the habit's days are made of instances (D1, D3): two or more times and no daily amount. */
export function hasInstances(task: Pick<Task, 'habit_amount'>, times: readonly string[]): boolean {
  return times.length >= 2 && habitGoal(task as Task) === 0
}
```

Then the entity wiring, mirroring `habit_tally` exactly at each place listed under **Files** (`db.ts`: add `habitInstances!: Table<HabitInstance, string>` beside `habitTallies`, `this.version(35).stores({ habitInstances: 'id, series_id, date' }) // v35 (habit-times): the synced \`habit_instance\` entity.` after v34, and `habit_instance: d.habitInstances` in the entity map; `ops.ts`: `export const HABIT_INSTANCE_DEFAULTS = OP_DEFAULTS.habit_instance` and the defaults map entry; `outboxBatches.ts`: `habit_instance: { series_id: 'task' }`; `readableExport.ts`: `habit_instances: 'habit_instance'`; `types.ts`: add `'habit_instance'` to `Entity` and `ENTITIES`, and the `HabitInstance` interface after `HabitTally`; `localData.ts`: `useHabitInstances()` like `useHabitTallies()` with `const NO_INSTANCES: HabitInstance[] = []`.

- [ ] **Step 4: Run** `TZ=UTC npx vitest run src/lib/habitTimes.test.ts src/lib/db.test.ts src/lib/ops.test.ts src/lib/outboxBatches.test.ts` and `npx tsc -p tsconfig.json --noEmit | grep -v "PullToSync\|help.json"` — Expected: PASS, no type errors (the `satisfies Record<Entity, Table>` check forces every map entry).

- [ ] **Step 5: Commit** — `git commit -am "feat(web): habit_instance on the device; read a habit's times (habit-times D1, D8)"` (add new files first).

---

### Task 3: Pure instance model and planners

**Files:**
- Create: `web/src/lib/habitInstances.ts`, `web/src/lib/habitInstances.test.ts`

**Interfaces:**
- Consumes: `HabitInstance`, `habitTimesOf`, `hasInstances`, `nameId` (`lib/ids.ts`), `Change` (`lib/ops.ts`).
- Produces:
  - `instanceId(seriesId: string, date: string, time: string): string`
  - `type InstanceState = 'pending' | 'done' | 'tiny' | 'skipped'`
  - `interface DayInstance { id: string; time: string; at: string; state: InstanceState; record: HabitInstance | null }` — `time` the set time, `at` the time it stands at (`moved_to ?? time`)
  - `dayInstances(seriesId: string, date: string, times: readonly string[], records: readonly HabitInstance[]): DayInstance[]` — sorted by `at`
  - `dayShare(list: readonly DayInstance[]): { done: number; total: number; tiny: boolean; skipped: boolean }`
  - `nextPending(list: readonly DayInstance[]): DayInstance | null`
  - `planInstance(i: DayInstance, seriesId: string, date: string, patch: Partial<Pick<HabitInstance,'state'|'moved_to'|'completed_at'>>, now: number): Change`
  - `completesDay(list: readonly DayInstance[], changing: DayInstance, to: InstanceState): boolean`

- [ ] **Step 1: Write the failing tests** `web/src/lib/habitInstances.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { completesDay, dayInstances, dayShare, instanceId, nextPending, planInstance } from './habitInstances'
import type { HabitInstance } from './types'

const D = '2026-11-14'
const rec = (time: string, state: HabitInstance['state'], moved_to: string | null = null): HabitInstance =>
  ({ id: instanceId('h', D, time), series_id: 'h', date: D, time, moved_to, state, completed_at: state === 'open' ? null : 1, created_at: 1, deleted_at: null } as HabitInstance)

describe('a habit day\'s instances (habit-times D3)', () => {
  const times = ['09:00', '13:00', '18:00']

  it('is pending without records, sorted by the time each stands at', () => {
    const list = dayInstances('h', D, times, [rec('09:00', 'open', '19:00')])
    expect(list.map((i) => [i.time, i.at, i.state])).toEqual([['13:00', '13:00', 'pending'], ['18:00', '18:00', 'pending'], ['09:00', '19:00', 'pending']])
    expect(nextPending(list)!.time).toBe('13:00')
  })

  it('counts done and tiny, and knows a skip', () => {
    const list = dayInstances('h', D, times, [rec('09:00', 'done'), rec('13:00', 'tiny'), rec('18:00', 'skipped')])
    expect(dayShare(list)).toEqual({ done: 2, total: 3, tiny: true, skipped: true })
    expect(nextPending(list)).toBeNull()
  })

  it('completes the day only on the last pending instance with nothing skipped', () => {
    const two = dayInstances('h', D, times, [rec('09:00', 'done'), rec('13:00', 'done')])
    expect(completesDay(two, two.find((i) => i.time === '18:00')!, 'done')).toBe(true)
    const skipped = dayInstances('h', D, times, [rec('09:00', 'done'), rec('13:00', 'skipped')])
    expect(completesDay(skipped, skipped.find((i) => i.time === '18:00')!, 'done')).toBe(false)
    expect(completesDay(two, two.find((i) => i.time === '18:00')!, 'skipped')).toBe(false)
  })

  // RF2: times edited mid-day: a done record of a time no longer set still counts; the new time is not pending today.
  it('a done record of a removed time stands in for the day\'s new time', () => {
    const list = dayInstances('h', D, ['09:00', '14:30', '18:00'], [rec('09:00', 'done'), rec('14:00', 'done')])
    expect(dayShare(list)).toEqual({ done: 2, total: 3, tiny: false, skipped: false })
    expect(list.filter((i) => i.state === 'pending').map((i) => i.time)).toEqual(['18:00'])
  })

  it('plans a record write with the fixed id and its keys on create', () => {
    const [i] = dayInstances('h', D, times, [])
    expect(planInstance(i, 'h', D, { state: 'done', completed_at: 5 }, 5)).toEqual({
      entity: 'habit_instance', entityId: instanceId('h', D, '09:00'),
      patch: { series_id: 'h', date: D, time: '09:00', moved_to: null, state: 'done', completed_at: 5, created_at: 5, deleted_at: null },
    })
    const [r] = dayInstances('h', D, times, [rec('09:00', 'open', '10:00')])
    expect(planInstance(r, 'h', D, { state: 'done', completed_at: 6 }, 6).patch).toEqual({ state: 'done', completed_at: 6 })
  })
})
```

- [ ] **Step 2: Run** `TZ=UTC npx vitest run src/lib/habitInstances.test.ts` — Expected: FAIL, module not found.

- [ ] **Step 3: Implement** `web/src/lib/habitInstances.ts`:

```ts
// A habit day's instances (OpenSpec change habit-times D3): one per set time, each with its
// record (habit_instance) or none. Pure: Today, the calendar, slots and the Habits page read it;
// habitInstanceActions writes through planInstance.
import { nameId } from './ids'
import type { Change } from './ops'
import type { HabitInstance } from './types'

export type InstanceState = 'pending' | 'done' | 'tiny' | 'skipped'

export interface DayInstance {
  id: string
  /** The set time it stands for (its record's key). */
  time: string
  /** Where it stands that day: moved_to, else its set time. */
  at: string
  state: InstanceState
  record: HabitInstance | null
}

export const instanceId = (seriesId: string, date: string, time: string): string => nameId('habit-instance', `${seriesId}:${date}:${time}`)

const stateOf = (r: HabitInstance | null): InstanceState =>
  !r || r.deleted_at || r.state === 'open' ? 'pending' : r.state

/**
 * The day's instances, sorted by the time each stands at. A done or moved record of a time
 * that is no longer set takes the place of the latest new set time without a record (D3):
 * editing times mid-day never asks for more instances than there are times.
 */
export function dayInstances(seriesId: string, date: string, times: readonly string[], records: readonly HabitInstance[]): DayInstance[] {
  const mine = records.filter((r) => r.series_id === seriesId && r.date === date && !r.deleted_at)
  const byTime = new Map(mine.map((r) => [r.time, r]))
  const orphans = mine.filter((r) => !times.includes(r.time))
  const free = times.filter((t) => !byTime.has(t))
  // The latest free set times give way to orphan records, one each.
  const replaced = new Set(free.slice(Math.max(0, free.length - orphans.length)))
  const out: DayInstance[] = []
  for (const time of times) {
    if (replaced.has(time)) continue
    const record = byTime.get(time) ?? null
    out.push({ id: instanceId(seriesId, date, time), time, at: record?.moved_to ?? time, state: stateOf(record), record })
  }
  for (const r of orphans.slice(0, free.length)) out.push({ id: r.id, time: r.time, at: r.moved_to ?? r.time, state: stateOf(r), record: r })
  return out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
}

export function dayShare(list: readonly DayInstance[]): { done: number; total: number; tiny: boolean; skipped: boolean } {
  return {
    done: list.filter((i) => i.state === 'done' || i.state === 'tiny').length,
    total: list.length,
    tiny: list.some((i) => i.state === 'tiny'),
    skipped: list.some((i) => i.state === 'skipped'),
  }
}

export const nextPending = (list: readonly DayInstance[]): DayInstance | null => list.find((i) => i.state === 'pending') ?? null

/** Whether setting `changing` to `to` keeps the day: every other instance done, none skipped (D3). */
export function completesDay(list: readonly DayInstance[], changing: DayInstance, to: InstanceState): boolean {
  if (to !== 'done' && to !== 'tiny') return false
  return list.every((i) => i.id === changing.id || i.state === 'done' || i.state === 'tiny')
}

/** The write of one instance's record: the whole row on create, else the patch. */
export function planInstance(i: DayInstance, seriesId: string, date: string, patch: Partial<Pick<HabitInstance, 'state' | 'moved_to' | 'completed_at'>>, now: number): Change {
  if (i.record && !i.record.deleted_at) return { entity: 'habit_instance', entityId: i.id, patch }
  return { entity: 'habit_instance', entityId: i.id, patch: { series_id: seriesId, date, time: i.time, moved_to: null, state: 'open', completed_at: null, created_at: now, deleted_at: null, ...patch } }
}
```

- [ ] **Step 4: Run** the test — Expected: PASS 5/5.

- [ ] **Step 5: Commit** — `git add web/src/lib/habitInstances.ts web/src/lib/habitInstances.test.ts && git commit -m "feat(habits): a day's instances, share and planners (habit-times D3)"`

---

### Task 4: Instance actions with one Undo, and whole-day choices

**Files:**
- Create: `web/src/lib/habitInstanceActions.ts`, `web/src/app/habits/habitInstances.test.tsx`
- Modify: `web/src/lib/habitActions.ts` — `checkIn(seriesId, tiny, opts)` gains `opts.extra?: Change[]` appended to the batch in every branch (amount branch excluded); `setPastDay` writes instances for Done/Tiny and deletes them for Clear when the habit has instances.

**Interfaces:**
- Consumes: Task 3 API; `checkIn`, `setPastDay`, `apply` (habitActions.ts:220), `lineageRows`, `showUndoToast`.
- Produces:
  - `checkInInstance(seriesId: string, time: string | null, tiny?: boolean, opts?: { today?: string; now?: number }): Promise<{ label: string } | null>` — `time` null = next pending
  - `skipInstance(seriesId: string, time: string | null, opts?): Promise<…>`
  - `moveInstance(seriesId: string, time: string, to: string, opts?): Promise<…>` — same day; `to === time` clears `moved_to`
  - `useDayInstances(task: Task, date: string): DayInstance[]` (hook in `lib/habitInstanceHooks.ts` reading `useHabitInstances()` + reminders)

- [ ] **Step 1: Write the failing component-level test** `web/src/app/habits/habitInstances.test.tsx` (happy-dom, fake-indexeddb, same `beforeEach` as `app/todaySlotRows.test.tsx:20-36`):

```tsx
// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { occurrenceId } from '../../lib/ids'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { checkInInstance, moveInstance, skipInstance } from '../../lib/habitInstanceActions'
import { instanceId } from '../../lib/habitInstances'
import { undoLast } from '../../lib/undo'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 7, 0))
  await db.delete(); await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const T = '2026-11-11'
async function threeTimes(): Promise<string> {
  const id = await createTask({ title: 'Stretch', due: { date: T, time: '09:00' }, recurrence: 'every day' })
  await updateTask(id, { habit: true, habit_times: ['09:00', '13:00', '18:00'] })
  return id
}

it('each check-in writes its instance; the last writes the day record; Undo takes both back (RF3)', async () => {
  const h = await threeTimes()
  await checkInInstance(h, null, false, { today: T })
  expect((await db.habitInstances.get(instanceId(h, T, '09:00')))!.state).toBe('done')
  expect(await db.tasks.get(occurrenceId(h, T))).toBeUndefined()
  await checkInInstance(h, '13:00', true, { today: T })
  await checkInInstance(h, null, false, { today: T })
  const day = await db.tasks.get(occurrenceId(h, T))
  expect(day?.completed_at).toBeTruthy()
  expect(day?.tiny).toBe(true)
  await undoLast()
  expect((await db.habitInstances.get(instanceId(h, T, '18:00')))?.deleted_at ?? (await db.habitInstances.get(instanceId(h, T, '18:00')))?.state === 'open').toBeTruthy()
  expect((await db.tasks.get(occurrenceId(h, T)))?.completed_at ?? null).toBeNull()
  expect((await db.tasks.get(h))!.due!.date).toBe(T)
})

it('a skipped instance means no day record however the rest go', async () => {
  const h = await threeTimes()
  await skipInstance(h, '13:00', { today: T })
  await checkInInstance(h, '09:00', false, { today: T })
  await checkInInstance(h, '18:00', false, { today: T })
  expect(await db.tasks.get(occurrenceId(h, T))).toBeUndefined()
})

it('a move keeps the set time as the key and the day as the day', async () => {
  const h = await threeTimes()
  await moveInstance(h, '13:00', '16:30', { today: T })
  const r = await db.habitInstances.get(instanceId(h, T, '13:00'))
  expect([r!.state, r!.moved_to, r!.date]).toEqual(['open', '16:30', T])
  await moveInstance(h, '13:00', '13:00', { today: T })
  expect((await db.habitInstances.get(instanceId(h, T, '13:00')))!.moved_to).toBeNull()
})

it('an amount habit writes no instance records', async () => {
  const id = await createTask({ title: 'Water', due: { date: T, time: '10:50' }, recurrence: 'every day' })
  await updateTask(id, { habit: true, habit_amount: 3, habit_step: 1, habit_times: ['10:50', '14:00', '18:00'] })
  expect(await checkInInstance(id, null, false, { today: T })).not.toBeNull()
  expect(await db.habitInstances.count()).toBe(0)
})
```

(Use the repo's real Undo helper: find it with `grep -rn "export async function undo" web/src/lib | head` and import that instead of `undoLast` if the name differs.)

- [ ] **Step 2: Run** `TZ=UTC npx vitest run src/app/habits/habitInstances.test.tsx` — Expected: FAIL, module not found.

- [ ] **Step 3: Thread `extra` through `checkIn`** in `habitActions.ts:233-263`: add `extra?: Change[]` to `opts`; in the target branch `apply([...changes, ...scheduledToday(...), ...(opts.extra ?? [])], …)`, the overdue branch likewise, and in the last branch pass `also: async (recordId) => [...scheduledToday(...), ...(opts.extra ?? [])]`. Run `TZ=UTC npx vitest run src/app/habits src/lib/habit*` — Expected: unchanged results (compare with base).

- [ ] **Step 4: Implement** `web/src/lib/habitInstanceActions.ts`:

```ts
// Writing a habit day's instances (OpenSpec change habit-times D3, D4): one batch and one Undo
// per action; the instance that keeps the day writes the day record in the same batch (checkIn's extra).
import { t } from './i18n'
import { db } from './db'
import { checkIn, checkInWithUndoOf } from './habitActions'
import { completesDay, dayInstances, nextPending, planInstance, type DayInstance, type InstanceState } from './habitInstances'
import { habitTimesOf, hasInstances } from './habitTimes'
import { logicalToday } from './dates'
import { applyChanges } from './habitApply'

type Opts = { today?: string; now?: number }

async function load(seriesId: string, date: string) {
  const series = await db.tasks.get(seriesId)
  if (!series) return null
  const reminders = await db.reminders.where('task_id').equals(seriesId).toArray()
  const times = habitTimesOf(series, reminders)
  const records = await db.habitInstances.where('series_id').equals(seriesId).toArray()
  return { series, times, list: dayInstances(seriesId, date, times, records) }
}

async function setState(seriesId: string, time: string | null, to: InstanceState, tiny: boolean, o: Opts) {
  const today = o.today ?? logicalToday()
  const now = o.now ?? Date.now()
  const s = await load(seriesId, today)
  if (!s) return null
  // A habit without instances (one time, or an amount habit) checks in as before.
  if (!hasInstances(s.series, s.times)) return to === 'skipped' ? null : checkInWithUndoOf(seriesId, tiny)
  const target: DayInstance | null = time ? s.list.find((i) => i.time === time) ?? null : nextPending(s.list)
  if (!target) return null
  const write = planInstance(target, seriesId, today, { state: to === 'pending' ? 'open' : to, completed_at: to === 'pending' ? null : now }, now)
  if (completesDay(s.list, target, to)) {
    const anyTiny = to === 'tiny' || s.list.some((i) => i.state === 'tiny')
    return checkIn(seriesId, anyTiny, { today, now, extra: [write] })
  }
  return applyChanges([write], to === 'skipped' ? t('Skipped {time}', { time: target.at }) : t('Checked in {time}', { time: target.at }))
}

export const checkInInstance = (seriesId: string, time: string | null, tiny = false, o: Opts = {}) => setState(seriesId, time, tiny ? 'tiny' : 'done', tiny, o)
export const skipInstance = (seriesId: string, time: string | null, o: Opts = {}) => setState(seriesId, time, 'skipped', false, o)

export async function moveInstance(seriesId: string, time: string, to: string, o: Opts = {}) {
  const today = o.today ?? logicalToday()
  const now = o.now ?? Date.now()
  const s = await load(seriesId, today)
  const target = s?.list.find((i) => i.time === time)
  if (!s || !target || !hasInstances(s.series, s.times)) return null
  return applyChanges([planInstance(target, seriesId, today, { moved_to: to === time ? null : to }, now)], t('Moved to {time}', { time: to }))
}
```

Where `checkInWithUndoOf` / `applyChanges` don't exist, export the existing `apply` from `habitActions.ts` as `applyChanges` (it returns `{ entry, label }` and the callers show the Undo toast the same way `checkInWithUndo` in `app/habits/habitUndo.ts` does — move the toast there: callers in `app/` use `habitUndo.ts`-style wrappers `checkInInstanceWithUndo` etc. that call these and `showUndoToast(r.label, r.entry.id)`). For the no-instances path call `checkIn(seriesId, tiny, { today, now })`. Add strings `Checked in {time}`, `Skipped {time}` to every catalog (`node scripts/i18n-check.mjs` lists the missing ones).

- [ ] **Step 5: Whole-day choices** — in `setPastDay` (habitActions.ts:286): when the habit has instances (`hasInstances` with `habitTimesOf`), Done/Tiny append `planInstance(i, …, { state: choice, completed_at: now })` for every instance not already done; Clear appends `{ entity: 'habit_instance', entityId: i.id, patch: { deleted_at: now } }` for every instance with a record. Add a test to `habitInstances.test.tsx`:

```tsx
it('Done on a past day fills every instance; Clear removes them', async () => {
  const h = await threeTimes()
  const { setPastDay } = await import('../../lib/habitActions')
  await setPastDay(h, '2026-11-10', 'done', Date.now(), T)
  const day = await db.habitInstances.where('date').equals('2026-11-10').toArray()
  expect(day.map((r) => r.state).sort()).toEqual(['done', 'done', 'done'])
  await setPastDay(h, '2026-11-10', 'clear', Date.now(), T)
  expect((await db.habitInstances.where('date').equals('2026-11-10').toArray()).every((r) => r.deleted_at)).toBe(true)
})
```

- [ ] **Step 6: Run** `TZ=UTC npx vitest run src/app/habits src/lib/habit*` — Expected: the new 5 PASS; other results equal to base.

- [ ] **Step 7: Commit** — `git commit -m "feat(habits): check in, skip and move one instance with one Undo (habit-times D3, D4)"`

---

### Task 5: Reminders follow the times (web planning + push service)

**Files:**
- Modify: `web/src/lib/habitTimes.ts` (+ `planTimesReminders`, `remindBeforeOf`), `web/src/lib/habitTimes.test.ts`
- Modify: `web/src/lib/habitInstanceActions.ts` — a moved instance's one-off reminder
- Modify: `internal/push/service.go:508-549` (`eligible`), create `internal/push/instance_test.go`

**Interfaces:**
- Produces (web):
  - `type RemindBefore = null | 0 | 5 | 10 | 15 | 30` (null = off)
  - `planTimesReminders(taskId: string, due: Due, times: readonly string[], before: RemindBefore, reminders: readonly Reminder[], now: number): Change[]` — times[0] → `habitReminderId(taskId)`, times[k] → `habitExtraReminderId(taskId, k)`; offset = `minutes(times[k]) − minutes(due.time) − before`; ids beyond `times.length` deleted; `before === null` deletes all.
  - `remindBeforeOf(task, reminders): RemindBefore` — from the at-due reminder's offset (`0 − offset`), null when none.
  - `instanceReminderId(instanceId: string): string` = `nameId('habit-instance-reminder', instanceId)`.
- Produces (Go): `func (s *Service) instanceQuiet(ctx, uid string, task opsync.Entity, reminderID string, fireAt int64) (bool, error)`.

- [ ] **Step 1: Failing web tests** (append to `habitTimes.test.ts`):

```ts
import { planTimesReminders, remindBeforeOf } from './habitTimes'

describe('reminders relative to the times (habit-times D5)', () => {
  const due = { date: '2026-11-14', time: '09:00' }
  it('one reminder per time, all the same minutes before', () => {
    const ch = planTimesReminders('h', due, ['09:00', '13:00', '18:00'], 10, [], 1)
    const byId = Object.fromEntries(ch.map((c) => [c.entityId, c.patch.offset_minutes]))
    expect(byId[habitReminderId('h')]).toBe(-10)
    expect(byId[habitExtraReminderId('h', 1)]).toBe(230)
    expect(byId[habitExtraReminderId('h', 2)]).toBe(530)
  })
  it('off deletes them, and the setting reads back', () => {
    const live = [rem(habitReminderId('h'), 'h', -10), rem(habitExtraReminderId('h', 1), 'h', 230)]
    expect(remindBeforeOf({ id: 'h' } as Task, live)).toBe(10)
    const off = planTimesReminders('h', due, ['09:00', '13:00'], null, live, 2)
    expect(off.every((c) => c.patch.deleted_at === 2)).toBe(true)
    expect(remindBeforeOf({ id: 'h' } as Task, [])).toBeNull()
  })
})
```

- [ ] **Step 2: Run** — FAIL (not exported).

- [ ] **Step 3: Implement** in `habitTimes.ts`, reusing `relativeFireAt` from `habitActions.ts` (move it to `habitReminders.ts` if importing habitActions would pull heavy code into this small module; check with `grep -n "relativeFireAt" web/src/lib/*.ts`):

```ts
export type RemindBefore = null | 0 | 5 | 10 | 15 | 30
const ids = (taskId: string) => [habitReminderId(taskId), ...Array.from({ length: MAX_REMIND_ALSO }, (_, n) => habitExtraReminderId(taskId, n + 1))]

export function planTimesReminders(taskId: string, due: Due, times: readonly string[], before: RemindBefore, reminders: readonly Reminder[], now: number): Change[] {
  const base = due.time ? minutesOf(due.time) : null
  const out: Change[] = []
  ids(taskId).forEach((id, k) => {
    const own = reminders.find((r) => r.id === id)
    const time = times[k]
    if (before === null || base === null || time === undefined) {
      if (own && !own.deleted_at) out.push({ entity: 'reminder', entityId: id, patch: { deleted_at: now } })
      return
    }
    const off = minutesOf(time) - base - before
    const fire = relativeFireAt(due, off)
    if (own && !own.deleted_at && own.kind === 'relative' && own.offset_minutes === off && own.fire_at === fire) return
    out.push({ entity: 'reminder', entityId: id, patch: own
      ? { kind: 'relative', offset_minutes: off, fire_at: fire, delivered_at: null, dismissed_at: null, deleted_at: null }
      : { task_id: taskId, kind: 'relative', offset_minutes: off, fire_at: fire, delivered_at: null, dismissed_at: null, created_at: now, deleted_at: null } })
  })
  return out
}

export function remindBeforeOf(task: Pick<Task, 'id'>, reminders: readonly Reminder[]): RemindBefore {
  const r = reminders.find((x) => x.id === habitReminderId(task.id) && !x.deleted_at && x.kind === 'relative')
  if (!r) return null
  const b = -(r.offset_minutes ?? 0)
  return ([0, 5, 10, 15, 30] as const).includes(b as 0) ? (b as RemindBefore) : 0
}

export const instanceReminderId = (instanceId: string): string => nameId('habit-instance-reminder', instanceId)
```

- [ ] **Step 4: Moved instance reminder** — in `moveInstance` (Task 4), when the habit's `remindBeforeOf` is not null and `to !== time`, add an absolute reminder `{ entity: 'reminder', entityId: instanceReminderId(target.id), patch: { task_id: seriesId, kind: 'absolute', at: { date: today, time: <to − before> }, fire_at: <absolute fire>, created_at: now, deleted_at: null, delivered_at: null, dismissed_at: null } }` (copy the absolute-reminder patch shape from `planReminder`/`add_reminders` code: `grep -rn "kind: 'absolute'" web/src/lib | head -3`); when moving back, checking in or skipping that instance, add `{ deleted_at: now }` for that id. Test: in `habitInstances.test.tsx`, after `moveInstance(h, '13:00', '16:30')` with reminders at the time, `db.reminders.get(instanceReminderId(instanceId(h, T, '13:00')))` has `kind: 'absolute'`; after `checkInInstance(h, '13:00')` it has `deleted_at`.

- [ ] **Step 5: Failing Go test** `internal/push/instance_test.go` — use the push fixture helpers in `fixture_test.go` (read it first: it builds a store with a user, a task and a reminder, and calls `dueReminders`). Cases, each asserting whether `dueReminders` returns the reminder:
  1. habit `habit_times ["09:00","13:00"]`, reminder id `ids.NameID("habit-reminder", taskID+":1")` (the 13:00 one, `habitExtraReminderId` n=1) due; no instance record → returned.
  2. same, instance record `NameID("habit-instance", task+":"+date+":13:00")` with `state "done"` → not returned (and recorded dismissed).
  3. `state "skipped"` → not returned.
  4. `state "open"`, `moved_to "16:30"` → not returned.
  5. a task with one time → returned regardless.
  The record's `date` is the user's local date of `FireAt` (use `s.zone(ctx, uid)`, default UTC in the fixture).

- [ ] **Step 6: Run** `go test ./internal/push -run Instance -count=1` — FAIL (cases 2–4 returned).

- [ ] **Step 7: Implement** in `service.go`, called from `eligible` right after the completed/graduated check:

```go
// instanceQuiet reports a habit time reminder whose instance is done, skipped or moved that day
// (habit-times D5): the n-th time's reminder has id NameID("habit-reminder", task:n), n from 1,
// the first time's is habitReminderId; the instance record is NameID("habit-instance", task:date:time).
func (s *Service) instanceQuiet(ctx context.Context, uid string, t opsync.Entity, reminderID string, fireAt int64) (bool, error) {
	var times []string
	if err := json.Unmarshal(t["habit_times"], &times); err != nil || len(times) < 2 || string(t["habit"]) != "true" {
		return false, nil
	}
	if amt := opsync.NumberOf(t["habit_amount"]); amt > 0 {
		return false, nil
	}
	k := -1
	if reminderID == ids.NameID("habit-reminder", t.ID()) {
		k = 0
	}
	for n := 1; n < len(times) && k < 0; n++ {
		if reminderID == ids.NameID("habit-reminder", t.ID()+":"+strconv.Itoa(n)) {
			k = n
		}
	}
	if k < 0 || k >= len(times) {
		return false, nil
	}
	loc := time.UTC
	if s.zone != nil {
		if z := s.zone(ctx, uid); z != nil {
			loc = z
		}
	}
	date := time.UnixMilli(fireAt).In(loc).Format("2006-01-02")
	rec, err := s.sync.Get(ctx, uid, "habit_instance", ids.NameID("habit-instance", t.ID()+":"+date+":"+times[k]))
	if err != nil || rec == nil || rec.Deleted() {
		return false, err
	}
	state := opsync.StringOf(rec["state"])
	return state == "done" || state == "tiny" || state == "skipped" || !opsync.IsNull(rec["moved_to"]), nil
}
```

Check the exact helpers before use: `habitReminderId`'s Go-side name (`grep -rn "habit-reminder" internal | head`; the web uses `nameId('habit-reminder', taskId)` for the first and `${taskId}:${n}` for the rest — confirm in `web/src/lib/habitReminders.ts` `habitReminderId`), `opsync.NumberOf`, `t.ID()` (else `d.TaskID`). In `eligible`, after the existing `completed_at` check: `if q, err := s.instanceQuiet(ctx, d.UserID, t, d.ID, d.FireAt); err != nil { return false, false, err } else if q { return false, true, nil }` — `closed=true` records it dismissed for this firing.

- [ ] **Step 8: Run** `go test ./internal/push/... -count=1` — PASS. Web: `TZ=UTC npx vitest run src/lib/habitTimes.test.ts src/app/habits/habitInstances.test.tsx` — PASS.

- [ ] **Step 9: Commit** — `git commit -m "feat(reminders): habit reminders follow the times; quiet for a done, skipped or moved instance (habit-times D5)"`

---

### Task 6: Today — rows per pending instance and the card's share

**Files:**
- Modify: `web/src/app/today/useTodayTimeline.ts:50-60` (`instances`), `web/src/lib/dayTimeline.ts:37-58` (`HabitInstances`, `habitEntries`), `web/src/app/today/DayEntryRow.tsx` (check-in of an instance row), `web/src/app/habits/TodayStrip.tsx:~160-175` (card share + next-instance check-in)
- Test: `web/src/app/todayTimeline.test.tsx`

**Interfaces:**
- Consumes: `useHabitInstances`, `dayInstances`, `dayShare`, `habitTimesOf`, `hasInstances`, `checkInInstance`.
- Produces: `HabitInstances` becomes `{ timesOf(habit): readonly string[]; doneOf(habit): number; pendingOf?(habit): { time: string; at: string }[] }`; a habit day entry gains `instanceTime?: string` (the set time), its key `habit:<id>@<set time>`.

- [ ] **Step 1: Failing tests** (append to `todayTimeline.test.tsx`, using its `habit()` helper and `render(<TaskListView route={{ view: 'today' }} />)`):

```tsx
it('a habit with three times lists a row per pending instance and its card shows the share (habit-times D6)', async () => {
  const h = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
  await updateTask(h, { habit_times: ['09:00', '13:00', '18:00'] })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  const rows = () => [...document.querySelectorAll<HTMLElement>(`[data-entry-key^="habit:${h}@"]`)].map((e) => e.dataset.entryKey)
  await waitFor(() => rows().length === 3, 'three rows')
  await click(document.querySelector<HTMLElement>(`[data-entry-key="habit:${h}@09:00"] [data-entry-check]`)!)
  await waitFor(() => rows().length === 2, 'two left')
  const card = document.querySelector<HTMLElement>(`[data-habit-card="${h}"]`)!
  expect(card.textContent).toContain('1/3')
  // The card checks in the next pending instance (13:00).
  await click(card.querySelector<HTMLElement>('[data-check-in]')!)
  await waitFor(() => rows().join() === `habit:${h}@18:00`, 'one left')
  await r.unmount()
})

it('a moved instance stands at its new time in the list', async () => {
  const h = await habit('Stretch', { date: '2026-11-11', time: '09:00' })
  await updateTask(h, { habit_times: ['09:00', '13:00'] })
  const { moveInstance } = await import('../lib/habitInstanceActions')
  await moveInstance(h, '09:00', '15:00', { today: '2026-11-11' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!document.querySelector(`[data-entry-key="habit:${h}@09:00"]`), 'the row')
  const keys = [...document.querySelectorAll<HTMLElement>(`[data-entry-key^="habit:${h}@"]`)].map((e) => e.dataset.entryKey)
  expect(keys).toEqual([`habit:${h}@13:00`, `habit:${h}@09:00`])
  await r.unmount()
})
```

(Match the card's real selectors: `grep -n "data-habit-card\|data-check-in" web/src/app/habits/TodayStrip.tsx`.)

- [ ] **Step 2: Run** — FAIL.

- [ ] **Step 3: Implement**
  - `useTodayTimeline.ts`: `const records = useHabitInstances()`; `timesOf: (x) => habitTimesOf(x, reminders)`; add `pendingOf: (x) => hasInstances(x, times) ? dayInstances(x.id, today, times, records).filter((i) => i.state === 'pending').map((i) => ({ time: i.time, at: i.at })) : undefined` (compute `times` once per habit inside).
  - `dayTimeline.ts` `habitEntries`: when `instances.pendingOf?.(task)` is defined, push one entry per pending item `{ kind: 'habit', key: \`habit:${task.id}@${p.time}\`, time: p.at, part, kept: false, task, instanceTime: p.time }` and `continue`; otherwise the existing amount/plain branches unchanged.
  - `DayEntryRow.tsx` `HabitEntryRow`: when `entry.instanceTime` is set, its check calls `checkInInstanceWithUndo(task.id, entry.instanceTime)` (lazy import of the actions module, as the row already does for `checkInWithUndo`).
  - `TodayStrip.tsx`: for a habit with instances, `share = done/total` into the existing `DayMark share` prop and the count text `${done}/${total}`; its check button calls `checkInInstanceWithUndo(id, null)`; its menu items (`checkInItems`) for such a habit: Check in next, Log the tiny version (next), Skip next — reuse `checkInItems` with an `instances` flag that swaps the `onSelect`s to the instance actions.

- [ ] **Step 4: Run** `TZ=UTC npx vitest run src/app/todayTimeline.test.tsx src/app/todaySlotRows.test.tsx src/lib/dayTimeline.test.ts` — PASS (others unchanged vs base).

- [ ] **Step 5: Commit** — `git commit -m "feat(today): a row per pending instance; the card shows the day's share and checks in the next (habit-times D6)"`

---

### Task 7: Calendar — a block per instance, drag and menu per instance

**Files:**
- Modify: `web/src/lib/occurrences.ts:137-166` (`withReminderInstances` → per-instance, actionable for today), `web/src/app/calendar/projections.tsx:55-63`, `web/src/app/calendar/DayColumn.tsx` (drag end on an instance block), `web/src/app/calendar/habitBlockMenu.tsx` (items act on the block's instance)
- Test: `web/src/app/habitCalendarMenu.test.tsx` (extend), `web/src/lib/occurrences.test.ts`

**Interfaces:**
- Consumes: `dayInstances`, `checkInInstance`, `skipInstance`, `moveInstance`.
- Produces: `Projection.instance?: { seriesId: string; date: string; time: string; state: InstanceState }`; instance block ids keep the `~HHMM` suffix of the **set** time.

- [ ] **Step 1: Failing tests**
  - `occurrences.test.ts`: `withReminderInstances(projections, [habit], () => ['09:00','13:00'], from, to, (s, d) => dayInstances(s.id, d, ['09:00','13:00'], [rec('09:00','done')]))` yields for today two projections with `instance.state` `done` and `pending`, the pending one `actionable: true`, the moved one's `time` its `moved_to`.
  - `habitCalendarMenu.test.tsx`: right-click the 13:00 instance block → `Check in` → `db.habitInstances.get(instanceId(h, T, '13:00')).state === 'done'`; drag the 13:00 block (use the test's existing drag helper) to 16:30 → record `moved_to: '16:30'`; Skip this instance → `state: 'skipped'`.

- [ ] **Step 2: Run** — FAIL.

- [ ] **Step 3: Implement**
  - `withReminderInstances(projections, series, timesOf, from, to, instancesOf?)`: when `instancesOf` is given and the habit `hasInstances`, each block for date `d` comes from `instancesOf(s, d)`: `time: i.at`, `instance: { seriesId, date: d, time: i.time, state: i.state }`, `actionable: d === today` (pass `today` in), `done: i.state === 'done' || i.state === 'tiny'`, `skipped: i.state === 'skipped'`. Without `instancesOf` the function behaves as now (amount habits).
  - `projections.tsx`: pass `instancesOf` built from `useHabitInstances()` and `habitTimesOf`.
  - `DayColumn.tsx`: on drop of a block with `instance`, call `moveInstanceWithUndo(seriesId, time, newTime)` instead of the occurrence move; refuse a drop on another day (snap back).
  - `habitBlockMenu.tsx`: when the block has `instance`, items `Check in` / `Log the tiny version` / `Skip this instance` call the instance actions with `instance.time`; `Move to…` opens the time picker of the existing dialog restricted to the same day (pass `dateLocked`), then `moveInstanceWithUndo`.
  - Draw done blocks as completed blocks and skipped ones struck through using the existing completed/skipped block styles (`grep -n "data-skipped\|line-through" web/src/app/calendar/*.tsx | head`).

- [ ] **Step 4: Run** `TZ=UTC npx vitest run src/lib/occurrences.test.ts src/app/habitCalendarMenu.test.tsx src/app/calendar` — PASS vs base.

- [ ] **Step 5: Commit** — `git commit -m "feat(calendar): a block per habit instance; check in, skip and move it on its own (habit-times D6, D4)"`

---

### Task 8: Instances in slots

**Files:**
- Modify: `web/src/lib/slots.ts:73-90` (`slotsOnDate` skips ids that are not tasks and collects instance ids), `web/src/lib/slotRows.ts`, `web/src/lib/dayTimeline.ts` (`slotHolding` also by membership), `web/src/app/task-list/slotDrop.ts` (an instance row dropped on a slot row), `web/src/lib/slots.ts` `placeTaskInSlot` → generic id
- Test: `web/src/app/todaySlotRows.test.tsx`, `web/src/lib/slots.test.ts`

**Interfaces:**
- Produces: `SlotView.instanceIds: string[]`; `addInstanceToSlot(slotId: string, seriesId: string, time: string): Promise<…>` (writes an `open` instance record if none, then appends its id to `task_ids`); `takeInstanceOutOfSlot(slotId, instanceId)`.

- [ ] **Step 1: Failing tests**
  - `slots.test.ts` (**RF5**): a slot whose `task_ids` holds a task id and an instance id → `slotsOnDate` returns the task in `open` and the instance id in `instanceIds`, no throw; the slot's progress counts the instance only when its record is done.
  - `todaySlotRows.test.tsx`: habit with times `['09:00','16:30']`; `addInstanceToSlot(slot16_00, h, '09:00')` → Today draws `habit:<h>@09:00` under the 16:00 slot row (`data-in-slot`), and checking it in there writes the 09:00 instance `done`.
  - MCP safety (**RF5**): `go test ./internal/agenttools -run Slot` with a slot holding an unknown id still lists the slot (add a case to the existing list_slots test if one reads task titles by id).

- [ ] **Step 2: Run** — FAIL.

- [ ] **Step 3: Implement**
  - `slotsOnDate`: `if (!task) { if (instanceIdsLike(id)) instanceIds.push(id); continue }` — keep any id not in the task map as a candidate instance id; the caller resolves it against `useHabitInstances()`.
  - `dayTimeline.anchor` / habits-in-slots: a habit entry whose instance id (`instanceId(task.id, today, entry.instanceTime)`) is in a slot's `instanceIds` joins that slot first; else by time (existing `slotHolding`).
  - `slotDrop.ts`: a habit instance row (`data-entry-key="habit:<id>@<time>"`) dropped on a slot row calls `addInstanceToSlot`; dragging it out calls `takeInstanceOutOfSlot`.
  - Go `agenttools` list_slots: skip ids with no task (check `read_slots.go` or similar: `grep -rn "task_ids" internal/agenttools | head`).

- [ ] **Step 4: Run** `TZ=UTC npx vitest run src/lib/slots.test.ts src/app/todaySlotRows.test.tsx src/app/task-list/slotDrop.test.ts` and `go test ./internal/agenttools/... -count=1` — PASS.

- [ ] **Step 5: Commit** — `git commit -m "feat(slots): a habit instance in a slot (habit-times D4)"`

---

### Task 9: Habits page — partly done days and today's mark

**Files:**
- Modify: `web/src/lib/habits.ts:62-68` (`DayCell.share?: { done: number; total: number }`), `threadDays` callers, `web/src/app/habits/HabitBoard.tsx` (`Day`), `web/src/app/habits/Thread.tsx`, `web/src/app/habits/habitText.ts` (`threadDayLabel` "2 of 3")
- Test: `web/src/app/habits/habitBoard.test.tsx`

**Interfaces:**
- Consumes: `dayInstances`, `dayShare`, `useHabitInstances`, `habitTimesOf`, `checkInInstance`.
- Produces: `withShares(cells: DayCell[], series: Task, times: string[], records: HabitInstance[]): DayCell[]` in `lib/habitInstances.ts`.

- [ ] **Step 1: Failing tests** (append to `habitBoard.test.tsx`):

```tsx
describe('a habit with times on the board (habit-times D6)', () => {
  it('a partly done earlier day is a share-filled mark, missed; today\'s mark checks in the next instance', async () => {
    const h = await habit('Stretch', 'every day', '2026-11-09', { habit_times: ['09:00', '13:00', '18:00'] })
    const { checkInInstance } = await import('../../lib/habitInstanceActions')
    await checkInInstance(h, '09:00', false, { today: '2026-11-10' })
    await checkInInstance(h, '13:00', false, { today: '2026-11-10' })
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!cell(h, '2026-11-10'), 'the board')
    expect(cell(h, '2026-11-10')!.dataset.state).toBe('missed')
    expect(cell(h, '2026-11-10')!.getAttribute('aria-label')).toContain('2 of 3')
    await click(cell(h, '2026-11-11')!)
    await waitFor(async () => (await db.habitInstances.get(instanceId(h, '2026-11-11', '09:00')))?.state === 'done', 'next instance')
    await r.unmount()
  })
})
```

- [ ] **Step 2: Run** — FAIL.

- [ ] **Step 3: Implement** — `withShares` sets `share` on each cell of a habit with instances (`dayShare` of that date); `Day` in `HabitBoard.tsx` passes `share.done / share.total` to `DayMark share` when `cell.share` and the cell is not kept, and its `tap` for today calls `checkInInstanceWithUndo(series.id, null)` when the habit has instances; `threadDayLabel` appends `t('{done} of {total}', …)` when `share`. The right-click menu (fork habit-board-menu) uses the same instance-aware `checkInItems` as Task 6.

- [ ] **Step 4: Run** `TZ=UTC npx vitest run src/app/habits` — new PASS, others vs base.

- [ ] **Step 5: Commit** — `git commit -m "feat(habits): partly done days and the next instance on the Habits page (habit-times D6)"`

---

### Task 10: The form — Times and Remind

**Files:**
- Create: `web/src/app/habits/HabitTimesField.tsx`
- Modify: `web/src/app/habits/HabitForm.tsx:36-44,130-146` (state and `remindInput`), `web/src/lib/habitActions.ts` (`HabitInput.times?: string[]`, `HabitInput.remindBefore?: RemindBefore`; `makeHabit`/`createHabit` write `habit_times`, the due time = times[0], and `planTimesReminders`)
- Test: `web/src/app/habits/habitsComplete.test.tsx` (extend)

**Interfaces:**
- Consumes: `normaliseTimes`, `planTimesReminders`, `remindBeforeOf`, `MAX_HABIT_TIMES`.
- Produces: `HabitInput.times?: string[]` and `HabitInput.remindBefore?: RemindBefore` (left out keeps the stored ones); `remindAt`/`remindAlso` stay for old callers (RF4: an input with only `remindAt`/`remindAlso` never touches `habit_times`).

- [ ] **Step 1: Failing tests** (append to `habitsComplete.test.tsx`, which already opens the form):
  - Add three times 09:00, 13:00, 18:00 and Remind "10 minutes before", save → task `habit_times` `['09:00','13:00','18:00']`, `due.time` `'09:00'`, reminders `habitReminderId` offset −10, extra 1 offset 230, extra 2 offset 530.
  - Reopen the form → it shows the three times and "10 minutes before".
  - A duplicate time is refused (the Save button reports the field error; nothing written).
  - **RF4**: `makeHabit(task, { title, rule, remindAt: '08:00' })` on a habit with `habit_times` set leaves `habit_times` unchanged.
  - Drink-water case: an amount habit with times saves `habit_times` and keeps `habit_amount`.

- [ ] **Step 2: Run** — FAIL.

- [ ] **Step 3: Implement**
  - `HabitTimesField.tsx`: a list of time inputs (`<input type="time">` as the form's current time fields use), Add time (disabled at `MAX_HABIT_TIMES`), remove buttons with `aria-label={t('Remove {time}', { time })}`, and a `Select` for Remind: Off / At the time / 5, 10, 15, 30 minutes before. Strings: `Times`, `Add time`, `Remove {time}`, `Remind`, `At the time`, `{n} minutes before`, `Each time is done on its own; the day is kept when all are.`, `Choose different times.` — add to every catalog.
  - `HabitForm.tsx`: replace the `remind`/`also` state with `times` (initial `habitTimesOf(task, reminders)`) and `before` (initial `remindBeforeOf(task, reminders)`, default 0 for a new habit with a time); `submit` sends `times: normaliseTimes(times)` and `remindBefore: before` when changed; validation: a duplicate → `Choose different times.`.
  - `habitActions.ts` `makeHabit` (around lines 190-208): when `input.times !== undefined`, patch `habit_times`, set `due.time` to `times[0]` (or drop the time when empty) and append `planTimesReminders(task.id, due, times, input.remindBefore ?? remindBeforeOf(task, own), own, now)`; leave the `remindAt`/`remindAlso` branch for inputs without `times`.

- [ ] **Step 4: Run** `TZ=UTC npx vitest run src/app/habits src/lib/habit*` and `node scripts/i18n-check.mjs` — PASS / complete.

- [ ] **Step 5: Commit** — `git commit -m "feat(habits): Times and Remind in the habit form (habit-times D7)"`

---

### Task 11: Wrap-up

**Files:**
- Modify: `docs/habits.md` (one short paragraph; keep the page under 600 words: `make docs-check`), `fork/CHANGES.md` (one row), `openspec/changes/habit-times/tasks.md` (tick every box), then archive.

- [ ] **Step 1: Phone check** — add to `habitInstances.test.tsx` a render of Today inside `<GroupBarContext value={false}>` (as `todaySlotRows.test.tsx` does) asserting instance rows are phone rows (`data-phone-row`) with `habit:<id>@<time>` keys; run, see it pass (or fix `DayEntryRow`'s phone branch to use `instanceTime` the same way).
- [ ] **Step 2: Docs** — `docs/habits.md`: "A habit can have several times a day. Each time is done on its own; the day counts when all of them are done. Drag a time in Today or the calendar to move it for that day, or drop it on a slot. Reminders come at each time, or a few minutes before." Run `make docs-check` — `docs:check: ok`.
- [ ] **Step 3: CHANGES row** —
  `| Habit times | A habit's times (\`habit_times\`) are separate from its reminders: with two or more, each time is an instance (\`habit_instance\`) checked in, done tiny, skipped, moved within its day or put in a slot on its own; the day is kept when every instance is done; one Remind setting (off, at the time, 5–30 minutes before) for all times, quiet for a done, skipped or moved instance (OpenSpec \`habit-times\`) | A habit done once a day with several nudges looked like several things to do; several times a day could not be counted | Fork only; upstream keeps extra times as reminders (#2459) |`
- [ ] **Step 4: Full checks** — `cd web && npm run lint && npm run typecheck` (bar known macOS errors), `TZ=UTC npx vitest run` (compare failures with `origin/main`), `go test ./... -count=1`, `node ../scripts/i18n-check.mjs`, bundle: `npx vite build && node ../scripts/app-manifest.mjs && node ../scripts/compress-dist.mjs && cd .. && make bundle-budget` (≤ 712 KB; if over, lazy-load `HabitTimesField` and `habitInstanceActions`).
- [ ] **Step 5: Archive the change** — tick all boxes in `tasks.md`, then `npx @fission-ai/openspec@1.13.2 archive habit-times --yes` (repo-check fails CI on a fully ticked unarchived change).
- [ ] **Step 6: Commit and push** — `git commit -am "docs(habits): habit times; CHANGES row; archive habit-times"`; `git push -u origin fork/habit-times`; open the PR with `gh pr create --repo raph90/OpenTodo --base main` (body ends with the Claude Code attribution lines). Do not merge.
