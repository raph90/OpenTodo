package agenttools

import (
	"context"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Measures for assistants (OpenSpec change measures, D7).
func measureFixture(t *testing.T) *fixture {
	f := newFixture(t)
	f.put("u1", "measure", "squat", map[string]any{"title": "Squat 1RM", "unit": "kg", "kind": "read", "format": "number", "places": 1, "direction": "up", "created_at": 1})
	f.put("u1", "measure", "savings", map[string]any{"title": "Savings", "unit": "£", "kind": "counted", "format": "number", "places": 2, "direction": "up", "created_at": 1})
	f.put("u1", "measure", "inbox", map[string]any{"title": "Inbox", "kind": "automatic", "auto_source": "inbox", "created_at": 1})
	f.put("u1", "goal_metric_entry", "s0", map[string]any{"measure_id": "savings", "date": "2026-10-01", "value": 3000, "mode": "set", "created_at": 1})
	f.put("u1", "goal_metric_entry", "s1", map[string]any{"measure_id": "savings", "date": "2026-10-03", "value": 50, "created_at": 2})
	return f
}

func findMeasure(t *testing.T, out map[string]any, id string) map[string]any {
	t.Helper()
	for _, m := range out["measures"].([]map[string]any) {
		if m["id"] == id {
			return m
		}
	}
	t.Fatalf("no measure %s in %v", id, out["measures"])
	return nil
}

func TestListAndGetMeasures(t *testing.T) {
	f := measureFixture(t)
	f.task("u1", "gym", "Gym", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.task("u1", opsync.OccurrenceID("gym", "2026-10-11"), "Gym", map[string]any{"series_id": "gym", "due": map[string]any{"date": "2026-10-11"}, "completed_at": 5})
	out := f.mustCall(agent("u1"), "list_measures", nil)
	s := findMeasure(t, out, "savings")
	if s["value"] != 3050.0 || s["display"] != "£3,050.00" || s["kind"] != "counted" {
		t.Fatalf("savings = %v", s)
	}
	streak := findMeasure(t, out, "habit:gym:streak")
	if streak["habit_number"] != true || streak["value"] != 1.0 || untrusted(streak)["title"] != "Gym › streak" {
		t.Fatalf("streak = %v", streak)
	}
	got := f.mustCall(agent("u1"), "get_measure", map[string]any{"id": "savings", "from": "2026-10-02"})
	if rs := got["readings"].([]map[string]any); len(rs) != 1 {
		t.Fatalf("readings = %v", rs)
	}
	if _, err := f.call(agent("u1"), "get_measure", map[string]any{"id": "habit:gym:strength"}); err != nil {
		t.Fatal(err)
	}
	if _, err := f.call(agent("u1"), "get_measure", map[string]any{"id": "nope"}); toolCode(err) != "not_found" {
		t.Fatalf("unknown = %v", err)
	}
	// Another account's measures are not visible.
	if _, err := f.call(agent("u2"), "get_measure", map[string]any{"id": "savings"}); toolCode(err) != "not_found" {
		t.Fatalf("u2 read u1's measure: %v", err)
	}
}

func TestRecordMeasure(t *testing.T) {
	f := measureFixture(t)
	out := f.mustCall(agent("u1"), "record_measure", map[string]any{"name": "squat", "value": "92.5"})
	item := out["results"].([]map[string]any)[0]
	if item["new_value"] != 92.5 || item["date"] != "2026-10-12" {
		t.Fatalf("recorded = %v", item)
	}
	out = f.mustCall(agent("u1"), "record_measure", map[string]any{"name": "Savings", "value": "£120", "add": true})
	if v := out["results"].([]map[string]any)[0]["new_value"]; v != 3170.0 {
		t.Fatalf("savings after adding = %v", v)
	}
	out = f.mustCall(agent("u1"), "record_measure", map[string]any{"id": "savings", "value": "5000"})
	if v := out["results"].([]map[string]any)[0]["new_value"]; v != 5000.0 {
		t.Fatalf("savings after setting = %v", v)
	}
	// Written as the assistant, so the history names it and Undo reverts it.
	entries, _ := f.sync.List(context.Background(), "u1", "goal_metric_entry", false)
	for _, e := range entries {
		if e.String("measure_id") == "squat" {
			by, _ := f.sync.CreatedBy(context.Background(), "u1", "goal_metric_entry", e.String("id"))
			if !strings.HasPrefix(by, opsync.AgentDevicePrefix) {
				t.Fatalf("written by %q", by)
			}
		}
	}
}

func TestRecordMeasureRefusals(t *testing.T) {
	f := measureFixture(t)
	f.put("u1", "measure", "sleep", map[string]any{"title": "Sleep", "kind": "read", "format": "duration", "created_at": 1})
	if _, err := f.call(agent("u1"), "record_measure", map[string]any{"name": "s", "value": "1"}); toolCode(err) != "invalid_input" || !strings.Contains(err.Error(), "Savings") || !strings.Contains(err.Error(), "Squat 1RM") {
		t.Fatalf("ambiguous = %v", err)
	}
	if _, err := f.call(agent("u1"), "record_measure", map[string]any{"name": "weight", "value": "1"}); toolCode(err) != "not_found" {
		t.Fatalf("unknown = %v", err)
	}
	if _, err := f.call(agent("u1"), "record_measure", map[string]any{"id": "inbox", "value": "1"}); toolCode(err) != "invalid_input" || !strings.Contains(err.Error(), "measure") {
		t.Fatalf("automatic = %v", err)
	}
	if _, err := f.call(agent("u1"), "record_measure", map[string]any{"id": "squat", "value": "90", "date": "2026-10-13"}); toolCode(err) != "invalid_input" || !strings.Contains(err.Error(), "date") {
		t.Fatalf("future = %v", err)
	}
	if _, err := f.call(agent("u1"), "record_measure", map[string]any{"id": "savings", "value": nil}); !isArgErr(err) || !strings.Contains(err.Error(), "value") {
		t.Fatalf("null value = %v", err)
	}
	if _, err := f.call(agent("u1"), "record_measure", map[string]any{"id": "squat", "value": "seven"}); !isArgErr(err) || !strings.Contains(err.Error(), "value") {
		t.Fatalf("words = %v", err)
	}
	if _, err := f.call(agent("u1"), "record_measure", map[string]any{"id": "squat", "value": "1", "add": true}); !isArgErr(err) {
		t.Fatalf("add on a read measure = %v", err)
	}
	out := f.mustCall(agent("u1"), "record_measure", map[string]any{"name": "sleep", "value": "7h 20m"})
	if r := out["results"].([]map[string]any)[0]; r["value"] != 440.0 || r["new_display"] != "7h 20m" {
		t.Fatalf("duration = %v", r)
	}
}

func TestCreateMeasure(t *testing.T) {
	f := newFixture(t)
	out := f.mustCall(agent("u1"), "create_measure", map[string]any{"title": "Overdue admin", "kind": "automatic", "auto_source": "overdue", "auto_scope_kind": "label", "auto_scope_id": "admin"})
	id := out["results"].([]map[string]any)[0]["id"].(string)
	m, _ := f.sync.Get(context.Background(), "u1", "measure", id)
	if m.String("kind") != "automatic" || m.String("auto_scope_id") != "admin" {
		t.Fatalf("measure = %v", m)
	}
	for _, bad := range []map[string]any{
		{"title": "X", "kind": "automatic"},
		{"title": "X", "auto_source": "inbox"},
		{"title": "X", "kind": "automatic", "auto_source": "since"},
		{"title": "X", "kind": "automatic", "auto_source": "open", "auto_scope_kind": "project"},
		{"title": "X", "places": 5},
		{"title": "X", "kind": "maybe"},
	} {
		if _, err := f.call(agent("u1"), "create_measure", bad); !isArgErr(err) {
			t.Fatalf("%v = %v", bad, err)
		}
	}
}

// activities 4.2: a counted measure adds its activities' amounts, as the app
// does, and get_measure lists them as readings marked with the activity.
func TestMeasureWithActivities(t *testing.T) {
	f := newFixture(t)
	f.put("u1", "measure", "spend", map[string]any{"title": "Takeaway spend", "unit": "£", "kind": "counted", "format": "number", "places": 0, "direction": "down", "created_at": 1})
	f.task("u1", "takeaway", "Takeaway", map[string]any{"habit": true, "habit_activity": true, "habit_step": 1})
	f.put("u1", "effect", "e1", map[string]any{"source_kind": "activity", "source_id": "takeaway", "target_kind": "measure", "target_id": "spend", "amount": 14, "created_at": 1})
	for i, d := range []string{"2026-10-05", "2026-10-07", "2026-10-07", "2026-10-09"} {
		dev := []string{"phone", "phone", "laptop", "phone"}[i]
		f.put("u1", "habit_tally", habits.TallyID("takeaway", d, dev), map[string]any{"series_id": "takeaway", "date": d, "device": dev, "count": 1})
	}
	m := findMeasure(t, f.mustCall(agent("u1"), "list_measures", nil), "spend")
	if m["value"] != 56.0 || m["display"] != "£56" {
		t.Fatalf("spend = %v", m)
	}
	rs := f.mustCall(agent("u1"), "get_measure", map[string]any{"id": "spend", "from": "2026-10-01"})["readings"].([]map[string]any)
	if len(rs) != 3 || rs[1]["value"] != 28.0 || rs[1]["count"] != 2.0 || rs[1]["activity_id"] != "takeaway" || untrusted(rs[1])["activity"] != "Takeaway" {
		t.Fatalf("readings = %v", rs)
	}
}
