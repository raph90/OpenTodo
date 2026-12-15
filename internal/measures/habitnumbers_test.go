package measures

import (
	"encoding/json"
	"os"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func ent(fields map[string]any) opsync.Entity {
	e := opsync.Entity{}
	for k, v := range fields {
		e[k] = opsync.JSONOf(v)
	}
	return e
}

// The habit numbers of web/src/lib/measures.vectors.json, run in place.
func TestHabitNumberVectors(t *testing.T) {
	b, err := os.ReadFile("../../web/src/lib/measures.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var v struct {
		HabitNumbers struct {
			Rule, Due, Today, DoneFrom, DoneTo string
			Records                            map[string]string
			Cases                              []struct {
				Name, Ref, Date string
				Expect          float64
			}
		} `json:"habitNumbers"`
	}
	if err := json.Unmarshal(b, &v); err != nil {
		t.Fatal(err)
	}
	h := v.HabitNumbers
	if len(h.Cases) == 0 {
		t.Fatal("no cases")
	}
	const id = "series-1"
	series := ent(map[string]any{"id": id, "recurrence": h.Rule, "due": map[string]string{"date": h.Due}, "habit": true, "completed_at": nil, "deleted_at": nil})
	marks := map[string]string{}
	for d := h.DoneFrom; d <= h.DoneTo; d = habits.AddDays(d, 1) {
		marks[d] = "done"
	}
	for d, m := range h.Records {
		marks[d] = m
	}
	tasks := []opsync.Entity{series}
	for d, m := range marks {
		if m == "none" {
			continue
		}
		tasks = append(tasks, ent(map[string]any{"id": opsync.OccurrenceID(id, d), "series_id": id, "due": map[string]string{"date": d},
			"completed_at": 100, "skipped": m == "skipped" || m == "failed", "failed": m == "failed", "tiny": m == "tiny"}))
	}
	for _, c := range h.Cases {
		t.Run(c.Name, func(t *testing.T) {
			ref, ok := ParseHabitRef(c.Ref)
			if !ok {
				t.Fatalf("bad ref %q", c.Ref)
			}
			for _, r := range HabitSeries(ref, series, tasks, h.Today, habits.Options{}, "") {
				if r.Date == c.Date {
					if r.Value != c.Expect {
						t.Fatalf("got %v, want %v", r.Value, c.Expect)
					}
					return
				}
			}
			t.Fatalf("no reading on %s", c.Date)
		})
	}
}
