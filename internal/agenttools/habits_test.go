package agenttools

import (
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The habit tools (OpenSpec change habits-assistant, mcp-server "Habit
// tools"). The fixture's today is 2026-10-12.

// habitFixture holds Run (every day, due today) done on the 8th, 10th (with a
// note) and 11th, missed on the 9th, and Read (every day, new today).
func habitFixture(t *testing.T) *fixture {
	f := newFixture(t)
	f.task("u1", "run", "Run", map[string]any{"recurrence": "every day", "habit": true, "due": map[string]any{"date": "2026-10-12"}, "habit_tiny": "Shoes on"})
	for _, d := range []string{"2026-10-08", "2026-10-10", "2026-10-11"} {
		fields := map[string]any{"series_id": "run", "occurrence_date": d, "due": map[string]any{"date": d}, "completed_at": 1, "title": "Run"}
		if d == "2026-10-10" {
			fields["description"] = "5k, knee sore"
		}
		f.task("u1", opsync.OccurrenceID("run", d), "Run", fields)
	}
	f.task("u1", "read", "Read", map[string]any{"recurrence": "every day", "habit": true, "due": map[string]any{"date": "2026-10-12"}})
	f.task("u1", "plain", "Water plants", map[string]any{"recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	return f
}

func TestHowIsRunningGoing(t *testing.T) {
	f := habitFixture(t)
	out := f.mustCall(agent("u1"), "get_habit", map[string]any{"id": "run"})
	h := out["habit"].(habits.Habit)
	tasks, _ := f.sync.List(t.Context(), "u1", "task", false)
	want := habits.Compute("run", f.get("u1", "run"), tasks, "2026-10-12")
	if h.Kept != want.Kept || h.Strength != want.Strength || h.Streak != 2 || h.BestStreak != want.Best || h.Untrusted.Title != "Run" || h.Untrusted.Tiny != "Shoes on" {
		t.Fatalf("habit = %+v, want %+v", h, *want)
	}
	days := out["days"].([]habits.DayOut)
	if len(days) != 5 || days[0].Date != "2026-10-12" || days[0].State != habits.Pending || days[2].Untrusted == nil || days[2].Untrusted.Note != "5k, knee sore" || days[3].State != habits.Missed {
		t.Fatalf("days = %+v", days)
	}
	if out["server_time"] == "" || out["_notice"] != Notice {
		t.Fatalf("out = %v", out)
	}
	list := f.mustCall(agent("u1"), "list_habits", nil)["habits"].([]habits.Habit)
	if len(list) != 2 || list[0].ID != "read" || list[1].ID != "run" {
		t.Fatalf("list = %+v", list)
	}
	if _, err := f.call(agent("u1"), "get_habit", map[string]any{"id": "run", "from": "2025-01-01", "to": "2026-10-12"}); !isArgErr(err) {
		t.Fatalf("a range over 400 days = %v", err)
	}
}

func TestLogYesterday(t *testing.T) {
	f := habitFixture(t)
	id := opsync.OccurrenceID("run", "2026-10-09")
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "run", "date": "2026-10-09", "state": "done", "note": "5k"})
	rec := f.get("u1", id)
	if rec == nil || opsync.IsNull(rec["completed_at"]) || opsync.StringOf(rec["description"]) != "5k" || string(rec["skipped"]) == "true" || opsync.StringOf(rec["series_id"]) != "run" {
		t.Fatalf("record = %v", rec)
	}
	if s := f.get("u1", "run"); string(s["due"]) != `{"date":"2026-10-12"}` {
		t.Fatalf("series moved: %s", s["due"])
	}
	// Tiny, then clear: the same record, then a tombstone.
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "run", "date": "2026-10-09", "state": "tiny"})
	if rec := f.get("u1", id); string(rec["tiny"]) != "true" || opsync.StringOf(rec["description"]) != "5k" {
		t.Fatalf("tiny record = %v", rec)
	}
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "run", "date": "2026-10-09", "state": "clear"})
	if rec := f.get("u1", id); rec != nil && !rec.Deleted() {
		t.Fatalf("cleared record = %v", rec)
	}
	// A new habit has no history before today: yesterday reads as blank.
	if _, err := f.call(agent("u1"), "log_habit", map[string]any{"id": "read", "date": "2026-10-11", "state": "done"}); toolCode(err) != "invalid_input" {
		t.Fatalf("before the first day = %v", err)
	}
}

