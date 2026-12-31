package habits

import (
	"errors"
	"maps"
	"strings"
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

// activities 3.3: the Go log plan matches the web's: one serving, two devices
// summed, totals never below zero, zero and future days refused, and names.
func TestPlanActivityLog(t *testing.T) {
	const today = "2026-12-15"
	choc := opsync.Entity{
		"id": opsync.JSONOf("choc"), "title": opsync.JSONOf("Chocolate"), "habit": opsync.JSONOf(true), "habit_activity": opsync.JSONOf(true),
		"habit_step": opsync.JSONOf(20.0), "completed_at": opsync.JSONOf(nil), "deleted_at": opsync.JSONOf(nil), "series_id": opsync.JSONOf(nil),
	}
	apply := func(rows []opsync.Entity, ws []Write) []opsync.Entity {
		for _, w := range ws {
			found := false
			for _, r := range rows {
				if r.String("id") == w.ID {
					maps.Copy(r, w.Patch)
					found = true
				}
			}
			if !found {
				r := opsync.Entity{"id": opsync.JSONOf(w.ID)}
				maps.Copy(r, w.Patch)
				rows = append(rows, r)
			}
		}
		return rows
	}
	phone, sum, err := PlanActivityLog("choc", choc, nil, today, Serving(choc), nil, "phone", 1, today)
	if err != nil || sum != 20 || !phone[0].Create {
		t.Fatalf("one serving: %v %v %+v", sum, err, phone)
	}
	laptop, _, _ := PlanActivityLog("choc", choc, nil, today, 45, nil, "laptop", 1, today)
	rows := apply(apply(nil, phone), laptop)
	if got := ActivityTotals("choc", rows)[today]; got != 65 {
		t.Fatalf("two devices: %v", got)
	}
	ten := 10.0
	ws, sum, _ := PlanActivityLog("choc", choc, rows, today, 0, &ten, "phone", 2, today)
	if sum != 45 || opsync.NumberOf(ws[0].Patch["count"]) != 0 {
		t.Fatalf("exact below the others: %v %+v", sum, ws)
	}
	late := maps.Clone(rows[0])
	late["id"], late["log_origin"], late["log_revision"] = opsync.JSONOf("late"), rows[0]["id"], opsync.JSONOf(1)
	late["date"] = opsync.JSONOf("2026-12-14")
	corrected := OriginalTallies(append(apply(rows, ws), late))
	if totals := ActivityTotals("choc", corrected); totals["2026-12-14"] != 0 || totals[today] != 45 {
		t.Fatalf("delayed move overrode corrected total: %v", totals)
	}
	if _, _, err := PlanActivityLog("choc", choc, nil, today, 0, nil, "phone", 1, today); !errors.Is(err, ErrBadAmount) {
		t.Fatalf("zero: %v", err)
	}
	if _, _, err := PlanActivityLog("choc", choc, nil, "2026-12-16", 5, nil, "phone", 1, today); !errors.Is(err, ErrFuture) {
		t.Fatalf("future: %v", err)
	}
	chores := opsync.Entity{"id": opsync.JSONOf("chores"), "title": opsync.JSONOf("Chores"), "habit": opsync.JSONOf(true), "habit_activity": opsync.JSONOf(true)}
	all := []opsync.Entity{choc, chores}
	if m, _, ok := MatchActivity("choc", all); !ok || m.String("id") != "choc" {
		t.Fatalf("choc: %v", m)
	}
	if _, names, ok := MatchActivity("ch", all); ok || strings.Join(names, ",") != "Chocolate,Chores" {
		t.Fatalf("ch: %v", names)
	}
	if _, names, ok := MatchActivity("gym", all); ok || names != nil {
		t.Fatalf("gym: %v", names)
	}
}
