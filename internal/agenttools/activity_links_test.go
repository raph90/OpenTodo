package agenttools

import (
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func TestSplitTaskActivityLink(t *testing.T) {
	f := activityFixture(t)
	f.task("u1", "walk", "Walk", map[string]any{"recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.put("u1", "effect", "link", map[string]any{"source_kind": "task", "source_id": "walk", "target_kind": "activity", "target_id": "choc"})
	from := opsync.SplitFrom{Series: "walk", Date: "2026-10-13"}
	piece := opsync.PieceID(from.Series, from.Date)
	cs := ChangeSet{{Entity: "task", EntityID: piece, Create: true, Patch: opsync.Entity{"split_from": raw(from), "recurrence": raw("every day"), "created_at": raw(1000)}}}
	plan, err := f.reg.LinkedCompletions(t.Context(), agent("u1"), cs)
	if err != nil || len(plan) != 1 {
		t.Fatalf("split: %v, %v", plan, err)
	}
	link := plan[0]
	fields := opsync.Entity(link.Patch)
	if link.Entity != "effect" || !link.Create || link.EntityID != ids.NameID("task-activity", "u1:"+piece) ||
		fields.String("source_id") != piece || fields.String("target_id") != "choc" {
		t.Fatalf("wrong copy: %v", link)
	}
	f.put("u1", "effect", "link", map[string]any{"deleted_at": 1})
	if plan, err := f.reg.LinkedCompletions(t.Context(), agent("u1"), cs); err != nil || len(plan) != 0 {
		t.Fatalf("removed link copied: %v, %v", plan, err)
	}
}

func TestDeletedHabitActivityLink(t *testing.T) {
	f := activityFixture(t)
	f.task("u1", "lift", "Lift", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.put("u1", "effect", "link", map[string]any{"source_kind": "habit", "source_id": "lift", "target_kind": "activity", "target_id": "choc"})
	log := func(state string, want float64) {
		t.Helper()
		f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "lift", "state": state})
		rows, err := f.sync.List(t.Context(), "u1", "habit_tally", false)
		if err != nil {
			t.Fatal(err)
		}
		if got := habits.ActivityTotals("choc", rows)["2026-10-12"]; got != want {
			t.Errorf("%s: got %v, want %v", state, got, want)
		}
	}
	log("done", 45)
	f.put("u1", "effect", "link", map[string]any{"deleted_at": 1})
	log("clear", 25)
	log("done", 25)
}

func TestTaskActivityLinkLogicalDay(t *testing.T) {
	f := activityFixture(t)
	f.put("u1", "user_prefs", "me", map[string]any{"day_start": "04:00"})
	f.task("u1", "walk", "Walk", nil)
	f.task("u1", "lift", "Lift", map[string]any{"habit": true, "habit_amount": 2, "recurrence": "every day", "due": map[string]any{"date": "2026-10-11"}})
	f.put("u1", "effect", "walk-link", map[string]any{"source_kind": "task", "source_id": "walk", "target_kind": "activity", "target_id": "choc"})
	f.put("u1", "effect", "lift-link", map[string]any{"source_kind": "habit", "source_id": "lift", "target_kind": "activity", "target_id": "choc", "trigger": "check_in"})
	f.mustCall(agent("u1"), "complete_tasks", map[string]any{"ids": []string{"walk"}, "timezone": "Pacific/Honolulu"})
	rows, err := f.sync.List(t.Context(), "u1", "habit_tally", false)
	if err != nil {
		t.Fatal(err)
	}
	for id, want := range map[string]float64{"choc": 20, "lift": 2} {
		if got := habits.ActivityTotals(id, rows)["2026-10-11"]; got != want {
			t.Errorf("%s: got %v, want %v on the previous day", id, got, want)
		}
	}
}

func TestHabitActivityLinks(t *testing.T) {
	f := activityFixture(t)
	c := agent("u1")
	f.task("u1", "lift", "Lift", map[string]any{"habit": true, "habit_amount": 2, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.put("u1", "effect", "link", map[string]any{"source_kind": "habit", "source_id": "lift", "target_kind": "activity", "target_id": "choc"})
	check := func(want float64) {
		t.Helper()
		if got := f.mustCall(c, "list_activities", nil)["activities"].([]map[string]any)[0]["today"]; got != want {
			t.Fatalf("today %v; want %v", got, want)
		}
	}
	for _, want := range []float64{25, 45, 45} {
		f.mustCall(c, "log_habit", map[string]any{"id": "lift", "amount": 1})
		check(want)
	}
	f.mustCall(c, "log_habit", map[string]any{"id": "lift", "set_amount": 0})
	check(25)
	f.put("u1", "effect", "link", map[string]any{"trigger": "check_in"})
	f.mustCall(c, "log_activity", map[string]any{"id": "choc"})
	check(45)
	f.mustCall(c, "log_habit", map[string]any{"id": "lift", "amount": 1})
	check(45)
	tallies, err := f.sync.List(t.Context(), "u1", "habit_tally", false)
	if err != nil || habits.ActivityTotals("lift", tallies)["2026-10-12"] != 3 {
		t.Fatalf("reverse log must fill two steps, then one more: %v %v", tallies, err)
	}
	if got := f.mustCall(agent("u2"), "list_activities", nil)["activities"].([]map[string]any); len(got) != 0 {
		t.Fatalf("private logs leaked: %v", got)
	}
}

func TestLinkedHabitExclusions(t *testing.T) {
	for _, hidden := range []string{"series", "occurrence"} {
		f := activityFixture(t)
		f.reg.exclusions = NewExclusions(f.sync.DB())
		f.put("u1", "project", "private", map[string]any{"name": "Private", "created_at": 1})
		if err := f.reg.exclusions.Set(t.Context(), "u1", "private", true, nil); err != nil {
			t.Fatal(err)
		}
		f.task("u1", "walk", "Walk", nil)
		fields := map[string]any{"habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}}
		if hidden == "series" {
			fields["project_id"] = "private"
		}
		f.task("u1", "move", "Move", fields)
		if hidden == "occurrence" {
			f.task("u1", opsync.OccurrenceID("move", "2026-10-12"), "Private exception", map[string]any{"project_id": "private", "series_id": "move", "occurrence_date": "2026-10-12"})
		}
		f.put("u1", "effect", "walk-link", map[string]any{"source_kind": "task", "source_id": "walk", "target_kind": "activity", "target_id": "choc"})
		f.put("u1", "effect", "move-link", map[string]any{"source_kind": "habit", "source_id": "move", "target_kind": "activity", "target_id": "choc", "trigger": "check_in"})
		plan, err := f.reg.LinkedCompletions(t.Context(), agent("u1"), ChangeSet{{Entity: "task", EntityID: "walk", Patch: opsync.Entity{"completed_at": raw(stamp())}}})
		if err != nil || len(plan) != 1 || plan[0].Entity != "habit_tally" {
			t.Fatalf("excluded %s: want only the task serving, got %+v, %v", hidden, plan, err)
		}
	}
}

func TestDirectActivityLinksShareDailyProgress(t *testing.T) {
	f := activityFixture(t)
	f.task("u1", "lift", "Lift", map[string]any{"habit": true, "habit_amount": 2, "recurrence": "every day", "due": map[string]any{"date": "2026-10-11"}})
	f.put("u1", "effect", "lift-link", map[string]any{"source_kind": "habit", "source_id": "lift", "target_kind": "activity", "target_id": "choc", "trigger": "check_in"})
	rows := map[string]opsync.Entity{}
	for _, date := range []string{"2026-10-11", "2026-10-12"} {
		for _, token := range []string{"first", "second"} {
			plan, err := f.reg.PlanActivityLog(t.Context(), "u1", token, false, "choc", []byte(`{"date":"`+date+`"}`))
			if err != nil {
				t.Fatal(err)
			}
			for _, ch := range plan.Changes {
				if ch.Entity == "habit_tally" {
					rows[ch.EntityID] = ch.Patch
				}
			}
		}
		var tallies []opsync.Entity
		for _, row := range rows {
			tallies = append(tallies, row)
		}
		for id, want := range map[string]float64{"choc": 40, "lift": 2} {
			if got := habits.ActivityTotals(id, tallies)[date]; got != want {
				t.Errorf("%s %s: got %v, want %v", date, id, got, want)
			}
		}
	}
}

func TestDirectActivityFillSurvivesEitherWithdrawal(t *testing.T) {
	f := activityFixture(t)
	f.task("u1", "lift", "Lift", map[string]any{"habit": true, "habit_amount": 2, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.put("u1", "effect", "lift-link", map[string]any{"source_kind": "habit", "source_id": "lift", "target_kind": "activity", "target_id": "choc", "trigger": "check_in"})
	c := agent("u1")
	for range 2 {
		f.mustCall(c, "log_activity", map[string]any{"id": "choc"})
	}
	f.mustCall(c, "log_activity", map[string]any{"id": "choc", "set_total": 70})
	rows, err := f.sync.List(t.Context(), "u1", "habit_tally", false)
	if err != nil {
		t.Fatal(err)
	}
	var fills []opsync.Entity
	for _, row := range rows {
		if row.String("series_id") == "lift" {
			fills = append(fills, row)
		}
	}
	if len(fills) != 2 {
		t.Fatalf("want two independent contributions, got %d", len(fills))
	}
	for i := range fills {
		fills[i]["deleted_at"] = raw(123)
		if got := habits.AmountsOf(map[string]bool{"lift": true}, fills)["2026-10-12"]; got != 2 {
			t.Fatalf("withdrawing contribution %d left %v", i, got)
		}
		fills[i]["deleted_at"] = nullRaw
	}
	f.mustCall(c, "log_habit", map[string]any{"id": "lift", "set_amount": 1})
	rows, err = f.sync.List(t.Context(), "u1", "habit_tally", false)
	if err != nil {
		t.Fatal(err)
	}
	if got := habits.AmountsOf(map[string]bool{"lift": true}, rows)["2026-10-12"]; got != 1 {
		t.Fatalf("correction left %v", got)
	}
}

func TestTaskActivityLinksShareDailyProgress(t *testing.T) {
	f := activityFixture(t)
	f.task("u1", "lift", "Lift", map[string]any{"habit": true, "habit_amount": 2, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.put("u1", "effect", "lift-link", map[string]any{"source_kind": "habit", "source_id": "lift", "target_kind": "activity", "target_id": "choc", "trigger": "check_in"})
	rows := map[string]opsync.Entity{}
	for _, id := range []string{"walk", "run"} {
		f.task("u1", id, id, nil)
		f.put("u1", "effect", id+"-link", map[string]any{"source_kind": "task", "source_id": id, "target_kind": "activity", "target_id": "choc"})
		plan, err := f.reg.LinkedCompletions(t.Context(), agent("u1"), ChangeSet{{Entity: "task", EntityID: id, Patch: opsync.Entity{"completed_at": raw(stamp())}}})
		if err != nil {
			t.Fatal(err)
		}
		for _, ch := range plan {
			if ch.Entity == "habit_tally" {
				rows[ch.EntityID] = ch.Patch
			}
		}
	}
	var tallies []opsync.Entity
	for _, row := range rows {
		tallies = append(tallies, row)
	}
	for id, want := range map[string]float64{"choc": 40, "lift": 2} {
		if got := habits.ActivityTotals(id, tallies)["2026-10-12"]; got != want {
			t.Errorf("%s: got %v, want %v", id, got, want)
		}
	}
}

func TestTaskActivityLinks(t *testing.T) {
	for _, trigger := range []string{"", "check_in"} {
		f := activityFixture(t)
		c := agent("u1")
		f.task("u1", "walk", "Walk", nil)
		f.task("u1", "lift", "Lift", map[string]any{"habit": true, "habit_amount": 2, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
		f.put("u1", "effect", "walk-link", map[string]any{"source_kind": "task", "source_id": "walk", "target_kind": "activity", "target_id": "choc"})
		f.put("u1", "effect", "lift-link", map[string]any{"source_kind": "habit", "source_id": "lift", "target_kind": "activity", "target_id": "choc", "trigger": trigger})
		for _, tool := range []string{"complete_tasks", "complete_tasks", "reopen_tasks"} {
			f.mustCall(c, tool, map[string]any{"ids": []string{"walk"}})
			tallies, err := f.sync.List(t.Context(), "u1", "habit_tally", false)
			if err != nil {
				t.Fatal(err)
			}
			want := 45.0
			if tool == "reopen_tasks" {
				want = 25
			}
			if got := habits.ActivityTotals("choc", tallies)["2026-10-12"]; got != want {
				t.Fatalf("%s: got %v, want %v", tool, got, want)
			}
			if got := habits.ActivityTotals("lift", tallies)["2026-10-12"]; (got == 2) != (trigger == "check_in") {
				t.Fatalf("reverse %q: %v", trigger, got)
			}
		}
		if trigger == "check_in" {
			c.TokenID = "other"
			f.mustCall(c, "log_habit", map[string]any{"id": "lift", "set_amount": 1})
			rows, err := f.sync.List(t.Context(), "u1", "habit_tally", false)
			if err != nil {
				t.Fatal(err)
			}
			if amount := habits.ActivityTotals("lift", rows)["2026-10-12"]; amount != 1 {
				t.Fatalf("correcting task progress from another device: got %v, want 1", amount)
			}
		}
	}
}

func TestRecurringTaskActivityLinks(t *testing.T) {
	f := activityFixture(t)
	f.task("u1", "walk", "Walk", map[string]any{"recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.put("u1", "effect", "walk-link", map[string]any{"source_kind": "task", "source_id": "walk", "target_kind": "activity", "target_id": "choc"})
	for range 2 {
		f.mustCall(agent("u1"), "complete_tasks", map[string]any{"ids": []string{"walk"}})
	}
	rows, err := f.sync.List(t.Context(), "u1", "habit_tally", false)
	if err != nil {
		t.Fatal(err)
	}
	if got := habits.ActivityTotals("choc", rows)["2026-10-12"]; got != 65 {
		t.Fatalf("two occurrences and a manual entry: got %v", got)
	}
	f.put("u1", "effect", "walk-link", map[string]any{"target_id": "chores"})
	f.mustCall(agent("u1"), "reopen_tasks", map[string]any{"ids": []string{opsync.OccurrenceID("walk", "2026-10-12")}})
	rows, err = f.sync.List(t.Context(), "u1", "habit_tally", false)
	if err != nil {
		t.Fatal(err)
	}
	if got := habits.ActivityTotals("choc", rows)["2026-10-12"]; got != 45 {
		t.Fatalf("one occurrence and a manual entry after relinking: got %v", got)
	}
}