// An overdue habit's own day and the days after it are logged as the app sets them
// (OpenSpec change overdue-habit-past-days): a later day writes its record alone, and
// the habit's own day moves it to its next day without a record, never past today.
func TestLogAnOverdueHabitsDays(t *testing.T) {
	f := habitFixture(t)
	f.task("u1", "stretch", "Stretch", map[string]any{"recurrence": "every day", "habit": true, "due": map[string]any{"date": "2026-10-10"}})
	f.task("u1", opsync.OccurrenceID("stretch", "2026-10-09"), "Stretch", map[string]any{"series_id": "stretch", "occurrence_date": "2026-10-09", "due": map[string]any{"date": "2026-10-09"}, "completed_at": 1, "title": "Stretch"})
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "stretch", "date": "2026-10-11", "state": "done"})
	if rec := f.get("u1", opsync.OccurrenceID("stretch", "2026-10-11")); rec == nil || opsync.IsNull(rec["completed_at"]) {
		t.Fatalf("yesterday = %v", rec)
	}
	if s := f.get("u1", "stretch"); string(s["due"]) != `{"date":"2026-10-10"}` {
		t.Fatalf("a later day moved the habit: %s", s["due"])
	}
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "stretch", "date": "2026-10-10", "state": "skipped"})
	if rec := f.get("u1", opsync.OccurrenceID("stretch", "2026-10-10")); rec == nil || string(rec["skipped"]) != "true" {
		t.Fatalf("its own day = %v", rec)
	}
	if s := f.get("u1", "stretch"); string(s["due"]) != `{"date":"2026-10-12"}` {
		t.Fatalf("series due = %s, want today", s["due"])
	}
	if rec := f.get("u1", opsync.OccurrenceID("stretch", "2026-10-12")); rec != nil {
		t.Fatalf("today was recorded: %v", rec)
	}
}

func TestSkipToday(t *testing.T) {
	f := habitFixture(t)
	out := f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "read", "state": "skipped"})
	if out["changed"] != 1 {
		t.Fatalf("out = %v", out)
	}
	rec := f.get("u1", opsync.OccurrenceID("read", "2026-10-12"))
	if rec == nil || string(rec["skipped"]) != "true" || opsync.IsNull(rec["completed_at"]) {
		t.Fatalf("record = %v", rec)
	}
	if s := f.get("u1", "read"); string(s["due"]) != `{"date":"2026-10-13"}` {
		t.Fatalf("series due = %s", s["due"])
	}
	// The same day logged done afterwards writes the record in place.
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "read", "state": "done", "note": "after all"})
	if rec := f.get("u1", opsync.OccurrenceID("read", "2026-10-12")); string(rec["skipped"]) != "false" || opsync.StringOf(rec["description"]) != "after all" {
		t.Fatalf("record = %v", rec)
	}
	if s := f.get("u1", "read"); string(s["due"]) != `{"date":"2026-10-13"}` {
		t.Fatalf("series moved twice: %s", s["due"])
	}
}

// habit-failed: failing today moves the habit on like a skip, a past day takes the mark
// in place, and done afterwards clears it.
func TestFailHabit(t *testing.T) {
	f := habitFixture(t)
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "read", "state": "failed"})
	today := opsync.OccurrenceID("read", "2026-10-12")
	if rec := f.get("u1", today); rec == nil || string(rec["skipped"]) != "true" || string(rec["failed"]) != "true" || opsync.IsNull(rec["completed_at"]) {
		t.Fatalf("today's record = %v", rec)
	}
	if s := f.get("u1", "read"); string(s["due"]) != `{"date":"2026-10-13"}` {
		t.Fatalf("series due = %s", s["due"])
	}
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "read", "state": "done"})
	if rec := f.get("u1", today); string(rec["skipped"]) != "false" || string(rec["failed"]) != "false" {
		t.Fatalf("done after failed = %v", rec)
	}
	past := opsync.OccurrenceID("run", "2026-10-09")
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "run", "date": "2026-10-09", "state": "failed"})
	if rec := f.get("u1", past); rec == nil || string(rec["skipped"]) != "true" || string(rec["failed"]) != "true" {
		t.Fatalf("past record = %v", rec)
	}
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "run", "date": "2026-10-09", "state": "skipped"})
	if rec := f.get("u1", past); string(rec["skipped"]) != "true" || string(rec["failed"]) != "false" {
		t.Fatalf("skipped after failed = %v", rec)
	}
}

