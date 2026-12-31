package sync

import (
	"context"
	"slices"
	"strings"
	"testing"
)

// goals 1.1: goal, goal_link, goal_metric_entry validation, personal-scope
// isolation, and per-field LWW convergence.
func TestGoalValidation(t *testing.T) {
	ok := [][3]string{
		{"goal", "title", `"Run a half marathon"`},
		{"goal", "title", `"` + strings.Repeat("é", 140) + `"`},
		{"goal", "title", `"enc:v1:` + strings.Repeat("A", 400) + `"`},
		{"goal", "start_date", `"2026-01-01"`},
		{"goal", "target_date", `"2026-06-30"`},
		{"goal", "pinned_to_today", `true`},
		{"goal", "success_percent", `80`},
		{"goal", "success_percent", `null`},
		{"goal", "counts_towards_parent", `true`},
		{"goal_link", "goal_id", `"g1"`},
		{"goal_link", "target_kind", `"habit"`},
		{"goal_link", "target_kind", `"goal"`},
		{"goal_link", "contributes", `false`},
		{"goal_link", "weight", `2`},
		{"goal_metric_entry", "date", `"2026-03-15"`},
		{"goal_metric_entry", "value", `72.5`},
		{"goal_metric_entry", "note", `"Morning weigh-in"`},
	}
	for _, tc := range ok {
		if err := Validate(op("x", tc[0], "id1", tc[1], tc[2], 100, "A")); err != nil {
			t.Errorf("%s.%s=%s refused: %v", tc[0], tc[1], tc[2], err)
		}
	}
	bad := [][3]string{
		{"goal", "title", `"   "`},
		{"goal", "title", `"` + strings.Repeat("x", 141) + `"`},
		{"goal", "title", `"line1\nline2"`},
		{"goal", "start_date", `"not-a-date"`},
		{"goal_metric_entry", "date", `"2026/03/15"`},
	}
	for _, tc := range bad {
		if err := Validate(op("x", tc[0], "id1", tc[1], tc[2], 100, "A")); err == nil {
			t.Errorf("%s.%s=%s accepted", tc[0], tc[1], tc[2])
		}
	}
}

func TestGoalIsPersonalAndConverges(t *testing.T) {
	ctx := context.Background()
	f := newSharing(t)
	f.add("alice", "bob", "editor")
	f.apply("alice", "A",
		f.op("goal", "g-a", "title", `"Run a half marathon"`),
		f.op("goal", "g-a", "start_date", `"2026-01-01"`),
		f.op("goal", "g-a", "target_date", `"2026-06-30"`),
		f.op("goal_link", "gl-a", "goal_id", `"g-a"`),
		f.op("goal_link", "gl-a", "target_kind", `"goal"`),
		f.op("goal_link", "gl-a", "contributes", `false`),
		f.op("goal_metric_entry", "gm-a", "goal_id", `"g-a"`),
	)
	ops, _ := f.pullAll("bob", "B", 0)
	for _, o := range ops {
		if o.Entity == "goal" || o.Entity == "goal_link" || o.Entity == "goal_metric_entry" {
			t.Fatalf("bob received a goal op: %+v", o)
		}
	}
	if res := f.apply("bob", "B", f.op("goal", "g-a", "title", `"Mine"`)); res.Applied != 0 {
		t.Fatalf("bob wrote alice's goal id: %+v", res)
	}
	if got := f.scopesOf("goal", "g-a"); !slices.Equal(got, []string{"user:alice"}) {
		t.Fatalf("goal lives in %v", got)
	}

	s := newTestService(t)
	mustApply(t, s, "u1", op("c1", "goal", "g1", "title", `"Run 10k"`, 100, "phone"))
	mustApply(t, s, "u1", op("c2", "goal", "g1", "pinned_to_today", `true`, 300, "phone"))
	mustApply(t, s, "u1", op("l1", "goal", "g1", "title", `"Run half marathon"`, 250, "laptop"))
	e, err := s.Get(ctx, "u1", "goal", "g1")
	if err != nil || e == nil {
		t.Fatal(e, err)
	}
	if string(e["title"]) != `"Run half marathon"` || string(e["pinned_to_today"]) != `true` {
		t.Fatalf("goal = %v", e)
	}
}

