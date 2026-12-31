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

func TestActivityLinkOfflineMoves(t *testing.T) {
	f := activityFixture(t)
	f.task("u1", "lift", "Lift", map[string]any{"habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-10-12"}})
	f.put("u1", "effect", "link", map[string]any{"source_kind": "habit", "source_id": "lift", "target_kind": "activity", "target_id": "choc"})
	f.task("u1", opsync.OccurrenceID("lift", "2026-10-12"), "Lift", map[string]any{"series_id": "lift", "occurrence_date": "2026-10-12", "completed_at": 1})
	const device = "moved:2026-10-12:habit:lift"
	for _, date := range []string{"2026-10-10", "2026-10-11"} {
		f.put("u1", "habit_tally", habits.TallyID("choc", date, device), map[string]any{"series_id": "choc", "date": date, "device": device, "count": 20})
	}
	f.mustCall(agent("u1"), "log_habit", map[string]any{"id": "lift", "state": "clear"})
	rows, err := f.sync.List(t.Context(), "u1", "habit_tally", false)
	if err != nil {
		t.Fatal(err)
	}
	totals := habits.ActivityTotals("choc", rows)
	if totals["2026-10-10"] != 0 || totals["2026-10-11"] != 0 || totals["2026-10-12"] != 25 {
		t.Fatalf("expected only manual progress, got %v", totals)
	}
}