func TestLogHabitRefusals(t *testing.T) {
	f := habitFixture(t)
	before := f.opsOn("task")
	_, err := f.call(agent("u1"), "log_habit", map[string]any{"id": "read", "date": "2026-10-13", "state": "done"})
	if toolCode(err) != "invalid_input" || !strings.Contains(err.Error(), "date") {
		t.Fatalf("a future day = %v", err)
	}
	if _, err := f.call(agent("u1"), "log_habit", map[string]any{"id": "plain", "state": "done"}); toolCode(err) != "not_a_habit" {
		t.Fatalf("a plain task = %v", err)
	}
	if _, err := f.call(agent("u1"), "log_habit", map[string]any{"id": "read", "state": "maybe"}); !isArgErr(err) {
		t.Fatalf("a bad state = %v", err)
	}
	if _, err := f.call(agent("u1"), "log_habit", map[string]any{"id": "nope", "state": "done"}); toolCode(err) != "not_found" {
		t.Fatalf("an unknown id = %v", err)
	}
	// Before the habit's first day (its first record or the current one).
	if _, err := f.call(agent("u1"), "log_habit", map[string]any{"id": "run", "date": "2026-09-01", "state": "done"}); toolCode(err) != "invalid_input" {
		t.Fatalf("before the first day = %v", err)
	}
	off := agent("u1")
	off.UserAllowsWrites = false
	read := Caller{UserID: "u1", Scope: "read", OwnerAllowsWrites: true, UserAllowsWrites: true}
	for _, c := range []Caller{off, read} {
		if _, err := f.call(c, "log_habit", map[string]any{"id": "read", "state": "done"}); err == nil {
			t.Fatalf("%+v logged a habit", c)
		}
		for _, d := range f.reg.Definitions(c) {
			if d.Name == "log_habit" {
				t.Fatalf("%+v lists log_habit", c)
			}
		}
	}
	if got := f.opsOn("task"); got != before {
		t.Fatalf("ops %d → %d", before, got)
	}
	names := map[string]Kind{}
	for _, d := range f.reg.Definitions(read) {
		names[d.Name] = d.Kind
	}
	if names["list_habits"] != KindRead || names["get_habit"] != KindRead {
		t.Fatalf("read token tools = %v", names)
	}
}

// A tool's log and a device's tick of the same day converge on one record.
func TestLogHabitConvergesWithDevice(t *testing.T) {
	f := habitFixture(t)
	id := opsync.OccurrenceID("read", "2026-10-11")
	f.task("u1", id, "Read", map[string]any{"series_id": "read", "occurrence_date": "2026-10-11", "due": map[string]any{"date": "2026-10-11"}, "completed_at": 5, "skipped": true})
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "read", "date": "2026-10-11", "state": "done"})
	tasks, _ := f.sync.List(t.Context(), "u1", "task", false)
	n := 0
	for _, x := range tasks {
		if opsync.IsRecordOf("read", x) && opsync.RecordDate(x) == "2026-10-11" {
			n++
			if string(x["skipped"]) != "false" {
				t.Fatalf("record = %v", x)
			}
		}
	}
	if n != 1 {
		t.Fatalf("%d records of the day", n)
	}
}

func TestHabitStartDateConfirmsExistingLog(t *testing.T) {
	f := habitFixture(t)
	c := agent("u1")
	f.task("u1", "veg", "Vegetables", map[string]any{"habit": true, "habit_activity": true})
	f.put("u1", "stat", "rate", map[string]any{"kind": "measured", "title": "Rate", "activity_id": "veg", "confirmation_habit_id": "read", "window_days": 14, "zero": 0, "hundred": 4})
	f.mustCall(c, "log_activity", map[string]any{"id": "veg", "date": "2026-10-11", "amount": 2})
	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "read", "habit_start_date": "2026-10-11"}}})
	for _, step := range []struct {
		state string
		level any
	}{{"", nil}, {"tiny", nil}, {"done", 50.0}, {"clear", nil}, {"done", 50.0}} {
		if step.state != "" {
			f.mustCall(c, "log_habit", map[string]any{"id": "read", "date": "2026-10-11", "state": step.state})
		}
		got := f.mustCall(c, "stat_summary", map[string]any{"id": "rate"})
		if got["level"] != step.level {
			t.Fatalf("after %q: %v", step.state, got)
		}
	}
}

