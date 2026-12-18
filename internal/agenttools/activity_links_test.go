package agenttools

import (
	"github.com/OpenTodoApp/opentodo/internal/habits"
	"testing"
)

func TestHabitActivityLinks(t *testing.T) {
	f := activityFixture(t)
	c := agent("u1")
	f.task("u1", "lift", "Lift", map[string]any{"habit": true, "habit_amount": 2, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.put("u1", "effect", "link", map[string]any{"source_kind": "habit", "source_id": "lift", "target_kind": "activity", "target_id": "choc"})
	check := func(want float64) {
		t.Helper()
		if got := f.mustCall(c, "list_activities", nil)["activities"].([]map[string]any)[0]["today"]; got != want {
			t.Fatalf("today %v; want %v", got, want)
		}
	}
	for _, want := range []float64{25, 45, 45} {
		f.mustCall(c, "log_habit", map[string]any{"id": "lift", "amount": 1})
		check(want)
	}
	f.mustCall(c, "log_habit", map[string]any{"id": "lift", "set_amount": 0})
	check(25)
	f.put("u1", "effect", "link", map[string]any{"trigger": "check_in"})
	f.mustCall(c, "log_activity", map[string]any{"id": "choc"})
	check(45)
	f.mustCall(c, "log_habit", map[string]any{"id": "lift", "amount": 1})
	check(45)
	tallies, err := f.sync.List(t.Context(), "u1", "habit_tally", false)
	if err != nil || habits.ActivityTotals("lift", tallies)["2026-10-12"] != 3 {
		t.Fatalf("reverse log must fill two steps, then one more: %v %v", tallies, err)
	}
	if got := f.mustCall(agent("u2"), "list_activities", nil)["activities"].([]map[string]any); len(got) != 0 {
		t.Fatalf("private logs leaked: %v", got)
	}
}
