package agenttools

import (
	"context"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Stats, measures, activities and logs for assistants (OpenSpec change mcp-tracking-writes).

func (f *fixture) row(uid, entity, id string) opsync.Entity {
	f.t.Helper()
	e, err := f.sync.Get(context.Background(), uid, entity, id)
	if err != nil {
		f.t.Fatal(err)
	}
	return e
}

func TestCreateAndUpdateEveryStatKind(t *testing.T) {
	f := effectFixture(t)
	effort := resultID(f.mustCall(agent("u1"), "create_stat", map[string]any{"title": "Energy", "kind": "effort", "baseline": 140, "lasts": "days", "color": "#2563EB"}))
	if s := f.row("u1", "stat", effort); s.String("kind") != "effort" || s.Number("baseline") != 100 || s.String("lasts") != "days" || s.String("color") != "#2563eb" {
		t.Fatalf("effort = %v", s)
	}
	measured := resultID(f.mustCall(agent("u1"), "create_stat", map[string]any{"title": "Weight", "kind": "measured", "measure_id": "weight", "zero": 95, "hundred": 80}))
	if s := f.row("u1", "stat", measured); s.String("measure_id") != "weight" || s.String("read") != "estimate" || s.String("fade") != "normal" || s.Number("band_good") != 75 {
		t.Fatalf("measured = %v", s)
	}
	f.mustCall(agent("u1"), "update_stat", map[string]any{"id": measured, "read": "average", "bands": []float64{20, 40, 60, 90}, "icon": nil})
	if s := f.row("u1", "stat", measured); s.String("read") != "average" || s.Number("band_bad") != 20 || s.Number("band_excellent") != 90 {
		t.Fatalf("updated = %v", s)
	}
	f.mustCall(agent("u1"), "update_stat", map[string]any{"id": effort, "baseline": 30, "lasts": "months"})
	if s := f.row("u1", "stat", effort); s.Number("baseline") != 30 || s.String("lasts") != "months" {
		t.Fatalf("effort updated = %v", s)
	}
	bad := []map[string]any{
		{"id": measured, "bands": []float64{50, 40, 60, 90}},
		// PR 209 review: a null band is not a zero.
		{"id": measured, "bands": []any{nil, 25, 50, 75}},
		{"id": measured, "fade": "sometimes"},
		{"id": measured, "zero": 80},
		{"id": measured, "measure_id": "nope"},
		{"id": effort, "lasts": "years"},
		{"id": effort, "measure_id": "weight"},
	}
	for _, a := range bad {
		if _, err := f.call(agent("u1"), "update_stat", a); !isArgErr(err) {
			t.Fatalf("%v: want invalid input, got %v", a, err)
		}
	}
	f.mustCall(agent("u1"), "trash_stat", map[string]any{"id": effort})
	if !f.row("u1", "stat", effort).Deleted() {
		t.Fatal("not trashed")
	}
	if _, err := f.call(agent("u1"), "trash_stat", map[string]any{"id": effort}); toolCode(err) != "not_found" {
		t.Fatalf("trashed twice: %v", err)
	}
}

func TestMeasureAndReadingEdits(t *testing.T) {
	f := effectFixture(t)
	f.mustCall(agent("u1"), "update_measure", map[string]any{"id": "weight", "title": "Body weight", "places": 2, "direction": "down"})
	if m := f.row("u1", "measure", "weight"); m.String("title") != "Body weight" || m.Number("places") != 2 || m.String("direction") != "down" || m.String("kind") != "read" {
		t.Fatalf("measure = %v", m)
	}
	if _, err := f.call(agent("u1"), "update_measure", map[string]any{"id": "weight", "kind": "counted"}); !isArgErr(err) {
		t.Fatalf("kind changed: %v", err)
	}
	reading := resultID(f.mustCall(agent("u1"), "record_measure", map[string]any{"id": "weight", "value": "82.4", "date": "2026-10-11"}))
	f.mustCall(agent("u1"), "update_measure_reading", map[string]any{"id": reading, "value": "81.9", "note": "after the run"})
	if e := f.row("u1", "goal_metric_entry", reading); e.Number("value") != 81.9 || e.String("note") != "after the run" || e.String("date") != "2026-10-11" {
		t.Fatalf("reading = %v", e)
	}
	if _, err := f.call(agent("u1"), "update_measure_reading", map[string]any{"id": reading, "date": "2099-01-01"}); toolCode(err) != "invalid_input" {
		t.Fatalf("future date: %v", err)
	}
	f.mustCall(agent("u1"), "remove_measure_reading", map[string]any{"id": reading})
	if !f.row("u1", "goal_metric_entry", reading).Deleted() {
		t.Fatal("reading not removed")
	}
	f.put("u1", "measure", "auto", map[string]any{"title": "Inbox", "kind": "automatic", "auto_source": "inbox", "created_at": 1})
	f.put("u1", "goal_metric_entry", "a1", map[string]any{"goal_id": "", "measure_id": "auto", "date": "2026-10-11", "value": 3, "created_at": 1})
	if _, err := f.call(agent("u1"), "remove_measure_reading", map[string]any{"id": "a1"}); toolCode(err) != "invalid_input" {
		t.Fatalf("automatic reading removed: %v", err)
	}
	if _, err := f.call(agent("u2"), "update_measure_reading", map[string]any{"id": "a1", "value": 1}); toolCode(err) != "not_found" {
		t.Fatalf("u2 reached u1's reading: %v", err)
	}
	// PR 209 review: a reading logged on a goal, with or without its measure, is corrected like any other.
	f.put("u1", "goal", "lose", map[string]any{"title": "Lose weight", "metric_measure_id": "weight", "start_date": "2026-10-01", "target_date": "2026-12-31", "created_at": 1})
	f.put("u1", "goal_metric_entry", "viaGoal", map[string]any{"goal_id": "lose", "date": "2026-10-09", "value": 83, "created_at": 1})
	f.put("u1", "goal_metric_entry", "both", map[string]any{"goal_id": "lose", "measure_id": "weight", "date": "2026-10-08", "value": 84, "created_at": 1})
	f.mustCall(agent("u1"), "update_measure_reading", map[string]any{"id": "viaGoal", "value": 82.8})
	if f.row("u1", "goal_metric_entry", "viaGoal").Number("value") != 82.8 {
		t.Fatal("goal reading not corrected")
	}
	f.mustCall(agent("u1"), "remove_measure_reading", map[string]any{"id": "both"})
	if !f.row("u1", "goal_metric_entry", "both").Deleted() {
		t.Fatal("goal reading not removed")
	}
	f.mustCall(agent("u1"), "trash_measure", map[string]any{"id": "spend"})
	if !f.row("u1", "measure", "spend").Deleted() {
		t.Fatal("measure not trashed")
	}
}

func TestActivityLogsOneByOne(t *testing.T) {
	f := effectFixture(t)
	f.mustCall(agent("u1"), "log_activity", map[string]any{"id": "choc", "amount": 30, "date": "2026-10-12", "note": "after lunch"})
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"id": "choc", "set_total": 10, "note": "x"}); !isArgErr(err) {
		t.Fatalf("note with set_total: %v", err)
	}
	out := f.mustCall(agent("u1"), "list_activity_logs", map[string]any{"id": "choc", "from": "2026-10-01", "to": "2026-10-12"})
	logs := out["logs"].([]map[string]any)
	if len(logs) != 2 {
		t.Fatalf("logs = %v", logs)
	}
	var noted map[string]any
	for _, l := range logs {
		if untrusted(l)["note"] == "after lunch" {
			noted = l
		}
	}
	if noted == nil || noted["amount"] != 30.0 {
		t.Fatalf("noted log = %v", logs)
	}
	id := noted["id"].(string)
	f.mustCall(agent("u1"), "update_activity_log", map[string]any{"id": id, "amount": 45, "note": "a big bar"})
	if x := f.row("u1", "habit_tally", id); x.Number("count") != 45 || x.String("note") != "a big bar" || x.Number("log_revision") <= 0 {
		t.Fatalf("log = %v", x)
	}
	if _, err := f.call(agent("u1"), "update_activity_log", map[string]any{"id": id, "amount": 0}); !isArgErr(err) {
		t.Fatalf("zero amount: %v", err)
	}
	f.mustCall(agent("u1"), "remove_activity_log", map[string]any{"id": id})
	if !f.row("u1", "habit_tally", id).Deleted() {
		t.Fatal("log not removed")
	}
	if _, err := f.call(agent("u1"), "remove_activity_log", map[string]any{"id": id}); toolCode(err) != "not_found" {
		t.Fatalf("removed twice: %v", err)
	}
	old := habits.TallyID("choc", "2026-10-12", "phone")
	if _, err := f.call(agent("u2"), "remove_activity_log", map[string]any{"id": old}); toolCode(err) != "not_found" {
		t.Fatalf("u2 reached u1's log: %v", err)
	}
}