func TestHabitStartDateTools(t *testing.T) {
	f := habitFixture(t)
	c := agent("u1")
	out := f.mustCall(c, "create_tasks", map[string]any{"items": []any{map[string]any{
		"title": "Journal", "habit": true, "recurrence": "every day", "habit_start_date": "2026-10-11",
	}}})
	id := out["results"].([]map[string]any)[0]["id"].(string)
	f.mustCall(c, "log_habit", map[string]any{"id": id, "date": "2026-10-11", "state": "done"})
	h := f.mustCall(c, "get_habit", map[string]any{"id": id})["habit"].(habits.Habit)
	if h.Current == nil || *h.Current != "2026-10-12" || h.Kept != 1 {
		t.Fatalf("backfill moved the schedule or lost the record: %+v", h)
	}
	for _, start := range []any{"2026-10-09", nil} {
		f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": id, "habit_start_date": start}}})
		if got := f.get("u1", id); got.String("habit_start_date") != opsync.StringOf(raw(start)) {
			t.Fatalf("start = %s, want %v", got["habit_start_date"], start)
		}
	}
}

func TestHabitStartDateSplit(t *testing.T) {
	f := habitFixture(t)
	next := opsync.PieceID("read", "2026-10-12")
	f.task("u1", next, "Next", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]string{"date": "2026-10-12"},
		"split_from": map[string]string{"series": "read", "date": "2026-10-12"}})
	change := map[string]any{"id": next, "title": "Edited", "habit_start_date": "2026-10-09"}
	update := map[string]any{"updates": []any{change}}
	f.mustCall(agent("u1"), "update_tasks", update)
	if f.get("u1", "read").String("habit_start_date") != "2026-10-09" || !opsync.IsNull(f.get("u1", next)["habit_start_date"]) {
		t.Fatal("history start must belong to the original series only")
	}
	f.task("u1", "read", "Read", map[string]any{"deleted_at": 123})
	change["title"] = "Should not save"
	if _, err := f.call(agent("u1"), "update_tasks", update); err == nil || f.get("u1", next).String("title") != "Edited" {
		t.Fatalf("unavailable original allowed a partial update: %v", err)
	}
}

func TestHabitStartDateRefusals(t *testing.T) {
	f := habitFixture(t)
	for _, date := range []string{"2026-02-30", "2026-10-13"} {
		_, err := f.call(agent("u1"), "update_tasks", map[string]any{"updates": []any{map[string]any{
			"id": "read", "title": "Changed", "habit_start_date": date,
		}}})
		if !isArgErr(err) || f.get("u1", "read").String("title") != "Read" {
			t.Fatalf("invalid start %s: %v", date, err)
		}
	}
}

func TestHabitFieldsInWrites(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	out := f.mustCall(c, "create_tasks", map[string]any{"items": []any{map[string]any{"title": "Read", "recurrence": "every day", "habit": true, "habit_tiny": "One page", "habit_anchor": "After dinner", "day_part": "evening"}}})
	id := out["results"].([]map[string]any)[0]["id"].(string)
	got := f.get("u1", id)
	if string(got["habit"]) != "true" || opsync.StringOf(got["habit_tiny"]) != "One page" || opsync.StringOf(got["habit_anchor"]) != "After dinner" || string(got["due"]) != `{"date":"2026-10-12"}` {
		t.Fatalf("habit = %v", got)
	}
	if _, err := f.call(c, "create_tasks", map[string]any{"items": []any{map[string]any{"title": "Read", "habit": true}}}); !isArgErr(err) {
		t.Fatalf("a habit without a rule = %v", err)
	}
	f.task("u1", "t1", "Stretch", map[string]any{"recurrence": "every mon, wed"})
	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "t1", "habit": true, "habit_tiny": "One stretch"}}})
	if got := f.get("u1", "t1"); string(got["habit"]) != "true" || string(got["due"]) != `{"date":"2026-10-12"}` {
		t.Fatalf("made habit = %v", got)
	}
}

