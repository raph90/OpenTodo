package agenttools

import (
	"context"
	"fmt"
	"github.com/OpenTodoApp/opentodo/internal/habits"
	"maps"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Connections for assistants (OpenSpec change mcp-tracking-writes).
func effectFixture(t *testing.T) *fixture {
	f := activityFixture(t)
	f.task("u1", "salad", "Salad bar", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.task("u1", "call", "Call the GP", nil)
	f.put("u1", "label", "veg", map[string]any{"name": "veg"})
	f.put("u1", "stat", "nutrition", map[string]any{"title": "Nutrition", "kind": "effort", "baseline": 50, "lasts": "weeks", "created_at": 1})
	f.put("u1", "stat", "lean", map[string]any{"title": "Lean", "kind": "measured", "measure_id": "weight", "zero": 90, "hundred": 75, "created_at": 1})
	f.put("u1", "stat", "health", map[string]any{"title": "Health", "kind": "composite", "created_at": 1})
	f.put("u1", "goal", "g1", map[string]any{"title": "Eat well", "start_date": "2026-10-01", "target_date": "2026-12-31", "metric_kind": "average", "metric_source": "activities", "created_at": 1})
	f.put("u1", "goal", "g2", map[string]any{"title": "Read more", "start_date": "2026-10-01", "target_date": "2026-12-31", "created_at": 1})
	return f
}

func (f *fixture) effect(uid, id string) opsync.Entity {
	f.t.Helper()
	e, err := f.sync.Get(context.Background(), uid, "effect", id)
	if err != nil {
		f.t.Fatal(err)
	}
	return e
}

func TestAddEffectPairs(t *testing.T) {
	f := effectFixture(t)
	add := func(a map[string]any) (string, error) {
		out, err := f.call(agent("u1"), "add_effect", a)
		if err != nil {
			return "", err
		}
		return out["results"].([]map[string]any)[0]["id"].(string), nil
	}
	ok := []map[string]any{
		{"source_kind": "activity", "source_id": "takeaway", "target_kind": "stat", "target_id": "nutrition", "amount": -10},
		{"source_kind": "activity", "source_id": "choc", "target_kind": "goal", "target_id": "g1", "amount": 1},
		{"source_kind": "habit", "source_id": "salad", "target_kind": "stat", "target_id": "nutrition", "trigger": "done", "amount": 5, "cap": 10},
		{"source_kind": "task", "source_id": "call", "target_kind": "stat", "target_id": "nutrition", "amount": 3},
		{"source_kind": "label", "source_id": "veg", "target_kind": "stat", "target_id": "nutrition", "trigger": "overdue", "amount": -2},
		{"source_kind": "measure", "source_id": "weight", "target_kind": "stat", "target_id": "nutrition", "trigger": "over", "threshold": 85, "amount": -4},
		{"source_kind": "habit", "source_id": "salad", "target_kind": "stat", "target_id": "lean", "holds": true},
	}
	for _, a := range ok {
		id, err := add(a)
		if err != nil {
			t.Fatalf("%v: %v", a, err)
		}
		if e := f.effect("u1", id); e.String("source_id") != a["source_id"] || e.Deleted() {
			t.Fatalf("stored %v for %v", e, a)
		}
	}
	// A habit asks for a reading, with the app's own id for the link, once.
	id, err := add(map[string]any{"source_kind": "habit", "source_id": "salad", "target_kind": "measure", "target_id": "weight", "preset": 80})
	if err != nil || id != ids.NameID("habit-measure-link", "salad:weight") || f.effect("u1", id).Number("preset") != 80 {
		t.Fatalf("habit link %q %v", id, err)
	}
	if _, err := add(map[string]any{"source_kind": "habit", "source_id": "salad", "target_kind": "measure", "target_id": "weight"}); toolCode(err) != "conflict" {
		t.Fatalf("second link: %v", err)
	}
	bad := []map[string]any{
		{"source_kind": "habit", "source_id": "salad", "target_kind": "goal", "target_id": "g1", "amount": 1},
		{"source_kind": "habit", "source_id": "salad", "target_kind": "stat", "target_id": "nutrition", "trigger": "overdue", "amount": 1},
		{"source_kind": "activity", "source_id": "takeaway", "target_kind": "stat", "target_id": "nutrition", "amount": 0},
		{"source_kind": "activity", "source_id": "takeaway", "target_kind": "stat", "target_id": "health", "amount": 1},
		{"source_kind": "task", "source_id": "call", "target_kind": "stat", "target_id": "nutrition", "holds": true},
		{"source_kind": "activity", "source_id": "salad", "target_kind": "measure", "target_id": "spend", "amount": 1},
		{"source_kind": "activity", "source_id": "takeaway", "target_kind": "stat", "target_id": "nope", "amount": 1},
		{"source_kind": "activity", "source_id": "takeaway", "target_kind": "stat", "target_id": "nutrition", "amount": 1, "cap": -1},
		// PR 209 review: pairs the app's editors never make, which would move nothing.
		{"source_kind": "activity", "source_id": "choc", "target_kind": "goal", "target_id": "g2", "amount": 1},
		{"source_kind": "activity", "source_id": "choc", "target_kind": "measure", "target_id": "weight", "amount": 1},
		{"source_kind": "measure", "source_id": "weight", "target_kind": "stat", "target_id": "lean", "holds": true},
		{"source_kind": "activity", "source_id": "takeaway", "target_kind": "stat", "target_id": "lean", "amount": 5},
	}
	for _, a := range bad {
		if _, err := add(a); !isArgErr(err) {
			t.Fatalf("%v: want invalid input, got %v", a, err)
		}
	}
	if _, err := f.call(agent("u2"), "add_effect", ok[0]); !isArgErr(err) {
		t.Fatalf("u2 reached u1's things: %v", err)
	}
}

func TestListUpdateRemoveEffects(t *testing.T) {
	f := effectFixture(t)
	out := f.mustCall(agent("u1"), "add_effect", map[string]any{"source_kind": "activity", "source_id": "takeaway", "target_kind": "stat", "target_id": "nutrition", "amount": -10})
	id := out["results"].([]map[string]any)[0]["id"].(string)
	list := f.mustCall(agent("u1"), "list_effects", map[string]any{"source_id": "takeaway"})["effects"].([]map[string]any)
	if len(list) != 2 {
		t.Fatalf("effects of takeaway = %v", list)
	}
	var row map[string]any
	for _, e := range list {
		if e["id"] == id {
			row = e
		}
	}
	if row == nil || row["amount"] != -10.0 || untrusted(row)["target"] != "Nutrition" || untrusted(row)["source"] != "Takeaway" {
		t.Fatalf("row = %v", row)
	}
	f.mustCall(agent("u1"), "update_effect", map[string]any{"id": id, "amount": -12, "cap": 20})
	if e := f.effect("u1", id); e.Number("amount") != -12 || e.Number("cap") != 20 {
		t.Fatalf("updated = %v", e)
	}
	for _, a := range []map[string]any{{"id": id, "amount": 0}, {"id": id, "trigger": "done"}, {"id": id, "preset": 3}} {
		if _, err := f.call(agent("u1"), "update_effect", a); !isArgErr(err) {
			t.Fatalf("%v: want invalid input, got %v", a, err)
		}
	}
	f.mustCall(agent("u1"), "remove_effects", map[string]any{"ids": []string{id}})
	if !f.effect("u1", id).Deleted() {
		t.Fatal("not removed")
	}
	if _, err := f.call(agent("u1"), "remove_effects", map[string]any{"ids": []string{id}}); toolCode(err) != "not_found" {
		t.Fatalf("removed twice: %v", err)
	}
	// A stat's member stays with update_stat.
	f.put("u1", "effect", "m1", map[string]any{"source_kind": "stat", "source_id": "nutrition", "target_kind": "stat", "target_id": "health", "weight": 1, "created_at": 1})
	if _, err := f.call(agent("u1"), "remove_effects", map[string]any{"ids": []string{"m1"}}); !isArgErr(err) {
		t.Fatalf("member removed: %v", err)
	}
}

// PR 209 review: an effect from a project kept away from assistants is neither listed nor removed; one whose source is gone still is.
func TestEffectsKeptAway(t *testing.T) {
	f := effectFixture(t)
	f.reg.exclusions = NewExclusions(f.sync.DB())
	f.put("u1", "project", "private", map[string]any{"name": "Private", "created_at": 1})
	f.task("u1", "secret", "Secret errand", map[string]any{"project_id": "private"})
	f.put("u1", "effect", "hid", map[string]any{"source_kind": "task", "source_id": "secret", "target_kind": "stat", "target_id": "nutrition", "amount": 2, "created_at": 1})
	f.put("u1", "effect", "proj", map[string]any{"source_kind": "project", "source_id": "private", "target_kind": "stat", "target_id": "nutrition", "trigger": "done", "amount": 2, "created_at": 1})
	// PR 209 review: a trashed task of the kept-away project hides its effect too.
	f.task("u1", "binned", "Binned errand", map[string]any{"project_id": "private", "deleted_at": 5})
	f.put("u1", "effect", "trashed", map[string]any{"source_kind": "task", "source_id": "binned", "target_kind": "stat", "target_id": "nutrition", "amount": 2, "created_at": 1})
	f.put("u1", "effect", "orphan", map[string]any{"source_kind": "task", "source_id": "gone", "target_kind": "stat", "target_id": "nutrition", "amount": 2, "created_at": 1})
	if err := f.reg.exclusions.Set(t.Context(), "u1", "private", true, nil); err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	for _, e := range f.mustCall(agent("u1"), "list_effects", nil)["effects"].([]map[string]any) {
		seen[e["id"].(string)] = true
	}
	if seen["hid"] || seen["proj"] || seen["trashed"] || !seen["orphan"] {
		t.Fatalf("listed %v", seen)
	}
	for _, id := range []string{"hid", "proj", "trashed"} {
		if _, err := f.call(agent("u1"), "remove_effects", map[string]any{"ids": []string{id}}); toolCode(err) != "not_found" {
			t.Fatalf("removed kept-away %s: %v", id, err)
		}
		if _, err := f.call(agent("u1"), "update_effect", map[string]any{"id": id, "amount": 3}); toolCode(err) != "not_found" {
			t.Fatalf("updated kept-away %s: %v", id, err)
		}
	}
	f.mustCall(agent("u1"), "remove_effects", map[string]any{"ids": []string{"orphan"}})
	if !f.effect("u1", "orphan").Deleted() || f.effect("u1", "hid").Deleted() {
		t.Fatal("orphan not removed, or the hidden one was")
	}
}

// PR 209 review: a kept-away project in the Trash keeps its effects, and its
// tasks' effects, away from assistants.
func TestEffectsKeptAwayTrashedProject(t *testing.T) {
	f := effectFixture(t)
	f.reg.exclusions = NewExclusions(f.sync.DB())
	f.put("u1", "project", "old", map[string]any{"name": "Old", "created_at": 1})
	f.task("u1", "oldtask", "Old errand", map[string]any{"project_id": "old"})
	f.put("u1", "effect", "ofproj", map[string]any{"source_kind": "project", "source_id": "old", "target_kind": "stat", "target_id": "nutrition", "trigger": "done", "amount": 2, "created_at": 1})
	f.put("u1", "effect", "oftask", map[string]any{"source_kind": "task", "source_id": "oldtask", "target_kind": "stat", "target_id": "nutrition", "amount": 2, "created_at": 1})
	if err := f.reg.exclusions.Set(t.Context(), "u1", "old", true, nil); err != nil {
		t.Fatal(err)
	}
	f.put("u1", "project", "old", map[string]any{"deleted_at": 5})
	for _, e := range f.mustCall(agent("u1"), "list_effects", nil)["effects"].([]map[string]any) {
		if id := e["id"]; id == "ofproj" || id == "oftask" {
			t.Fatalf("listed kept-away %v", id)
		}
	}
	for _, id := range []string{"ofproj", "oftask"} {
		if _, err := f.call(agent("u1"), "remove_effects", map[string]any{"ids": []string{id}}); toolCode(err) != "not_found" {
			t.Fatalf("removed kept-away %s: %v", id, err)
		}
	}
}

// PR 209 review: an effect added from a project's task cannot be undone once
// that project is kept away, neither previewed nor confirmed.
func TestUndoEffectOfKeptAwayProject(t *testing.T) {
	f := effectFixture(t)
	f.reg.exclusions = NewExclusions(f.sync.DB())
	f.put("u1", "project", "work", map[string]any{"name": "Work", "created_at": 1})
	f.task("u1", "report", "Write the report", map[string]any{"project_id": "work"})
	for _, src := range []map[string]any{{"source_kind": "task", "source_id": "report"}, {"source_kind": "project", "source_id": "work", "trigger": "done"}} {
		args := map[string]any{"target_kind": "stat", "target_id": "nutrition", "amount": 3}
		maps.Copy(args, src)
		out := f.mustCall(agent("u1"), "add_effect", args)
		if err := f.reg.exclusions.Set(t.Context(), "u1", "work", true, nil); err != nil {
			t.Fatal(err)
		}
		for _, confirm := range []bool{false, true} {
			if _, err := f.call(agent("u1"), "undo_write", map[string]any{"write_id": out["write_id"], "confirm": confirm}); err == nil || !strings.Contains(err.Error(), "kept away") {
				t.Fatalf("%v: undo (confirm %v): %v", src, confirm, err)
			}
		}
		id := out["results"].([]map[string]any)[0]["id"].(string)
		if f.effect("u1", id).Deleted() {
			t.Fatalf("%v: the effect was trashed", src)
		}
		if err := f.reg.exclusions.Set(t.Context(), "u1", "work", false, nil); err != nil {
			t.Fatal(err)
		}
	}
}

// PR 209 review: holding actions only for a stat read as a fading estimate.
func TestHoldsOnlyOnFadingEstimates(t *testing.T) {
	f := effectFixture(t)
	f.put("u1", "stat", "avg", map[string]any{"title": "Avg", "kind": "measured", "measure_id": "weight", "read": "average", "zero": 90, "hundred": 75, "created_at": 1})
	f.put("u1", "stat", "rate", map[string]any{"title": "Rate", "kind": "measured", "activity_id": "takeaway", "zero": 0, "hundred": 5, "created_at": 1})
	hold := func(stat string) error {
		_, err := f.call(agent("u1"), "add_effect", map[string]any{"source_kind": "habit", "source_id": "salad", "target_kind": "stat", "target_id": stat, "holds": true})
		return err
	}
	for _, stat := range []string{"avg", "rate"} {
		if err := hold(stat); !isArgErr(err) {
			t.Fatalf("%s: holding action accepted: %v", stat, err)
		}
	}
	if err := hold("lean"); err != nil {
		t.Fatalf("fading estimate refused: %v", err)
	}
}

// PR 209 review: list_effects and list_activity_logs cap their lists.
func TestTrackingListsAreCapped(t *testing.T) {
	f := effectFixture(t)
	for i := range MaxItems + 5 {
		f.put("u1", "effect", fmt.Sprintf("e%03d", i), map[string]any{"source_kind": "task", "source_id": "call", "target_kind": "stat", "target_id": "nutrition", "amount": 1, "created_at": 1})
	}
	out := f.mustCall(agent("u1"), "list_effects", nil)
	if n := len(out["effects"].([]map[string]any)); n != MaxItems || out["truncated"] != true {
		t.Fatalf("effects: %d, truncated %v", n, out["truncated"])
	}
	for i := range MaxItems + 5 {
		dev := fmt.Sprintf("d%03d", i)
		f.put("u1", "habit_tally", habits.TallyID("choc", "2026-10-12", dev), map[string]any{"series_id": "choc", "date": "2026-10-12", "device": dev, "count": 1})
	}
	out = f.mustCall(agent("u1"), "list_activity_logs", map[string]any{"id": "choc", "from": "2026-10-01", "to": "2026-10-12"})
	if n := len(out["logs"].([]map[string]any)); n != MaxItems || out["truncated"] != true {
		t.Fatalf("logs: %d, truncated %v", n, out["truncated"])
	}
}

// PR 209 review: a log correction or removal cannot be undone once the
// activity's project is kept away, neither previewed nor confirmed.
func TestUndoActivityLogOfKeptAwayProject(t *testing.T) {
	f := effectFixture(t)
	f.reg.exclusions = NewExclusions(f.sync.DB())
	f.put("u1", "project", "work", map[string]any{"name": "Work", "created_at": 1})
	f.task("u1", "coffee", "Coffee", map[string]any{"habit": true, "habit_activity": true, "habit_unit": "cups", "habit_step": 1, "project_id": "work"})
	const log = "3f2a1c7e-0000-4000-8000-000000000001"
	f.mustCall(agent("u1"), "log_activity", map[string]any{"id": "coffee", "amount": 2, "date": "2026-10-12", "note": "with Sam", "log_id": log})
	edited := f.mustCall(agent("u1"), "update_activity_log", map[string]any{"id": log, "note": "alone"})
	removed := f.mustCall(agent("u1"), "remove_activity_log", map[string]any{"id": log})
	if err := f.reg.exclusions.Set(t.Context(), "u1", "work", true, nil); err != nil {
		t.Fatal(err)
	}
	for name, out := range map[string]map[string]any{"update": edited, "remove": removed} {
		for _, confirm := range []bool{false, true} {
			if _, err := f.call(agent("u1"), "undo_write", map[string]any{"write_id": out["write_id"], "confirm": confirm}); err == nil || !strings.Contains(err.Error(), "kept away") {
				t.Fatalf("%s: undo (confirm %v): %v", name, confirm, err)
			}
		}
	}
}

// PR 209 review: a connection from a habit that has since finished can still
// be corrected; a new one still needs an open habit.
func TestUpdateEffectOfFinishedHabit(t *testing.T) {
	f := effectFixture(t)
	f.put("u1", "effect", "kept", map[string]any{"source_kind": "habit", "source_id": "salad", "target_kind": "stat", "target_id": "nutrition", "trigger": "done", "amount": 5, "created_at": 1})
	f.put("u1", "task", "salad", map[string]any{"completed_at": 5})
	f.mustCall(agent("u1"), "update_effect", map[string]any{"id": "kept", "amount": 3})
	if got := f.effect("u1", "kept").Number("amount"); got != 3 {
		t.Fatalf("amount = %v", got)
	}
	if _, err := f.call(agent("u1"), "add_effect", map[string]any{"source_kind": "habit", "source_id": "salad", "target_kind": "stat", "target_id": "nutrition", "trigger": "done", "amount": 1}); !isArgErr(err) {
		t.Fatalf("new connection from a finished habit: %v", err)
	}
}

// PR 209 review: a stat reads only a number the habit has.
func TestStatHabitNumberMustExist(t *testing.T) {
	f := effectFixture(t)
	for _, n := range []string{"amount", "value"} {
		_, err := f.call(agent("u1"), "create_stat", map[string]any{"title": "Salad", "kind": "measured", "measure_id": "habit:salad:" + n, "zero": 0, "hundred": 10})
		if !isArgErr(err) {
			t.Fatalf("%s: %v", n, err)
		}
	}
	f.mustCall(agent("u1"), "create_stat", map[string]any{"title": "Salad", "kind": "measured", "measure_id": "habit:salad:streak", "zero": 0, "hundred": 10})
}

// PR 209 review: a finished plain task takes no new connection either.
func TestAddEffectFromFinishedTask(t *testing.T) {
	f := effectFixture(t)
	f.mustCall(agent("u1"), "add_effect", map[string]any{"source_kind": "task", "source_id": "call", "target_kind": "stat", "target_id": "nutrition", "amount": 1})
	f.put("u1", "task", "call", map[string]any{"completed_at": 5})
	if _, err := f.call(agent("u1"), "add_effect", map[string]any{"source_kind": "task", "source_id": "call", "target_kind": "stat", "target_id": "nutrition", "amount": 1}); !isArgErr(err) {
		t.Fatalf("new connection from a finished task: %v", err)
	}
}

// PR 209 review: a measured stat whose measure went to the Trash still takes other edits.
func TestUpdateStatOfTrashedSource(t *testing.T) {
	f := effectFixture(t)
	f.mustCall(agent("u1"), "trash_measure", map[string]any{"id": "weight"})
	f.mustCall(agent("u1"), "update_stat", map[string]any{"id": "lean", "title": "Leaner"})
	if got := f.row("u1", "stat", "lean").String("title"); got != "Leaner" {
		t.Fatalf("title = %q", got)
	}
	if _, err := f.call(agent("u1"), "update_stat", map[string]any{"id": "lean", "measure_id": "weight"}); !isArgErr(err) {
		t.Fatalf("set to a trashed measure: %v", err)
	}
}
