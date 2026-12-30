package agenttools

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func TestZonedActivityConfirmation(t *testing.T) {
	f := newFixture(t)
	f.put("u1", "user_prefs", "me", map[string]any{"day_start": "04:00"})
	f.task("u1", "veg", "Vegetables", map[string]any{"habit": true, "habit_activity": true})
	due := map[string]any{"date": "2026-10-13", "time": "01:00", "tz": "UTC"}
	f.task("u1", "log", "Confirm", map[string]any{"habit": true, "recurrence": "every day", "due": due})
	f.task("u1", opsync.OccurrenceID("log", "2026-10-13"), "Confirm", map[string]any{"series_id": "log", "due": due, "completed_at": 1})
	f.put("u1", "stat", "rate", map[string]any{"kind": "measured", "title": "Rate", "activity_id": "veg", "confirmation_habit_id": "log", "window_days": 1, "zero": 0, "hundred": 1})
	read := func() any {
		return f.mustCall(agent("u1"), "stat_summary", map[string]any{"id": "rate", "timezone": "UTC"})["level"]
	}
	if got := read(); got != 0.0 {
		t.Fatal(got)
	}
	f.put("u1", "stat", "rate", map[string]any{"measure_id": "stale"})
	if got := read(); got != nil {
		t.Fatal(got)
	}
	f.mustCall(agent("u1"), "update_stat", map[string]any{"id": "rate", "activity_id": "veg"})
	if got := read(); got != 0.0 {
		t.Fatal(got)
	}
	f.task("u1", "old", "Confirm", map[string]any{"habit": true, "recurrence": "every day", "due": due, "completed_at": 1})
	next := opsync.PieceID("old", "2026-10-14")
	f.task("u1", next, "Confirm", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]string{"date": "2026-10-14"}, "split_from": map[string]string{"series": "old", "date": "2026-10-14"}})
	f.mustCall(agent("u1"), "update_stat", map[string]any{"id": "rate", "confirmation_habit_id": next})
	if got := read(); got != 0.0 {
		t.Fatalf("terminal check-in on original series: %v", got)
	}
}

func TestStatWritePermissions(t *testing.T) {
	f := newFixture(t)
	f.reg.exclusions = NewExclusions(f.sync.DB())
	f.put("u1", "project", "private", map[string]any{"name": "Private", "created_at": 1})
	if err := f.reg.exclusions.Set(t.Context(), "u1", "private", true, nil); err != nil {
		t.Fatal(err)
	}
	f.task("u1", "hidden", "Confirm", map[string]any{"habit": true, "recurrence": "every day", "project_id": "private"})
	f.task("u1", "veg", "Vegetables", map[string]any{"habit": true, "habit_activity": true})
	c := agent("u1")
	a := map[string]any{"title": "Rate", "kind": "measured", "activity_id": "veg", "confirmation_habit_id": "hidden", "zero": 0, "hundred": 1}
	if _, err := f.call(c, "create_stat", a); err == nil || strings.Contains(err.Error(), "Confirm") {
		t.Fatal(err)
	}
	delete(a, "confirmation_habit_id")
	c.OwnerAllowsWrites = false
	if _, err := f.call(c, "create_stat", a); err == nil {
		t.Fatal("write with gate closed")
	}
	c.OwnerAllowsWrites, c.Encrypted = true, true
	if _, err := f.call(c, "create_stat", a); err == nil {
		t.Fatal("plaintext title on encrypted account")
	}
	if rows := f.mustCall(agent("u1"), "list_stats", nil)["stats"].([]map[string]any); len(rows) != 0 {
		t.Fatal(rows)
	}
}

func TestConfigureRollingStats(t *testing.T) {
	f := newFixture(t)
	call := func(name string, args map[string]any) map[string]any { return f.mustCall(agent("u1"), name, args) }
	create := func(name string, args map[string]any) string {
		return call(name, args)["results"].([]map[string]any)[0]["id"].(string)
	}
	f.put("u1", "tracker_section", "food", map[string]any{"name": "Nutrition", "tab": "activities"})
	if len(call("list_activities", nil)["sections"].([]map[string]any)) != 1 {
		t.Fatal("missing empty section")
	}
	act := create("create_activity", map[string]any{"title": "Protein", "section_id": "food"})
	call("log_activity", map[string]any{"id": act, "amount": 30})
	call("update_activity", map[string]any{"id": act, "unit": "g", "serving": 25})
	row := call("list_activities", nil)["activities"].([]map[string]any)[0]
	if row["section_id"] != "food" || row["today"] != 30.0 || row["serving"] != 25.0 {
		t.Fatal(row)
	}
	rate := create("create_stat", map[string]any{"title": "Protein", "kind": "measured", "activity_id": act, "window_days": 1, "zero": 0, "hundred": 120})
	composite := create("create_stat", map[string]any{"title": "Nutrition", "kind": "composite", "members": []map[string]any{{"id": rate, "weight": 1}}})
	read := func() map[string]any { return call("stat_summary", map[string]any{"id": composite}) }
	if got := read(); got["level"] != 25.0 {
		t.Fatal(got)
	}
	call("update_stat", map[string]any{"id": rate, "hundred": 60})
	if got := read(); got["level"] != 50.0 {
		t.Fatal(got)
	}
	f.task("u1", "avoid", "Avoid", map[string]any{"habit": true, "habit_mode": "avoid", "recurrence": "every day"})
	for _, bad := range []map[string]any{
		{"id": rate, "confirmation_habit_id": "avoid"},
		{"id": composite, "members": []map[string]any{{"id": composite, "weight": 1}}},
		{"id": rate, "zero": 60}, {"id": rate, "confirmation_habit_id": "missing"}, {"id": rate, "window_days": -1},
	} {
		if _, err := f.call(agent("u1"), "update_stat", bad); err == nil {
			t.Fatal(bad)
		}
	}
	if got := read(); got["level"] != 50.0 {
		t.Fatal(got)
	}
	duplicate := map[string]any{"source_kind": "stat", "target_kind": "stat", "source_id": rate, "target_id": composite, "weight": 2}
	f.put("u1", "effect", "duplicate", duplicate)
	call("update_stat", map[string]any{"id": composite, "members": []map[string]any{{"id": rate, "weight": 3}}})
	if got := read()["members"].([]map[string]any); len(got) != 1 || got[0]["weight"] != 3.0 {
		t.Fatal(got)
	}
	f.put("u1", "effect", "another", duplicate)
	call("update_stat", map[string]any{"id": composite, "members": []map[string]any{}})
	if got := read(); got["level"] != nil {
		t.Fatal(got)
	}
}

func TestActivityRateSummary(t *testing.T) {
	f := newFixture(t)
	f.task("u1", "veg", "Vegetables", map[string]any{"habit": true, "habit_activity": true, "habit_step": 1})
	f.put("u1", "stat", "rate", map[string]any{"title": "Vegetables", "kind": "measured", "activity_id": "veg", "window_days": 1, "zero": 0, "hundred": 4})
	read := func() map[string]any { return f.mustCall(agent("u1"), "stat_summary", map[string]any{"id": "rate"}) }
	if got := read(); got["level"] != nil || got["included_days"] != 0 {
		t.Fatal(got)
	}
	f.mustCall(agent("u1"), "log_activity", map[string]any{"id": "veg", "amount": 2})
	if got := read(); got["level"] != 50.0 || got["included_days"] != 1 {
		t.Fatal(got)
	}
	f.mustCall(agent("u1"), "log_activity", map[string]any{"id": "veg", "set_total": 1})
	if got := read(); got["level"] != 25.0 {
		t.Fatal(got)
	}
}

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
