package agenttools

import (
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Activities inside a habit check-in (OpenSpec change checkin-activities): log_activity's
// habit ties the log to the day's kept check-in; get_habit lists each day's activities.
func TestLogActivityInsideACheckIn(t *testing.T) {
	f := activityFixture(t)
	f.task("u1", "salad", "Salad bar", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.task("u1", "fish", "Fish", map[string]any{"habit": true, "habit_activity": true, "habit_unit": "g", "habit_step": 100, "position": 4})
	// No check-in that day: refused, nothing written.
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"id": "fish", "amount": 150, "habit": "salad"}); toolCode(err) != "invalid_input" || !strings.Contains(err.Error(), "no done or tiny check-in") {
		t.Fatalf("without a check-in = %v", err)
	}
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "salad", "date": "2026-10-12", "state": "done"})
	record := opsync.OccurrenceID("salad", "2026-10-12")
	item := f.mustCall(agent("u1"), "log_activity", map[string]any{"id": "fish", "amount": 150, "habit": "salad", "note": "salmon"})["results"].([]map[string]any)[0]
	if item["checkin_id"] != record || item["total"] != 150.0 {
		t.Fatalf("logged = %v", item)
	}
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"id": "fish", "set_total": 10, "habit": "salad"}); !isArgErr(err) {
		t.Fatalf("set_total with habit = %v", err)
	}
	// A log of its own is not inside the check-in.
	f.mustCall(agent("u1"), "log_activity", map[string]any{"id": "choc", "amount": 5})
	days := f.mustCall(agent("u1"), "get_habit", map[string]any{"id": "salad"})["days"].([]habits.DayOut)
	if len(days) == 0 || days[0].Date != "2026-10-12" || len(days[0].Activities) != 1 {
		t.Fatalf("days = %+v", days)
	}
	a := days[0].Activities[0]
	if a.ID != "fish" || a.Amount != 150 || a.Untrusted == nil || a.Untrusted.Title != "Fish" || a.Untrusted.Unit != "g" || a.Untrusted.Note != "salmon" {
		t.Fatalf("activity = %+v %+v", a, a.Untrusted)
	}
	// Skipped is no check-in to log inside.
	f.task("u1", "gym", "Gym", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "gym", "date": "2026-10-12", "state": "skipped"})
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"id": "fish", "habit": "gym"}); toolCode(err) != "invalid_input" {
		t.Fatalf("skipped day = %v", err)
	}
}

// PR 218 review: an ended habit's last check-in still takes activities, and a day
// whose check-in became skipped still lists the ones it holds.
func TestCheckInActivitiesOfEndedAndChangedDays(t *testing.T) {
	f := activityFixture(t)
	f.task("u1", "salad", "Salad bar", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.task("u1", "fish", "Fish", map[string]any{"habit": true, "habit_activity": true, "habit_unit": "g", "habit_step": 100, "position": 4})
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "salad", "date": "2026-10-12", "state": "done"})
	f.put("u1", "task", "salad", map[string]any{"completed_at": 5})
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"id": "fish", "amount": 150, "habit": "salad"}); err != nil {
		t.Fatalf("ended habit's check-in: %v", err)
	}
	f.put("u1", "task", "salad", map[string]any{"completed_at": nil})
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "salad", "date": "2026-10-12", "state": "failed"})
	days := f.mustCall(agent("u1"), "get_habit", map[string]any{"id": "salad"})["days"].([]habits.DayOut)
	if len(days) == 0 || days[0].Date != "2026-10-12" || days[0].State != habits.Failed || len(days[0].Activities) != 1 || days[0].Activities[0].ID != "fish" {
		t.Fatalf("skipped day = %+v", days)
	}
}

// PR 218 review: a tied log of an activity kept away from assistants stays out of
// get_habit, and a plain recurring task is no habit to log inside.
func TestCheckInActivitiesKeptAwayAndNotHabits(t *testing.T) {
	f := activityFixture(t)
	f.reg.exclusions = NewExclusions(f.sync.DB())
	f.task("u1", "salad", "Salad bar", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.task("u1", "fish", "Fish", map[string]any{"habit": true, "habit_activity": true, "habit_unit": "g", "habit_step": 100, "position": 4})
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "salad", "date": "2026-10-12", "state": "done"})
	f.mustCall(agent("u1"), "log_activity", map[string]any{"id": "fish", "amount": 150, "habit": "salad"})
	f.put("u1", "project", "private", map[string]any{"name": "Private", "created_at": 1})
	f.put("u1", "task", "fish", map[string]any{"project_id": "private"})
	if err := f.reg.exclusions.Set(t.Context(), "u1", "private", true, nil); err != nil {
		t.Fatal(err)
	}
	days := f.mustCall(agent("u1"), "get_habit", map[string]any{"id": "salad"})["days"].([]habits.DayOut)
	if len(days) == 0 || len(days[0].Activities) != 0 {
		t.Fatalf("kept-away activity listed: %+v", days)
	}
	f.task("u1", "bins", "Put the bins out", map[string]any{"recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.mustCall(agent("u1"), "complete_tasks", map[string]any{"ids": []string{"bins"}})
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"id": "choc", "amount": 5, "habit": "bins"}); toolCode(err) != "not_a_habit" {
		t.Fatalf("recurring task as habit: %v", err)
	}
}

// PR 218 review: a finite habit's last check-in completes the series itself, with no
// record; an activity goes inside it and get_habit lists it on that day.
func TestCheckInActivitiesOnAFiniteHabitsLastDay(t *testing.T) {
	f := activityFixture(t)
	f.task("u1", "course", "Course", map[string]any{"habit": true, "recurrence": "every day until 2026-10-12", "due": map[string]any{"date": "2026-10-12"}})
	f.task("u1", "fish", "Fish", map[string]any{"habit": true, "habit_activity": true, "habit_unit": "g", "habit_step": 100, "position": 4})
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "course", "date": "2026-10-12", "state": "done"})
	if c := f.get("u1", "course"); c.Number("completed_at") == 0 {
		t.Fatalf("the series did not end: %v", c)
	}
	out := f.mustCall(agent("u1"), "log_activity", map[string]any{"id": "fish", "amount": 150, "habit": "course"})
	if r := out["results"].([]map[string]any); r[0]["checkin_id"] != "course" {
		t.Fatalf("log_activity = %v", out)
	}
	logs := f.mustCall(agent("u1"), "list_activity_logs", map[string]any{"id": "fish", "from": "2026-10-12", "to": "2026-10-12"})["logs"].([]map[string]any)
	tally := f.row("u1", "habit_tally", logs[0]["id"].(string))
	if tally.String("checkin_id") != "course" {
		t.Fatalf("checkin_id = %q", tally.String("checkin_id"))
	}
	// get_habit answers for the ended habit, its last day holding the activity (PR 218 review).
	days := f.mustCall(agent("u1"), "get_habit", map[string]any{"id": "course", "from": "2026-10-12", "to": "2026-10-12"})["days"].([]habits.DayOut)
	if len(days) != 1 || len(days[0].Activities) != 1 || days[0].Activities[0].ID != "fish" {
		t.Fatalf("days = %+v", days)
	}
}