func TestHabitStartDateSync(t *testing.T) {
	s := newTestService(t)
	ctx := context.Background()
	mustApply(t, s, "u1", op("a", "task", "h", "habit", `true`, 100, "phone"))
	check := func(want string) {
		t.Helper()
		row, err := s.Get(ctx, "u1", "task", "h")
		if err != nil || row == nil || row.String("habit_start_date") != want || IsNull(row["habit_start_date"]) != (want == "") {
			t.Fatalf("start = %s, want %q: %v", row["habit_start_date"], want, err)
		}
	}
	check("")
	mustApply(t, s, "u1", op("b", "task", "h", "habit_start_date", `"2026-10-10"`, 300, "phone"))
	mustApply(t, s, "u1", op("c", "task", "h", "habit_start_date", `"2026-10-09"`, 200, "laptop"))
	mustApply(t, s, "u1", op("d", "task", "h", "title", `"Read"`, 400, "laptop"))
	check("2026-10-10")
	var exported []Entity
	err := s.EachExportPage(ctx, "u1", "task", func(page []Entity) error {
		exported = append(exported, page...)
		return nil
	})
	if err != nil || len(exported) != 1 || exported[0].String("habit_start_date") != "2026-10-10" || exported[0].String("title") != "Read" {
		t.Fatalf("export: %v, %v", exported, err)
	}
	mustApply(t, s, "u1", op("e", "task", "h", "habit_start_date", `null`, 500, "phone"))
	check("")
}

func TestRollingStatOfflineEdits(t *testing.T) {
	s := newTestService(t)
	mustApply(t, s, "u1", op("a", "stat", "s1", "kind", `"measured"`, 100, "phone"))
	for field, want := range map[string]string{"activity_id": "null", "confirmation_habit_id": "null", "window_days": "14", "rate_period": `"day"`} {
		if got := Schema["stat"][field].Default; got != want {
			t.Errorf("%s defaults to %q, want %q", field, got, want)
		}
	}
	mustApply(t, s, "u1", op("b", "stat", "s1", "activity_id", `"veg"`, 200, "phone"))
	mustApply(t, s, "u1", op("c", "stat", "s1", "window_days", `28`, 400, "phone"))
	mustApply(t, s, "u1", op("d", "stat", "s1", "confirmation_habit_id", `"done"`, 300, "laptop"))
	e, err := s.Get(context.Background(), "u1", "stat", "s1")
	if err != nil || string(e["activity_id"]) != `"veg"` || string(e["confirmation_habit_id"]) != `"done"` || string(e["window_days"]) != "28" {
		t.Fatalf("merged stat: %s, %v", e, err)
	}
}

func TestHabitMeasureLinksStayPersonal(t *testing.T) {
	f := newSharing(t)
	f.add("alice", "bob", "editor")
	f.apply("alice", "A", f.op("task", "t1", "habit", `true`))
	for _, id := range []string{"weight", "training"} {
		result := f.apply("alice", "A",
			f.op("effect", "link-"+id, "source_kind", `"habit"`),
			f.op("effect", "link-"+id, "source_id", `"t1"`),
			f.op("effect", "link-"+id, "target_kind", `"measure"`),
			f.op("effect", "link-"+id, "target_id", `"`+id+`"`),
			f.op("effect", "link-"+id, "preset", `30`),
			f.op("goal_metric_entry", "entry-"+id, "measure_id", `"`+id+`"`),
		)
		if result.Applied != 6 {
			t.Fatalf("habit measure ops: %+v", result)
		}
	}
	ops, _ := f.pullAll("bob", "B", 0)
	for _, o := range ops {
		if o.Entity == "effect" || o.Entity == "goal_metric_entry" {
			t.Fatalf("project editor received a private %s op", o.Entity)
		}
	}
}