func TestTrashActivityStopsItsTimer(t *testing.T) {
	f := effectFixture(t)
	f.put("u1", "time_entry", "run", map[string]any{"task_id": "chores", "user_id": "u1", "started_at": 1000, "ended_at": nil})
	out := f.mustCall(agent("u1"), "trash_activity", map[string]any{"id": "chores"})
	if !f.get("u1", "chores").Deleted() {
		t.Fatal("activity not trashed")
	}
	if e := f.row("u1", "time_entry", "run"); e["ended_at"] == nil || opsync.IsNull(e["ended_at"]) {
		t.Fatalf("timer still runs: %v", e)
	}
	// PR 209 review: Undo brings the activity back and leaves its timer stopped.
	f.mustCall(agent("u1"), "undo_write", map[string]any{"write_id": out["write_id"], "confirm": true})
	if f.get("u1", "chores").Deleted() {
		t.Fatal("undo left the activity in the Trash")
	}
	if e := f.row("u1", "time_entry", "run"); e["ended_at"] == nil || opsync.IsNull(e["ended_at"]) {
		t.Fatalf("undo restarted the timer: %v", e)
	}
	if _, err := f.call(agent("u1"), "trash_activity", map[string]any{"id": "call"}); toolCode(err) != "not_found" {
		t.Fatalf("a plain task trashed as an activity: %v", err)
	}
}

