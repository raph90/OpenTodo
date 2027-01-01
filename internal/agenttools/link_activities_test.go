package agenttools

import (
	"context"
	"encoding/json"
	"errors"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// Activity links through MCP (OpenSpec change mcp-activity-links).
func linkFixture(t *testing.T) *fixture {
	f := activityFixture(t)
	act := map[string]any{"habit": true, "habit_activity": true}
	f.task("u1", "pie", "Mince pie", act)
	f.task("u1", "sugar", "Sugar occasion", act)
	f.put("u1", "project", "p", map[string]any{"name": "Shared", "created_at": 1})
	f.task("u1", "team", "Team lunch", map[string]any{"habit": true, "habit_activity": true, "project_id": "p"})
	logRow := func(id, series, date string) {
		f.put("u1", "habit_tally", id, map[string]any{"series_id": series, "date": date, "device": "phone:log:" + id, "count": 1, "created_at": 1})
	}
	logRow("p1", "pie", "2026-10-10")
	logRow("p2", "pie", "2026-10-11")
	logRow("s2", "sugar", "2026-10-11")
	return f
}

// sugarTotal is what the target counts once links are applied, as stats and goals read it.
func sugarTotal(t *testing.T, f *fixture) float64 {
	t.Helper()
	ctx := context.Background()
	tasks, _ := f.sync.List(ctx, "u1", "task", false)
	effects, _ := f.sync.List(ctx, "u1", "effect", false)
	tallies, _ := f.sync.List(ctx, "u1", "habit_tally", false)
	total := 0.0
	for _, row := range habits.EffectiveTallies(tasks, effects, tallies) {
		if row.String("series_id") == "sugar" && !row.Deleted() {
			total += row.Number("count")
		}
	}
	return total
}

func TestLinkActivitiesReviewsPastLogs(t *testing.T) {
	f := linkFixture(t)
	id := ids.NameID("activity-activity", "pie:sugar")
	link := map[string]any{"source_id": "pie", "target_id": "sugar", "amount": 1}

	// The pie on the 11th shares its day with a sugar occasion: it needs a choice, and nothing is written.
	_, err := f.call(agent("u1"), "link_activities", link)
	te, ok := errors.AsType[*ToolError](err)
	if !ok || te.Code != "needs_review" {
		t.Fatalf("no review: %v", err)
	}
	review := te.Data["review"].([]map[string]any)
	if len(review) != 1 || review[0]["log_id"] != "p2" || review[0]["candidates"].([]map[string]any)[0]["log_id"] != "s2" {
		t.Fatalf("review = %v", review)
	}
	if e, _ := f.sync.Get(context.Background(), "u1", "effect", id); e != nil && !e.Deleted() {
		t.Fatalf("written before review: %v", e)
	}

	// It already is that occasion: saved as the app saves it, and counted once.
	link["past"] = []map[string]any{{"log_id": "p2", "choice": "s2"}}
	if got := resultID(f.mustCall(agent("u1"), "link_activities", link)); got != id {
		t.Fatalf("id = %s", got)
	}
	e := f.effect("u1", id)
	var cfg map[string]any
	if json.Unmarshal([]byte(e.String("activity_link")), &cfg) != nil || cfg["matches"].(map[string]any)["p2"] != "s2" || e.Number("amount") != 1 {
		t.Fatalf("link = %v", e)
	}
	if got := sugarTotal(t, f); got != 2 {
		t.Fatalf("sugar = %v, want its own log and the pie of the 10th", got)
	}

	// Changing it keeps the earlier choice; a loop back is refused; update_effect points here.
	delete(link, "past")
	link["amount"] = 2
	if out := f.mustCall(agent("u1"), "link_activities", link); out["results"].([]map[string]any)[0]["status"] != "updated" {
		t.Fatalf("edit = %v", out)
	}
	if got := sugarTotal(t, f); got != 3 {
		t.Fatalf("sugar after edit = %v", got)
	}
	if _, err := f.call(agent("u1"), "link_activities", map[string]any{"source_id": "sugar", "target_id": "pie", "amount": 1}); !isArgErr(err) {
		t.Fatalf("cycle: %v", err)
	}
	if _, err := f.call(agent("u1"), "update_effect", map[string]any{"id": id, "amount": 3}); !isArgErr(err) {
		t.Fatalf("update_effect: %v", err)
	}
	listed := f.mustCall(agent("u1"), "list_effects", map[string]any{"target_id": "sugar"})["effects"].([]map[string]any)
	if len(listed) != 1 || listed[0]["id"] != id {
		t.Fatalf("listed = %v", listed)
	}
}

func TestLinkActivitiesRefusals(t *testing.T) {
	f := linkFixture(t)
	for name, a := range map[string]map[string]any{
		"itself":      {"source_id": "pie", "target_id": "pie", "amount": 1},
		"zero":        {"source_id": "pie", "target_id": "sugar", "amount": 0},
		"in project":  {"source_id": "team", "target_id": "sugar", "amount": 1},
		"not a log":   {"source_id": "pie", "target_id": "sugar", "amount": 1, "past": []map[string]any{{"log_id": "nope", "choice": "add"}}},
		"bad choice":  {"source_id": "pie", "target_id": "sugar", "amount": 1, "past": []map[string]any{{"log_id": "p2", "choice": "p1"}}},
		"not private": {"source_id": "pie", "target_id": "team", "amount": 1},
	} {
		if _, err := f.call(agent("u1"), "link_activities", a); !isArgErr(err) {
			t.Fatalf("%s: %v", name, err)
		}
	}
	// An earlier day total always needs a choice, even with nothing on its day.
	_, err := f.call(agent("u1"), "link_activities", map[string]any{"source_id": "choc", "target_id": "sugar", "amount": 1})
	if te, ok := errors.AsType[*ToolError](err); !ok || te.Code != "needs_review" || te.Data["review"].([]map[string]any)[0]["day_total"] != true {
		t.Fatalf("day total: %v", err)
	}
	// add counts a log beside the occasion it shares a day with, remembering which it saw.
	f.mustCall(agent("u1"), "link_activities", map[string]any{"source_id": "pie", "target_id": "sugar", "amount": 1, "past": []map[string]any{{"log_id": "p2", "choice": "add"}}})
	var cfg map[string]map[string]any
	_ = json.Unmarshal([]byte(f.effect("u1", ids.NameID("activity-activity", "pie:sugar")).String("activity_link")), &cfg)
	if seen, _ := cfg["separate"]["p2"].([]any); len(seen) != 1 || seen[0] != "s2" || sugarTotal(t, f) != 3 {
		t.Fatalf("separate = %v, total %v", cfg, sugarTotal(t, f))
	}
}

// PR 217 review: reciprocal calls at once cannot both pass the loop check.
func TestLinkActivitiesReciprocalCallsAtOnce(t *testing.T) {
	f := linkFixture(t)
	errs := make(chan error, 2)
	for _, pair := range [][2]string{{"chores", "takeaway"}, {"takeaway", "chores"}} {
		go func() {
			_, err := f.call(agent("u1"), "link_activities", map[string]any{"source_id": pair[0], "target_id": pair[1], "amount": 1})
			errs <- err
		}()
	}
	ok := 0
	for range 2 {
		if <-errs == nil {
			ok++
		}
	}
	if ok != 1 {
		t.Fatalf("%d of the reciprocal links saved", ok)
	}
}

// PR 217 review: rest answers every other log, so a long history stays linkable;
// a per that makes a log add an infinite amount is refused.
func TestLinkActivitiesRestAndFiniteAmounts(t *testing.T) {
	f := linkFixture(t)
	if _, err := f.call(agent("u1"), "link_activities", map[string]any{"source_id": "pie", "target_id": "sugar", "amount": 1, "per": 1e-320}); !isArgErr(err) {
		t.Fatalf("infinite share: %v", err)
	}
	f.mustCall(agent("u1"), "link_activities", map[string]any{"source_id": "pie", "target_id": "sugar", "amount": 1, "rest": "skip"})
	var cfg map[string]map[string]any
	_ = json.Unmarshal([]byte(f.effect("u1", ids.NameID("activity-activity", "pie:sugar")).String("activity_link")), &cfg)
	if cfg["matches"]["p2"] != "skip" || sugarTotal(t, f) != 2 {
		t.Fatalf("rest = %v, total %v", cfg, sugarTotal(t, f))
	}
}
