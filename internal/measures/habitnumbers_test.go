package measures

import (
	"encoding/json"
	"maps"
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
		HabitNumbers       habitNumberFixture `json:"habitNumbers"`
		HabitNumbersWeekly habitNumberFixture `json:"habitNumbersWeekly"`
	}
	if err := json.Unmarshal(b, &v); err != nil {
		t.Fatal(err)
	}
	for _, h := range []habitNumberFixture{v.HabitNumbers, v.HabitNumbersWeekly} {
		if len(h.Cases) == 0 {
			t.Fatal("no cases")
		}
		runHabitNumberFixture(t, h)
	}
}

type habitNumberFixture struct {
	Rule, Due, Today, DoneFrom, DoneTo string
	Records                            map[string]string
	Cases                              []struct {
		Name, Ref, Date string
		Expect          float64
	}
}

func runHabitNumberFixture(t *testing.T, h habitNumberFixture) {
	t.Helper()
	const id = "series-1"
	series := ent(map[string]any{"id": id, "recurrence": h.Rule, "due": map[string]string{"date": h.Due}, "habit": true, "completed_at": nil, "deleted_at": nil})
	marks := map[string]string{}
	for d := h.DoneFrom; d != "" && d <= h.DoneTo; d = habits.AddDays(d, 1) {
		marks[d] = "done"
	}
	maps.Copy(marks, h.Records)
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

func TestExplicitStartPreservesHistoricalStrength(t *testing.T) {
	const start = "2026-03-01"
	const today = "2026-12-15"
	h := ent(map[string]any{"id": "h", "habit": true, "recurrence": "every day until 2026-03-31", "due": map[string]string{"date": today}})
	rows := []opsync.Entity{h}
	for i := range 31 {
		date := habits.AddDays(start, i)
		rows = append(rows, ent(map[string]any{"id": opsync.OccurrenceID("h", date), "series_id": "h", "due": map[string]string{"date": date}, "completed_at": 1}))
	}
	ref := HabitRef{SeriesID: "h", Number: "strength"}
	before := HabitSeries(ref, h, rows, today, habits.Options{}, "")
	h["habit_start_date"] = opsync.JSONOf(start)
	after := HabitSeries(ref, h, rows, today, habits.Options{}, "")
	if len(after) != len(before) || len(after) < 15 || after[14].Value != 55 {
		t.Fatalf("expected March 15 strength 55, got %v readings", len(after))
	}
	for i, r := range before {
		if after[i].Date != r.Date || after[i].Value != r.Value {
			t.Fatalf("%s: %v instead of %v", r.Date, after[i].Value, r.Value)
		}
	}
}

func BenchmarkExplicitHabitHistory(b *testing.B) {
	const today = "2026-10-12"
	h := ent(map[string]any{"id": "h", "habit": true, "recurrence": "every day", "due": map[string]string{"date": today}, "habit_start_date": "2024-01-01"})
	for b.Loop() {
		got := HabitSeries(HabitRef{SeriesID: "h", Number: "strength", Weeks: 1}, h, []opsync.Entity{h}, today, habits.Options{}, "")
		if len(got) < 1000 || got[0].Date != "2024-01-01" || got[len(got)-1].Date != today {
			b.Fatal("incomplete history")
		}
	}
}

func TestHabitRateFromExplicitHistory(t *testing.T) {
	const today = "2026-10-12"
	h := ent(map[string]any{"id": "h", "habit": true, "recurrence": "every day", "due": map[string]string{"date": today}, "habit_start_date": "2026-10-11"})
	got := HabitSeries(HabitRef{SeriesID: "h", Number: "rate", Weeks: 1}, h, []opsync.Entity{h}, today, habits.Options{}, "")
	if len(got) == 0 || got[len(got)-1].Value != 0 {
		t.Fatalf("missing rate for yesterday's missed day: %v", got)
	}
}

func TestBackfilledNumbersAfterClearingStart(t *testing.T) {
	const date = "2026-01-01"
	root := ent(map[string]any{"id": "root", "habit": true, "recurrence": "every day", "habit_start_date": date})
	tasks := []opsync.Entity{root}
	last := root
	for i := 1; i <= opsync.MaxPieces; i++ {
		d := habits.AddDays(date, i)
		parent := last.String("id")
		last = ent(map[string]any{"id": opsync.PieceID(parent, d), "habit": true, "recurrence": "every day",
			"due": map[string]string{"date": d}, "split_from": map[string]string{"series": parent, "date": d}})
		tasks = append(tasks, last)
	}
	tally := ent(map[string]any{"id": "t", "series_id": "root", "date": date, "device": "phone", "count": 2})
	tasks = append(tasks, ent(map[string]any{"id": opsync.OccurrenceID("root", date), "series_id": "root",
		"due": map[string]string{"date": date}, "completed_at": 1, "habit_value": 7}))
	root["habit_start_date"] = opsync.JSONOf(nil)
	for kind, want := range map[string]float64{"amount": 2, "value": 7} {
		ref := HabitRef{SeriesID: last.String("id"), Number: kind, Weeks: 1}
		got := HabitSeries(ref, last, tasks, "2026-02-20", habits.Options{Tallies: []opsync.Entity{tally}}, "")
		if len(got) == 0 || got[0].Date != date || got[0].Value != want {
			t.Fatalf("%s reading missing from original series: %v", kind, got)
		}
	}
}

// A day logged short of its amount has a tally and no record: the history
// starts there, as on the web (PR #78 review).
func TestHabitSeriesStartsOnAPartialDay(t *testing.T) {
	const id = "read-1"
	series := ent(map[string]any{"id": id, "recurrence": "every day", "due": map[string]string{"date": "2026-12-15"}, "habit": true,
		"habit_amount": 30, "habit_unit": "min", "completed_at": nil, "deleted_at": nil})
	tally := ent(map[string]any{"id": "t1", "series_id": id, "date": "2026-12-13", "device": "d", "count": 10, "deleted_at": nil})
	ref, _ := ParseHabitRef("habit:" + id + ":amount:1")
	got := HabitSeries(ref, series, []opsync.Entity{series}, "2026-12-15", habits.Options{Tallies: []opsync.Entity{tally}}, "")
	if len(got) == 0 || got[0].Date != "2026-12-13" || got[0].Value != 10 {
		t.Fatalf("got %+v, want a first reading of 10 on 2026-12-13", got)
	}
}

// A measured day changed to skipped keeps its old habit_value on the record:
// it no longer counts, as the web's dayValuesOf leaves it out.
func TestHabitValueLeavesOutASkippedDay(t *testing.T) {
	const id = "weigh-1"
	series := ent(map[string]any{"id": id, "recurrence": "every day", "due": map[string]string{"date": "2026-12-15"}, "habit": true,
		"habit_measure": true, "completed_at": nil, "deleted_at": nil})
	rec := func(d string, v float64, skipped bool) opsync.Entity {
		return ent(map[string]any{"id": opsync.OccurrenceID(id, d), "series_id": id, "due": map[string]string{"date": d},
			"completed_at": 100, "skipped": skipped, "habit_value": v})
	}
	tasks := []opsync.Entity{series, rec("2026-12-13", 82, false), rec("2026-12-14", 99, true)}
	ref, _ := ParseHabitRef("habit:" + id + ":value")
	for _, r := range HabitSeries(ref, series, tasks, "2026-12-15", habits.Options{}, "") {
		if r.Date == "2026-12-14" {
			t.Fatalf("a skipped day reads %v", r.Value)
		}
	}
}

// A measured habit's last value before the window is still its current value
// (PR #78 review): a window of a week keeps a weight logged two weeks ago.
func TestHabitValueCarriesTheLastOneIntoTheWindow(t *testing.T) {
	const id = "weigh-2"
	series := ent(map[string]any{"id": id, "recurrence": "every day", "due": map[string]string{"date": "2026-12-15"}, "habit": true,
		"habit_measure": true, "completed_at": nil, "deleted_at": nil})
	rec := func(d string, v float64) opsync.Entity {
		return ent(map[string]any{"id": opsync.OccurrenceID(id, d), "series_id": id, "due": map[string]string{"date": d}, "completed_at": 100, "habit_value": v})
	}
	tasks := []opsync.Entity{series, rec("2026-11-20", 84), rec("2026-12-01", 82.5)}
	ref, _ := ParseHabitRef("habit:" + id + ":value")
	got := HabitSeries(ref, series, tasks, "2026-12-15", habits.Options{}, "2026-12-08")
	if len(got) != 1 || got[0].Date != "2026-12-01" || got[0].Value != 82.5 {
		t.Fatalf("got %+v, want the 2026-12-01 value carried in", got)
	}
	if v, ok := ValueAt(KindRead, got, "2026-12-15"); !ok || v != 82.5 {
		t.Fatalf("value = %v %v", v, ok)
	}
}
