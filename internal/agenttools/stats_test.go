package agenttools

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/habits"
)

// Stats for assistants (OpenSpec change stats, D5, task 4.1): the summary
// is what the stat's page shows, and a name is refused on an encrypted title.
func TestStatTools(t *testing.T) {
	f := newFixture(t)
	made := float64(time.Date(2026, 10, 11, 12, 0, 0, 0, time.UTC).UnixMilli())
	f.task("u1", "pizza", "Pizza", map[string]any{"habit": true, "habit_activity": true, "habit_step": 1})
	f.put("u1", "stat", "nutrition", map[string]any{"title": "Nutrition", "kind": "effort", "baseline": 50, "lasts": "weeks", "position": 1, "created_at": made})
	f.put("u1", "stat", "secret", map[string]any{"title": "enc:v1:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "kind": "effort", "position": 2, "created_at": made})
	f.put("u1", "effect", "e1", map[string]any{"source_kind": "activity", "source_id": "pizza", "target_kind": "stat", "target_id": "nutrition", "amount": -3, "created_at": made})
	f.put("u1", "habit_tally", habits.TallyID("pizza", "2026-10-12", "phone"), map[string]any{"series_id": "pizza", "date": "2026-10-12", "device": "phone", "count": 1})

	list := f.mustCall(agent("u1"), "list_stats", map[string]any{"weeks": 1})["stats"].([]map[string]any)
	if len(list) != 2 || list[0]["id"] != "nutrition" || list[0]["level"] != 47.0 || list[0]["band"] != "ok" || list[0]["change"] != -3.0 || untrusted(list[0])["title"] != "Nutrition" {
		t.Fatalf("stats = %v", list)
	}
	if list := f.mustCall(agent("u2"), "list_stats", nil)["stats"].([]map[string]any); len(list) != 0 {
		t.Fatalf("u2 sees %v", list)
	}

	sum := f.mustCall(agent("u1"), "stat_summary", map[string]any{"name": "nutrition"})
	eff := sum["effects"].([]map[string]any)
	if sum["level"] != 47.0 || len(eff) != 1 || eff[0]["points"] != -3.0 || untrusted(eff[0])["source"] != "Pizza" {
		t.Fatalf("summary = %v", sum)
	}
	if _, err := f.call(agent("u1"), "stat_summary", map[string]any{"name": "focus"}); err == nil || !strings.Contains(err.Error(), "use the id") {
		t.Fatalf("name on an encrypted account = %v", err)
	}
	if _, err := f.call(agent("u1"), "stat_summary", map[string]any{"id": "nope"}); toolCode(err) != "not_found" {
		t.Fatalf("unknown = %v", err)
	}
	if _, err := f.call(agent("u1"), "list_stats", map[string]any{"weeks": 3}); err == nil || !strings.Contains(err.Error(), "1, 4 or 12") {
		t.Fatalf("weeks 3 = %v", err)
	}
}

// A level set by hand (fork change stat-set) is the level that day, after its points;
// a set with no stat, or another mode, is not one, and of two on a day the later counts.
func TestStatSetByHand(t *testing.T) {
	f := newFixture(t)
	made := float64(time.Date(2026, 10, 11, 12, 0, 0, 0, time.UTC).UnixMilli())
	f.task("u1", "pizza", "Pizza", map[string]any{"habit": true, "habit_activity": true, "habit_step": 1})
	f.put("u1", "stat", "nutrition", map[string]any{"title": "Nutrition", "kind": "effort", "baseline": 50, "lasts": "weeks", "position": 1, "created_at": made})
	f.put("u1", "effect", "e1", map[string]any{"source_kind": "activity", "source_id": "pizza", "target_kind": "stat", "target_id": "nutrition", "amount": -3, "created_at": made})
	f.put("u1", "habit_tally", habits.TallyID("pizza", "2026-10-12", "phone"), map[string]any{"series_id": "pizza", "date": "2026-10-12", "device": "phone", "count": 1})
	f.put("u1", "goal_metric_entry", "s1", map[string]any{"stat_id": "nutrition", "mode": "set", "date": "2026-10-12", "value": 60, "created_at": made})
	f.put("u1", "goal_metric_entry", "s2", map[string]any{"stat_id": "nutrition", "mode": "set", "date": "2026-10-12", "value": 70, "created_at": made + 1})
	f.put("u1", "goal_metric_entry", "x", map[string]any{"stat_id": "nutrition", "date": "2026-10-12", "value": 5, "created_at": made + 2})
	if sum := f.mustCall(agent("u1"), "stat_summary", map[string]any{"id": "nutrition", "weeks": 1}); sum["level"] != 70.0 {
		t.Fatalf("summary = %v", sum)
	}
	// The set is its own part, not drift; a one-off's effect counts but is not a rule.
	f.task("u1", "wed", "Wedding", map[string]any{"habit": true, "habit_activity": true, "habit_one_off": true, "habit_step": 1})
	f.put("u1", "effect", "e2", map[string]any{"source_kind": "activity", "source_id": "wed", "target_kind": "stat", "target_id": "nutrition", "amount": -6, "created_at": made})
	sum := f.mustCall(agent("u1"), "stat_summary", map[string]any{"id": "nutrition", "weeks": 1})
	if eff := sum["effects"].([]map[string]any); len(eff) != 1 || eff[0]["id"] != "e1" {
		t.Fatalf("effects = %v", eff)
	}
	// Nor do the task tools offer it.
	if got := taskIDs(t, f.mustCall(agent("u1"), "search_tasks", map[string]any{"query": "wedding"})); len(got) != 0 {
		t.Fatalf("search_tasks = %v", got)
	}
	if got := taskIDs(t, f.mustCall(agent("u1"), "list_tasks", nil)); slices.Contains(got, "wed") {
		t.Fatalf("list_tasks = %v", got)
	}
	parts := sum["breakdown"].(map[string]any)["parts"].([]map[string]any)
	var set map[string]any
	for _, p := range parts {
		if p["source_kind"] == "set" {
			set = p
		}
	}
	if set == nil || untrusted(set)["source"] != "Set by hand" || sum["set"] == nil {
		t.Fatalf("breakdown = %v, set = %v", parts, sum["set"])
	}
	f.put("u1", "goal_metric_entry", "s2", map[string]any{"deleted_at": made + 3})
	if sum := f.mustCall(agent("u1"), "stat_summary", map[string]any{"id": "nutrition"}); sum["level"] != 60.0 {
		t.Fatalf("after removing the later set = %v", sum)
	}
	// A set before the stat was made starts its levels there, and fades towards the baseline.
	f.put("u1", "stat", "mood", map[string]any{"title": "Mood", "kind": "effort", "baseline": 50, "lasts": "weeks", "position": 2, "created_at": made})
	f.put("u1", "goal_metric_entry", "early", map[string]any{"stat_id": "mood", "mode": "set", "date": "2026-10-01", "value": 80, "created_at": made})
	if sum := f.mustCall(agent("u1"), "stat_summary", map[string]any{"id": "mood"}); sum["level"].(float64) <= 50 || sum["level"].(float64) >= 80 {
		t.Fatalf("an early set = %v", sum)
	}
}

// A label effect leaves out tasks in a trashed project, as the app does (review).
func TestStatToolsLeaveOutTrashedProjects(t *testing.T) {
	f := newFixture(t)
	made := float64(time.Date(2026, 10, 11, 12, 0, 0, 0, time.UTC).UnixMilli())
	done := float64(time.Date(2026, 10, 12, 12, 0, 0, 0, time.UTC).UnixMilli())
	f.put("u1", "label", "admin", map[string]any{"name": "admin", "created_at": 1})
	f.put("u1", "project", "old", map[string]any{"name": "Old", "created_at": 1})
	f.task("u1", "kept", "Filed", map[string]any{"labels": []string{"admin"}, "completed_at": done})
	f.task("u1", "gone", "Archived work", map[string]any{"labels": []string{"admin"}, "project_id": "old", "completed_at": done})
	f.put("u1", "project", "old", map[string]any{"deleted_at": made})
	f.put("u1", "stat", "org", map[string]any{"title": "Organisation", "kind": "effort", "baseline": 50, "lasts": "weeks", "position": 1, "created_at": made})
	f.put("u1", "effect", "e1", map[string]any{"source_kind": "label", "source_id": "admin", "target_kind": "stat", "target_id": "org", "trigger": "done", "amount": 2, "created_at": made})

	list := f.mustCall(agent("u1"), "list_stats", map[string]any{"weeks": 1})["stats"].([]map[string]any)
	if len(list) != 1 || list[0]["change"] != 2.0 {
		t.Fatalf("stats = %v", list)
	}
}

func TestMeasuredAndCompositeStats(t *testing.T) {
	f := newFixture(t)
	f.put("u1", "measure", "squat", map[string]any{"title": "Squat", "unit": "kg", "kind": "read"})
	f.put("u1", "stat", "strength", map[string]any{"title": "Strength", "kind": "measured", "measure_id": "squat", "zero": 60, "hundred": 90})
	summary := func(id string) map[string]any {
		return f.mustCall(agent("u1"), "stat_summary", map[string]any{"id": id})
	}
	if s := summary("strength"); s["level"] != nil || s["band"] != nil {
		t.Fatal(s)
	}
	f.put("u1", "goal_metric_entry", "test", map[string]any{"measure_id": "squat", "date": "2026-10-12", "value": 95})
	if s := summary("strength"); s["level"] != 116.7 || s["tested"] != 95.0 || untrusted(s)["unit"] != "kg" {
		t.Fatal(s)
	}
	f.put("u1", "stat", "health", map[string]any{"title": "Health", "kind": "composite"})
	f.put("u1", "effect", "member", map[string]any{"source_kind": "stat", "source_id": "strength", "target_kind": "stat", "target_id": "health", "weight": 20})
	if s := summary("health"); s["level"] != 100.0 || s["breakdown"] == nil || s["members"] == nil {
		t.Fatal(s)
	}
}
