package habits

import (
	"errors"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// activities 2.2: an activity is a habit flag with habit_activity, and every
// habit reader leaves it out: IsHabit, IsOpen, logging a day and an amount.
func TestActivitiesAreNotHabits(t *testing.T) {
	const today = "2026-03-10"
	tasks := rows("every day", today, nil, nil)
	gym := tasks[0]
	if !IsHabit(gym) || IsActivity(gym) {
		t.Fatalf("a habit: IsHabit %v, IsActivity %v", IsHabit(gym), IsActivity(gym))
	}
	takeaway := opsync.Entity{
		"id": opsync.JSONOf("takeaway"), "title": opsync.JSONOf("Takeaway"), "habit": opsync.JSONOf(true),
		"habit_activity": opsync.JSONOf(true), "habit_step": opsync.JSONOf(1.0), "habit_amount": opsync.JSONOf(1.0),
		"completed_at": opsync.JSONOf(nil), "deleted_at": opsync.JSONOf(nil), "series_id": opsync.JSONOf(nil),
	}
	if IsHabit(takeaway) || IsOpen(takeaway) || !IsActivity(takeaway) || !IsOpenActivity(takeaway) {
		t.Fatalf("an activity: IsHabit %v, IsOpen %v, IsActivity %v", IsHabit(takeaway), IsOpen(takeaway), IsActivity(takeaway))
	}
	all := append(tasks, takeaway)
	if _, err := PlanLog("takeaway", takeaway, all, today, LogDone, "", 1, today); !errors.Is(err, ErrNotAHabit) {
		t.Fatalf("PlanLog on an activity: %v", err)
	}
	if _, _, err := PlanAmount("takeaway", takeaway, all, nil, today, 1, nil, "server", 1, today); !errors.Is(err, ErrNotAHabit) {
		t.Fatalf("PlanAmount on an activity: %v", err)
	}
}