func TestEncryptedHabit(t *testing.T) {
	f := newFixture(t)
	env := "enc:v1:" + strings.Repeat("A", 40)
	f.task("u1", "h", env, map[string]any{"recurrence": "every day", "habit": true, "due": map[string]any{"date": "2026-10-12"}})
	f.task("u1", opsync.OccurrenceID("h", "2026-10-11"), env, map[string]any{"series_id": "h", "occurrence_date": "2026-10-11", "due": map[string]any{"date": "2026-10-11"}, "completed_at": 1, "description": env})
	c := agent("u1")
	c.Encrypted = true
	out := f.mustCall(c, "get_habit", map[string]any{"id": "h"})
	raw, _ := json.Marshal(out)
	if strings.Contains(string(raw), "enc:v1:") {
		t.Fatalf("ciphertext in %s", raw)
	}
	h := out["habit"].(habits.Habit)
	days := out["days"].([]habits.DayOut)
	if h.Untrusted.Title != habits.Encrypted || h.Streak != 1 || days[1].State != habits.Done || days[1].Untrusted.Note != habits.Encrypted {
		t.Fatalf("habit = %+v days = %+v", h, days)
	}
}

// Targets and amounts in create_tasks, update_tasks and log_habit (OpenSpec
// change habit-targets, tasks 4.1, 4.2).
func TestHabitTargetsAndAmounts(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	out := f.mustCall(c, "create_tasks", map[string]any{"items": []any{
		map[string]any{"title": "Gym", "recurrence": "every mon", "habit": true, "habit_target": 3, "habit_period": "week"},
		map[string]any{"title": "Water", "recurrence": "every day", "habit": true, "habit_amount": 8, "habit_unit": "glasses"},
	}})
	res := out["results"].([]map[string]any)
	gym, water := res[0]["id"].(string), res[1]["id"].(string)
	if g := f.get("u1", gym); string(g["habit_target"]) != "3" || opsync.StringOf(g["habit_period"]) != "week" || opsync.StringOf(g["recurrence"]) != "every day" {
		t.Fatalf("gym = %v", g)
	}
	if _, err := f.call(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": gym, "habit_target": 4}}}); !isArgErr(err) {
		t.Fatalf("a target without its period = %v", err)
	}
	// Two log_habit amounts add to the agent's own tally; the day is partial.
	for range 2 {
		f.mustCall(c, "log_habit", map[string]any{"id": water, "amount": 3})
	}
	h := f.mustCall(c, "get_habit", map[string]any{"id": water})
	if hb := h["habit"].(habits.Habit); hb.Amount != 8 || hb.TodayAmount == nil || *hb.TodayAmount != 6 || hb.Untrusted.Unit != "glasses" {
		t.Fatalf("water = %+v", hb)
	}
	if d := h["days"].([]habits.DayOut)[0]; d.State != habits.Partial || d.Amount != 6 {
		t.Fatalf("today = %+v", d)
	}
	tallies, _ := f.sync.List(t.Context(), "u1", "habit_tally", false)
	if len(tallies) != 1 {
		t.Fatalf("tallies = %v", tallies)
	}
	// Amount on a plain habit: invalid_input naming amount.
	if _, err := f.call(c, "log_habit", map[string]any{"id": gym, "amount": 1}); err == nil || !strings.Contains(err.Error(), "amount") {
		t.Fatalf("amount on a target habit = %v", err)
	}
	g := f.mustCall(c, "get_habit", map[string]any{"id": gym})["habit"].(habits.Habit)
	if g.Target != 3 || g.Period != "week" || g.KeptOf != 3 {
		t.Fatalf("gym numbers = %+v", g)
	}
}

