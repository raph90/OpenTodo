package habits

import (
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