func resultID(out map[string]any) string { return out["results"].([]map[string]any)[0]["id"].(string) }

// PR 209 review: log_activity takes a chosen log id, so a note can be sealed for that log; a taken id is a conflict.
func TestLogActivityChosenID(t *testing.T) {
	f := effectFixture(t)
	const lid = "0b6f1e2a-3c4d-4e5f-8a9b-0c1d2e3f4a5b"
	f.mustCall(agent("u1"), "log_activity", map[string]any{"id": "takeaway", "amount": 1, "note": "pizza", "log_id": lid})
	if e := f.row("u1", "habit_tally", lid); e.String("series_id") != "takeaway" || e.String("note") != "pizza" {
		t.Fatalf("log = %v", e)
	}
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"id": "takeaway", "amount": 1, "log_id": lid}); toolCode(err) != "conflict" {
		t.Fatalf("taken id: %v", err)
	}
	if _, err := f.call(agent("u1"), "log_activity", map[string]any{"id": "takeaway", "amount": 1, "log_id": "nope"}); !isArgErr(err) {
		t.Fatalf("bad id: %v", err)
	}
}

// PR 209 review: correcting and removing a log read its revision and write the next one, so they plan under the tally lock.
func TestActivityLogEditsHoldTheTallyLock(t *testing.T) {
	for _, name := range []string{"update_activity_log", "remove_activity_log", "log_activity"} {
		if !tallyTools[name] {
			t.Errorf("%s does not hold the tally lock", name)
		}
	}
}
