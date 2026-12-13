package habits

import (
	"errors"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// habit-measure 2.1: a value alone logs the day done and carries the number; a
// kept day gets the number only; skipped, clear and habits without a measure refuse.
func TestPlanValue(t *testing.T) {
	const today = "2026-03-10"
	measured := func(records map[string]string) []opsync.Entity {
		tasks := rows("every day", today, records, nil)
		tasks[0]["habit_measure"] = opsync.JSONOf(true)
		tasks[0]["habit_unit"] = opsync.JSONOf("pages")
		return tasks
	}
	valueOn := func(ws []Write, id string) *float64 {
		for _, w := range ws {
			if w.ID == id {
				if raw, ok := w.Patch["habit_value"]; ok {
					n := opsync.NumberOf(raw)
					return &n
				}
			}
		}
		return nil
	}

	t.Run("value alone on today logs done with the value", func(t *testing.T) {
		tasks := measured(nil)
		ws, err := PlanValue(series, tasks[0], tasks, today, "", "", 25, 1000, today)
		if err != nil {
			t.Fatal(err)
		}
		rec := opsync.OccurrenceID(series, today)
		if v := valueOn(ws, rec); v == nil || *v != 25 {
			t.Fatalf("record value = %v in %+v", v, ws)
		}
		if valueOn(ws, series) != nil {
			t.Fatal("the series carries the value")
		}
	})

	t.Run("a kept past day gets only the value", func(t *testing.T) {
		tasks := measured(map[string]string{"2026-03-08": "done"})
		ws, err := PlanValue(series, tasks[0], tasks, "2026-03-08", "", "", 18, 1000, today)
		if err != nil {
			t.Fatal(err)
		}
		if len(ws) != 1 || len(ws[0].Patch) != 1 || *valueOn(ws, opsync.OccurrenceID(series, "2026-03-08")) != 18 {
			t.Fatalf("writes = %+v", ws)
		}
	})

	t.Run("an unkept past day is logged done with the value", func(t *testing.T) {
		tasks := measured(map[string]string{"2026-03-05": "done"})
		ws, err := PlanValue(series, tasks[0], tasks, "2026-03-09", "", "", 7.5, 1000, today)
		if err != nil {
			t.Fatal(err)
		}
		rec := opsync.OccurrenceID(series, "2026-03-09")
		if v := valueOn(ws, rec); v == nil || *v != 7.5 || !ws[0].Create {
			t.Fatalf("writes = %+v", ws)
		}
	})

	t.Run("refusals", func(t *testing.T) {
		tasks := measured(nil)
		for _, state := range []string{LogSkipped, LogClear} {
			if _, err := PlanValue(series, tasks[0], tasks, today, state, "", 1, 1000, today); !errors.Is(err, ErrValueState) {
				t.Fatalf("%s: err = %v", state, err)
			}
		}
		plain := rows("every day", today, nil, nil)
		if _, err := PlanValue(series, plain[0], plain, today, "", "", 1, 1000, today); !errors.Is(err, ErrNoMeasure) {
			t.Fatalf("plain habit: err = %v", err)
		}
		amount := measured(nil)
		amount[0]["habit_amount"] = opsync.JSONOf(8)
		if _, err := PlanValue(series, amount[0], amount, today, "", "", 1, 1000, today); !errors.Is(err, ErrNoMeasure) {
			t.Fatalf("amount habit: err = %v", err)
		}
		if _, err := PlanValue(series, tasks[0], tasks, "2026-03-11", "", "", 1, 1000, today); !errors.Is(err, ErrFuture) {
			t.Fatalf("future: err = %v", err)
		}
	})

	t.Run("days report the value and the habit its measure", func(t *testing.T) {
		tasks := measured(map[string]string{"2026-03-08": "done"})
		for _, r := range tasks {
			if r.String("id") == opsync.OccurrenceID(series, "2026-03-08") {
				r["habit_value"] = opsync.JSONOf(32)
			}
		}
		h := View(series, tasks[0], tasks, today, nil, Options{})
		if !h.Measure || h.Untrusted.Unit != "pages" {
			t.Fatalf("habit = %+v", h)
		}
		var got *float64
		for _, d := range DaysView(series, tasks[0], tasks, "2026-03-01", today, today, nil, Options{}) {
			if d.Date == "2026-03-08" {
				got = d.Value
			}
		}
		if got == nil || *got != 32 {
			t.Fatalf("day value = %v", got)
		}
	})
}