// Clear on an amount habit's past day also zeroes that day's tallies, as the
// app's Clear does (web habitLog.ts planPastDay): the day reads from them, so a
// record tombstone alone leaves it done. A day with tallies and no record clears too.
func TestLogHabitClearAmountDay(t *testing.T) {
	f := newFixture(t)
	f.task("u1", "water", "Water", map[string]any{"recurrence": "every day", "habit": true, "habit_amount": 8, "due": map[string]any{"date": "2026-10-12"}})
	rec := opsync.OccurrenceID("water", "2026-10-10")
	f.task("u1", rec, "Water", map[string]any{"series_id": "water", "occurrence_date": "2026-10-10", "due": map[string]any{"date": "2026-10-10"}, "completed_at": 1})
	tally := func(id, date string, count int) {
		f.put("u1", "habit_tally", id, map[string]any{"series_id": "water", "date": date, "device": "d", "count": count, "created_at": 1, "deleted_at": nil})
	}
	tally("t-record", "2026-10-10", 8)
	tally("t-only", "2026-10-09", 8)
	tally("t-other", "2026-10-08", 8)
	counts := func() map[string]float64 {
		rows, _ := f.sync.List(t.Context(), "u1", "habit_tally", false)
		out := map[string]float64{}
		for _, x := range rows {
			out[x.String("id")] = x.Number("count")
		}
		return out
	}
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "water", "date": "2026-10-10", "state": "clear"})
	if r := f.get("u1", rec); r != nil && !r.Deleted() {
		t.Fatalf("record not cleared: %v", r)
	}
	if c := counts(); c["t-record"] != 0 || c["t-only"] != 8 || c["t-other"] != 8 {
		t.Fatalf("tallies after clearing the 10th = %v", c)
	}
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "water", "date": "2026-10-09", "state": "clear"})
	if c := counts(); c["t-only"] != 0 || c["t-other"] != 8 {
		t.Fatalf("tallies after clearing the 9th = %v", c)
	}
}

// A target habit's series rests on a past day between check-ins: it is never
// late, and once its period's target is met Today leaves it out (#2948).
func TestTargetHabitIsNeverLate(t *testing.T) {
	f := newFixture(t)
	f.clock = time.Date(2026, 10, 15, 10, 0, 0, 0, time.UTC) // a Thursday
	c := agent("u1")
	f.task("u1", "gym", "Gym", map[string]any{"habit": true, "recurrence": "every day", "habit_target": 2, "habit_period": "week",
		"due": map[string]any{"date": "2026-10-13", "time": "11:00"}})
	record := func(date string) {
		f.task("u1", opsync.OccurrenceID("gym", date), "Gym", map[string]any{"series_id": "gym", "occurrence_date": date, "habit": true,
			"due": map[string]any{"date": date}, "completed_at": f.clock.UnixMilli()})
	}
	summary := func() (overdue, today []string) {
		out := f.mustCall(c, "today_summary", map[string]any{"timezone": "UTC"})
		raw, _ := json.Marshal(out)
		var res struct {
			Overdue  []struct{ ID string } `json:"overdue"`
			DueToday []struct {
				ID      string
				Overdue bool
			} `json:"due_today"`
		}
		if err := json.Unmarshal(raw, &res); err != nil {
			t.Fatal(err)
		}
		for _, x := range res.Overdue {
			overdue = append(overdue, x.ID)
		}
		for _, x := range res.DueToday {
			if x.Overdue {
				t.Fatalf("%s reads overdue", x.ID)
			}
			today = append(today, x.ID)
		}
		return
	}
	record("2026-10-12")
	if o, d := summary(); len(o) != 0 || fmt.Sprint(d) != "[gym]" {
		t.Fatalf("one of two: overdue %v, today %v", o, d)
	}
	record("2026-10-15")
	if o, d := summary(); len(o) != 0 || len(d) != 0 {
		t.Fatalf("target met: overdue %v, today %v", o, d)
	}
	// An avoidance habit's due date is its first-day anchor: never late and never in today_summary.
	f.task("u1", "soda", "No soda", map[string]any{"habit": true, "habit_mode": habits.ModeAvoid, "recurrence": "every day",
		"due": map[string]any{"date": "2026-10-10"}})
	if o, d := summary(); len(o) != 0 || len(d) != 0 {
		t.Fatalf("avoid habit: overdue %v, today %v", o, d)
	}
	got := f.mustCall(c, "get_task", map[string]any{"id": "soda", "timezone": "UTC"})
	raw, _ := json.Marshal(got["task"])
	var taskRes struct{ Overdue bool }
	if err := json.Unmarshal(raw, &taskRes); err != nil || taskRes.Overdue {
		t.Fatalf("avoid get_task overdue = %v, err = %v", taskRes.Overdue, err)
	}
}

