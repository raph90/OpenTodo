package httpapi

import (
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/habits"
)

func TestRestHabitActivityLinkRetraction(t *testing.T) {
	for field, value := range map[string]any{"skipped": true, "deleted_at": 1234} {
		t.Run(field, func(t *testing.T) {
			e := registeredEnv(t)
			uid := e.userID()
			date := dayOffset(0)
			seedOps(t, e, uid, "task", "activity", map[string]any{"title": "Exercise", "habit": true, "habit_activity": true})
			seedOps(t, e, uid, "task", "walk", map[string]any{"title": "Walk", "habit": true, "recurrence": "every day", "due": map[string]string{"date": date}})
			seedOps(t, e, uid, "effect", "link", map[string]any{"source_kind": "habit", "source_id": "walk", "target_kind": "activity", "target_id": "activity"})
			resp, out := e.do("PATCH", "/api/v1/tasks/walk", map[string]any{"completed_at": 1000})
			e.mustStatus(resp, 200, out)
			check := func(want float64) {
				t.Helper()
				rows, err := e.sync.List(t.Context(), uid, "habit_tally", false)
				if err != nil {
					t.Fatal(err)
				}
				if got := habits.ActivityTotals("activity", rows)[date]; got != want {
					t.Fatalf("got %v servings, want %v", got, want)
				}
			}
			check(1)
			resp, out = e.do("PATCH", "/api/v1/tasks/"+occurrenceID("walk", date), map[string]any{field: value})
			e.mustStatus(resp, 200, out)
			check(0)
		})
	}
}

func TestRestTaskActivityLinkLogicalDay(t *testing.T) {
	e := registeredEnv(t)
	uid := e.userID()
	e.now.Freeze(time.Date(2026, 10, 12, 6, 0, 0, 0, time.UTC))
	e.server.tzOffsets.Store(uid, -5*60)
	seedOps(t, e, uid, "user_prefs", "me", map[string]any{"day_start": "04:00"})
	seedOps(t, e, uid, "task", "activity", map[string]any{"title": "Exercise", "habit": true, "habit_activity": true})
	seedOps(t, e, uid, "task", "walk", map[string]any{"title": "Walk"})
	seedOps(t, e, uid, "effect", "link", map[string]any{"source_kind": "task", "source_id": "walk", "target_kind": "activity", "target_id": "activity"})
	resp, out := e.do("PATCH", "/api/v1/tasks/walk", map[string]any{"completed_at": e.now.Now().UnixMilli()})
	e.mustStatus(resp, 200, out)
	rows, err := e.sync.List(t.Context(), uid, "habit_tally", false)
	if err != nil {
		t.Fatal(err)
	}
	if got := habits.ActivityTotals("activity", rows); got["2026-10-11"] != 1 {
		t.Fatalf("expected a serving before day start on the previous day, got %v", got)
	}
}