func TestOpenProposalNewHabitProgress(t *testing.T) {
	f := activityFixture(t)
	c := agent("u1")
	created, err := f.reg.Plan(t.Context(), c, "create_tasks", raw(map[string]any{"items": []any{map[string]any{
		"title": "Lift", "recurrence": "every day", "habit": true, "habit_amount": 2,
	}}}), nil)
	if err != nil {
		t.Fatal(err)
	}
	series := created.Changes[0]
	log, err := f.reg.Plan(t.Context(), c, "log_habit", raw(map[string]any{"id": series.EntityID, "amount": 1}), created.Changes)
	if err != nil {
		t.Fatal(err)
	}
	if len(log.Changes) != 1 || log.Changes[0].Entity != "habit_tally" {
		t.Fatalf("expected partial progress: %v", log.Changes)
	}
	instance := Change{Entity: "habit_instance", EntityID: "morning", Create: true, Patch: opsync.Entity{"series_id": raw(series.EntityID), "outcome": raw("done")}}
	draft := ChangeSet{log.Changes[0], instance, series}
	kept, dropped, err := f.reg.OpenProposal(t.Context(), "u1", draft)
	if err != nil || dropped != 0 || len(kept) != 3 || kept[0].EntityID != log.Changes[0].EntityID || kept[1].EntityID != instance.EntityID {
		t.Fatalf("progress lost or reordered: %v, dropped %d, err %v", kept, dropped, err)
	}
	series.Patch["invalid"] = raw(true)
	if _, dropped, err := f.reg.OpenProposal(t.Context(), "u1", draft); err != nil || dropped != 3 {
		t.Fatalf("accepted progress for invalid series: dropped %d, err %v", dropped, err)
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

func TestActivityLinkReactivatedServing(t *testing.T) {
	for _, kind := range []string{"task", "habit"} {
		f := activityFixture(t)
		f.task("u1", "walk", "Walk", map[string]any{"habit": kind == "habit", "due": map[string]string{"date": "2026-10-12"}})
		f.put("u1", "effect", "link", map[string]any{"source_kind": kind, "source_id": "walk", "target_kind": "activity", "target_id": "choc"})
		device := kind + ":walk"
		origin := habits.TallyID("choc", "2026-10-12", device)
		revision := stamp() + 1000
		f.put("u1", "habit_tally", "moved", map[string]any{"series_id": "choc", "date": "2026-10-11", "device": "moved:2026-10-12:" + device,
			"count": 3, "log_origin": origin, "log_revision": revision, "deleted_at": 1000})
		plan, err := f.reg.LinkedCompletions(t.Context(), agent("u1"), ChangeSet{{Entity: "task", EntityID: "walk", Patch: opsync.Entity{"completed_at": raw(2000)}}})
		if err != nil || len(plan) != 1 || plan[0].EntityID != origin || opsync.Entity(plan[0].Patch).Number("log_revision") <= float64(revision) {
			t.Errorf("%s: reactivated serving must beat the moved revision, got %+v, %v", kind, plan, err)
		}
	}
}

func TestActivityLinkMovedServing(t *testing.T) {
	for _, kind := range []string{"task", "habit"} {
		f := activityFixture(t)
		f.task("u1", "walk", "Walk", map[string]any{"completed_at": 1000, "habit": kind == "habit", "due": map[string]string{"date": "2026-10-12"}})
		f.put("u1", "effect", "link", map[string]any{"source_kind": kind, "source_id": "walk", "target_kind": "activity", "target_id": "choc"})
		device := "moved:2026-10-12:" + kind + ":walk"
		id := habits.TallyID("choc", "2026-10-11", device)
		f.put("u1", "habit_tally", id, map[string]any{"series_id": "choc", "date": "2026-10-11", "device": device, "count": 3})
		plan, err := f.reg.LinkedCompletions(t.Context(), agent("u1"), ChangeSet{{Entity: "task", EntityID: "walk", Patch: opsync.Entity{"completed_at": nullRaw}}})
		if err != nil || len(plan) != 1 || plan[0].EntityID != id || !opsync.Entity(plan[0].Patch).Deleted() || opsync.Entity(plan[0].Patch).Number("log_revision") <= 0 {
			t.Errorf("%s: want only the moved entry removed, got %+v, %v", kind, plan, err)
		}
	}
}

func TestActivityLinkDraft(t *testing.T) {
	f := activityFixture(t)
	c := agent("u1")
	const date = "2026-10-12"
	f.task("u1", "walk", "Walk", nil)
	f.put("u1", "effect", "walk-link", map[string]any{"source_kind": "task", "source_id": "walk", "target_kind": "activity", "target_id": "choc"})
	f.task("u1", "goal", "Goal", map[string]any{"habit": true, "recurrence": "every day", "habit_amount": 3, "due": map[string]string{"date": date}})
	f.task("u1", "timed", "Timed", map[string]any{"habit": true, "recurrence": "every day", "habit_times": []string{"08:00", "20:00"}, "due": map[string]string{"date": date}})
	for _, id := range []string{"goal", "timed"} {
		f.put("u1", "effect", id+"-link", map[string]any{"source_kind": "habit", "source_id": id, "target_kind": "activity", "target_id": "choc", "trigger": "check_in"})
	}
	morning := ids.NameID("habit-instance", "timed:"+date+":08:00")
	draft := ChangeSet{
		{Entity: "habit_instance", EntityID: morning, Create: true, Patch: opsync.Entity{"outcome": raw("tiny")}},
		{Entity: "habit_tally", EntityID: "step", Create: true, Patch: opsync.Entity{"series_id": raw("goal"), "date": raw(date), "device": raw("phone"), "count": raw(1)}},
	}
	args := raw(map[string]any{"ids": []string{"walk"}})
	p, err := f.reg.Plan(t.Context(), c, "complete_tasks", args, draft)
	if err != nil {
		t.Fatal(err)
	}
	var amount float64
	for _, ch := range p.Changes {
		if ch.EntityID == morning {
			t.Error("overwrote the proposed tiny check-in")
		}
		if ch.Entity == "habit_tally" && opsync.Entity(ch.Patch).String("series_id") == "goal" {
			amount = opsync.Entity(ch.Patch).Number("count")
		}
	}
	if amount != 2 {
		t.Errorf("proposed amount %v, want 2", amount)
	}
	p, err = f.reg.Plan(t.Context(), c, "reopen_tasks", args, append(draft, p.Changes...))
	if err != nil {
		t.Fatal(err)
	}
	for _, ch := range p.Changes {
		if ch.EntityID == habits.TallyID("choc", date, "task:walk") && opsync.Entity(ch.Patch).Deleted() {
			return
		}
	}
	t.Fatal("the earlier serving was not retracted")
}

func TestOverdueActivityLink(t *testing.T) {
	f := activityFixture(t)
	for _, id := range []string{"plain", "amount"} {
		fields := map[string]any{"habit": true, "recurrence": "every day", "due": map[string]string{"date": "2026-10-11"}}
		if id == "amount" {
			fields["habit_amount"] = 2
		}
		f.task("u1", id, id, fields)
		f.put("u1", "effect", id+"-link", map[string]any{"source_kind": "habit", "source_id": id, "target_kind": "activity", "target_id": "choc", "trigger": "check_in"})
	}
	f.mustCall(agent("u1"), "log_activity", map[string]any{"id": "choc"})
	for _, id := range []string{"plain", "amount"} {
		for _, date := range []string{"2026-10-11", "2026-10-12"} {
			row, err := f.sync.Get(t.Context(), "u1", "task", opsync.OccurrenceID(id, date))
			if err != nil || (row.Number("completed_at") > 0) != (date == "2026-10-12") {
				t.Errorf("%s on %s: completed_at=%v, err=%v", id, date, row.Number("completed_at"), err)
			}
		}
	}
	rows, err := f.sync.List(t.Context(), "u1", "habit_tally", false)
	if err != nil || habits.ActivityTotals("amount", rows)["2026-10-12"] != 2 {
		t.Fatalf("amount totals: %v, err=%v", habits.ActivityTotals("amount", rows), err)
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
