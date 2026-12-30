package habits

import (
	"maps"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// goal-plan-check-ins: today's open check-in record (planned on a goal) and later open ones
// already written; logging today writes today's record, not the first later day without one.
func TestPlanLogTodayWithLaterOpenRecords(t *testing.T) {
	const today = "2026-10-15"
	for _, later := range []map[string]string{
		{today: "open"},
		{today: "open", "2026-10-16": "open"},
		{today: "open", "2026-10-16": "open", "2026-10-17": "open"},
	} {
		for _, state := range []string{LogFailed, LogSkipped, LogDone} {
			tasks := rows("every day", today, later, nil)
			for _, r := range tasks[1:] {
				r["plan_goal_id"] = opsync.JSONOf("goal")
			}
			ws, err := PlanLog(series, tasks[0], tasks, today, state, "", 1000, today)
			if err != nil {
				t.Fatalf("%d open, %s: %v", len(later), state, err)
			}
			var hit bool
			for _, w := range ws {
				if w.ID == opsync.OccurrenceID(series, today) {
					hit = true
				} else if w.ID != series {
					t.Errorf("%d open, %s: wrote another record %s (%s)", len(later), state, w.ID, opsync.Entity(w.Patch).String("occurrence_date"))
				}
			}
			if !hit {
				t.Errorf("%d open, %s: today's record not written: %+v", len(later), state, ws)
			}
		}
	}
}

// applyWrites applies a plan's task writes to the rows, as the server's ops would.
func applyWrites(tasks []opsync.Entity, ws []Write) []opsync.Entity {
	byID := map[string]opsync.Entity{}
	for _, r := range tasks {
		byID[r.String("id")] = r
	}
	for _, w := range ws {
		if w.Entity != "" && w.Entity != "task" {
			continue
		}
		r, ok := byID[w.ID]
		if !ok {
			r = opsync.Entity{"id": opsync.JSONOf(w.ID)}
			byID[w.ID] = r
			tasks = append(tasks, r)
		}
		maps.Copy(r, w.Patch)
	}
	return tasks
}

// PR 192 review: logging an already-recorded planned day again (Failed, then Done)
// rewrites that day's record, never a later day's.
func TestPlanLogTodayTwiceWithLaterOpenRecords(t *testing.T) {
	const today = "2026-10-15"
	tasks := rows("every day", today, map[string]string{today: "open", "2026-10-16": "open"}, nil)
	for _, r := range tasks[1:] {
		r["plan_goal_id"] = opsync.JSONOf("goal")
	}
	for _, state := range []string{LogFailed, LogDone, LogSkipped} {
		ws, err := PlanLog(series, tasks[0], tasks, today, state, "", 1000, today)
		if err != nil {
			t.Fatalf("%s: %v", state, err)
		}
		for _, w := range ws {
			if w.ID != series && w.ID != opsync.OccurrenceID(series, today) {
				t.Fatalf("%s: wrote another day's record %s", state, w.ID)
			}
		}
		tasks = applyWrites(tasks, ws)
	}
	for _, r := range tasks {
		if r.String("id") == opsync.OccurrenceID(series, today) {
			if opsync.IsNull(r["completed_at"]) || string(r["skipped"]) != "true" {
				t.Errorf("today's record after Failed, Done, Skipped: %v", r)
			}
		}
		if r.String("id") == opsync.OccurrenceID(series, "2026-10-16") && !opsync.IsNull(r["completed_at"]) {
			t.Errorf("tomorrow's record was completed: %v", r)
		}
	}
}

// PR 193 review: a planned check-in is logged even when its series has no free day left
// (a habit that ends today, moved past its end by the plan).
func TestPlanLogOnEndedSeries(t *testing.T) {
	const today = "2026-10-15"
	tasks := rows("every day until 2026-10-15", today, map[string]string{today: "open"}, nil)
	tasks[1]["plan_goal_id"] = opsync.JSONOf("goal")
	ws, err := PlanLog(series, tasks[0], tasks, today, LogDone, "", 1000, today)
	if err != nil {
		t.Fatalf("PlanLog: %v", err)
	}
	tasks = applyWrites(tasks, ws)
	for _, r := range tasks {
		if r.String("id") == opsync.OccurrenceID(series, today) && opsync.IsNull(r["completed_at"]) {
			t.Errorf("today's planned record is still open: %v", r)
		}
	}
}

// PR 192 review: a habit that ends today, its planned check-in logged Failed and the
// series completed by repair, still takes Done for that check-in; a habit ended before
// its check-in was logged still refuses it.
func TestPlanLogCorrectsAfterRepairEnds(t *testing.T) {
	const today = "2026-10-15"
	tasks := rows("every day until 2026-10-15", today, map[string]string{today: "open"}, nil)
	tasks[1]["plan_goal_id"] = opsync.JSONOf("goal")
	ws, err := PlanLog(series, tasks[0], tasks, today, LogFailed, "", 1000, today)
	if err != nil {
		t.Fatalf("Failed: %v", err)
	}
	tasks = applyWrites(tasks, ws)
	fix, err := opsync.PlanRepair(series, tasks[0], tasks, today, 1001)
	if err != nil {
		t.Fatalf("PlanRepair: %v", err)
	}
	maps.Copy(tasks[0], fix)
	if opsync.IsNull(tasks[0]["completed_at"]) {
		t.Fatalf("repair left the series open: %v", tasks[0])
	}
	ws, err = PlanLog(series, tasks[0], tasks, today, LogDone, "", 1002, today)
	if err != nil {
		t.Fatalf("Done after repair: %v", err)
	}
	tasks = applyWrites(tasks, ws)
	for _, r := range tasks {
		if r.String("id") == opsync.OccurrenceID(series, today) && string(r["skipped"]) == "true" {
			t.Errorf("today's record is still skipped: %v", r)
		}
	}
	// PR 193 review: a second correction still applies; the record keeps its first completion.
	for _, state := range []string{LogFailed, LogDone, LogClear} {
		ws, err = PlanLog(series, tasks[0], tasks, today, state, "", 1003, today)
		if err != nil {
			t.Fatalf("%s after Done: %v", state, err)
		}
		tasks = applyWrites(tasks, ws)
	}

	ended := rows("every day", today, map[string]string{"2026-10-14": "done"}, nil)
	ended[1]["plan_goal_id"] = opsync.JSONOf("goal")
	ended[0]["completed_at"] = opsync.JSONOf(int64(1))
	if _, err := PlanLog(series, ended[0], ended, "2026-10-14", LogFailed, "", 1002, today); err != ErrNotAHabit {
		t.Errorf("a habit ended before its check-in was logged: got %v, want ErrNotAHabit", err)
	}
}

// PR 193 review: on an `every day for 1 time` habit, Done then repair ends it; Skipped,
// Failed or Clear on that check-in frees the repetition, so the same writes reopen it.
func TestPlanLogFreedRepetitionReopens(t *testing.T) {
	const today = "2026-10-15"
	for _, state := range []string{LogSkipped, LogFailed, LogClear} {
		tasks := rows("every day for 1 time", today, map[string]string{today: "open"}, nil)
		tasks[1]["plan_goal_id"] = opsync.JSONOf("goal")
		ws, err := PlanLog(series, tasks[0], tasks, today, LogDone, "", 1000, today)
		if err != nil {
			t.Fatalf("Done: %v", err)
		}
		tasks = applyWrites(tasks, ws)
		fix, err := opsync.PlanRepair(series, tasks[0], tasks, today, 1001)
		if err != nil {
			t.Fatalf("PlanRepair: %v", err)
		}
		maps.Copy(tasks[0], fix)
		if opsync.IsNull(tasks[0]["completed_at"]) {
			t.Fatalf("repair left the series open: %v", tasks[0])
		}
		ws, err = PlanLog(series, tasks[0], tasks, today, state, "", 1002, today)
		if err != nil {
			t.Fatalf("%s after repair: %v", state, err)
		}
		tasks = applyWrites(tasks, ws)
		if !opsync.IsNull(tasks[0]["completed_at"]) {
			t.Errorf("%s: the habit stays ended though its repetition is free: %v", state, tasks[0])
		}
		if fix, _ := opsync.PlanRepair(series, tasks[0], tasks, today, 1003); fix != nil && !opsync.IsNull(fix["completed_at"]) && fix["completed_at"] != nil {
			t.Errorf("%s: repair ends the reopened habit again: %v", state, fix)
		}
	}
}

// PR 193 review: after "This and following", a planned check-in logged before the split stays
// on the original series, which has ended; correcting it writes that record, not the new
// series' record of the day.
func TestPlanLogCorrectsOriginalAfterSplit(t *testing.T) {
	const today = "2026-10-15"
	tasks := rows("every day", "2026-10-16", nil, &split{From: today, Rule: "every day until 2026-10-14", Due: today, Completed: true,
		Records: map[string]string{today: "failed"}})
	var orig opsync.Entity
	for _, r := range tasks {
		if r.String("id") == opsync.OccurrenceID(root, today) {
			r["plan_goal_id"] = opsync.JSONOf("goal")
		}
		if r.String("id") == root {
			orig = r
		}
	}
	ws, err := PlanLog(root, orig, tasks, today, LogDone, "", 1000, today)
	if err != nil {
		t.Fatalf("Done on the original's check-in: %v", err)
	}
	var hit bool
	for _, w := range ws {
		if w.ID == opsync.OccurrenceID(root, today) {
			hit = true
		}
		if w.ID == opsync.OccurrenceID(series, today) {
			t.Errorf("wrote the new series' record: %+v", w)
		}
	}
	if !hit {
		t.Errorf("the original's check-in was not written: %+v", ws)
	}
}