// A habit not kept yesterday is missed, not late: today_summary lists it under
// due_today and no task reads overdue; an ordinary task still does (#3482).
func TestMissedHabitIsNotLate(t *testing.T) {
	f := newFixture(t)
	f.clock = time.Date(2026, 10, 15, 10, 0, 0, 0, time.UTC)
	c := agent("u1")
	f.task("u1", "water", "Water", map[string]any{"habit": true, "recurrence": "every day", "habit_amount": 8, "habit_step": 1,
		"due": map[string]any{"date": "2026-10-14"}})
	f.task("u1", "read", "Read", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-10-13"}})
	f.task("u1", "bank", "Call the bank", map[string]any{"due": map[string]any{"date": "2026-10-14"}})
	out := f.mustCall(c, "today_summary", map[string]any{"timezone": "UTC"})
	raw, _ := json.Marshal(out)
	var res struct {
		Overdue  []struct{ ID string } `json:"overdue"`
		DueToday []struct {
			ID      string
			Overdue bool
		} `json:"due_today"`
	}
	if err := json.Unmarshal(raw, &res); err != nil {
		t.Fatal(err)
	}
	var overdue, today []string
	for _, x := range res.Overdue {
		overdue = append(overdue, x.ID)
	}
	for _, x := range res.DueToday {
		if x.Overdue {
			t.Fatalf("%s reads overdue", x.ID)
		}
		today = append(today, x.ID)
	}
	sort.Strings(today)
	if fmt.Sprint(overdue) != "[bank]" || fmt.Sprint(today) != "[read water]" {
		t.Fatalf("overdue %v, today %v", overdue, today)
	}
}

// PR 192 review: a habit that ended today once its planned check-in was logged Failed
// (repair completes it) still takes Done for that check-in; one ended before its
// check-in was logged is not an open habit.
func TestLogHabitCorrectsPlannedAfterEnd(t *testing.T) {
	f := habitFixture(t)
	for _, h := range []struct {
		id    string
		ended int
	}{{"swim", 10}, {"row", 3}} {
		f.task("u1", h.id, h.id, map[string]any{"recurrence": "every day until 2026-10-12", "habit": true, "due": map[string]any{"date": "2026-10-13"}, "completed_at": h.ended})
		f.task("u1", opsync.OccurrenceID(h.id, "2026-10-12"), h.id, map[string]any{"series_id": h.id, "occurrence_date": "2026-10-12", "due": map[string]any{"date": "2026-10-12"},
			"completed_at": 5, "skipped": true, "failed": true, "plan_goal_id": "goal-1"})
	}
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "swim", "date": "2026-10-12", "state": "done"})
	if e := f.get("u1", opsync.OccurrenceID("swim", "2026-10-12")); string(e["skipped"]) == "true" {
		t.Fatalf("the check-in is still skipped: %v", e)
	}
	if _, err := f.call(agent("u1"), "log_habit", map[string]any{"id": "row", "date": "2026-10-12", "state": "done"}); toolCode(err) != "not_a_habit" {
		t.Fatalf("a habit ended before its check-in = %v", err)
	}
}

func TestAvoidLogNeverServes(t *testing.T) {
	f := activityFixture(t)
	f.task("u1", "avoid", "Avoid", map[string]any{"habit": true, "habit_mode": "avoid", "recurrence": "every day", "due": map[string]any{"date": "2026-10-10"}})
	f.put("u1", "effect", "link", map[string]any{"source_kind": "habit", "source_id": "avoid", "target_kind": "activity", "target_id": "choc"})
	for _, state := range []string{"failed", "skipped", "slipped", "clear"} {
		f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "avoid", "state": state})
		rows, err := f.sync.List(t.Context(), "u1", "habit_tally", false)
		if err != nil || habits.ActivityTotals("choc", rows)["2026-10-12"] != 25 {
			t.Errorf("%s changed servings: %v, %v", state, rows, err)
		}
		if state == "failed" {
			rec := f.get("u1", opsync.OccurrenceID("avoid", "2026-10-12"))
			if !rec.Bool("slipped") || rec.Bool("skipped") || rec.Bool("failed") {
				t.Errorf("legacy input wrote %v", rec)
			}
		}
	}
}
