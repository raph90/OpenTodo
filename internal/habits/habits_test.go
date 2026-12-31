package habits

import (
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/recurrence"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The shared vectors of web/src/lib/habits.vectors.json, run in place as
// habits.test.ts runs them (docs/contracts.md).

type split struct {
	From      string            `json:"from"`
	Rule      string            `json:"rule"`
	Due       string            `json:"due"`
	Completed bool              `json:"completed"`
	Records   map[string]string `json:"records"`
}

type vectors struct {
	Cases []struct {
		HistoryStart string            `json:"historyStart"`
		Name         string            `json:"name"`
		Rule         string            `json:"rule"`
		Due          string            `json:"due"`
		Today        string            `json:"today"`
		Records      map[string]string `json:"records"`
		Split        *split            `json:"split"`
		Stats        *Stats            `json:"stats"`
		Grids        []struct {
			Month string `json:"month"`
			Days  string `json:"days"`
		} `json:"grids"`
		Target    int                       `json:"target"`
		Period    string                    `json:"period"`
		WeekStart *int                      `json:"weekStart"`
		Amount    float64                   `json:"amount"`
		Tallies   map[string]map[string]int `json:"tallies"`
		Mode      string                    `json:"mode"`
	} `json:"cases"`
	SetAmount []struct {
		Others float64 `json:"others"`
		Exact  float64 `json:"exact"`
		Want   float64 `json:"want"`
	} `json:"setAmount"`
	Previous []struct {
		Rule    string   `json:"rule"`
		Due     string   `json:"due"`
		Before  string   `json:"before"`
		Records []string `json:"records"`
		Want    *string  `json:"want"`
	} `json:"previous"`
}

const (
	series = "series-1"
	root   = "root-1"
)

var char = map[string]string{Blank: ".", Done: "D", Tiny: "T", Partial: "A", Skipped: "S", Failed: "F", Slipped: "X", Missed: "M", Rest: "R", Pending: "P", Upcoming: "U"}

func entity(fields map[string]any) opsync.Entity {
	e := opsync.Entity{}
	for k, v := range fields {
		e[k] = opsync.JSONOf(v)
	}
	return e
}

func recordRows(seriesID string, records map[string]string) []opsync.Entity {
	var out []opsync.Entity
	for date, mark := range records {
		state, movedTo, moved := strings.Cut(mark, ">")
		due := date
		if moved {
			due = movedTo
		}
		f := map[string]any{"id": opsync.OccurrenceID(seriesID, date), "series_id": seriesID, "due": map[string]string{"date": due},
			"completed_at": 100, "skipped": state == "skipped" || state == "failed", "failed": state == "failed"}
		if state == "open" {
			f["completed_at"] = nil
		}
		if state == "tiny" {
			f["tiny"] = true
		}
		if state == "slipped" {
			f["slipped"] = true
		}
		if moved || state == "open" {
			f["occurrence_date"] = date
		}
		out = append(out, entity(f))
	}
	return out
}

func rows(rule, due string, records map[string]string, sp *split) []opsync.Entity {
	f := map[string]any{"id": series, "recurrence": rule, "due": map[string]string{"date": due}, "habit": true, "completed_at": nil, "deleted_at": nil}
	if sp != nil {
		f["split_from"] = map[string]string{"series": root, "date": sp.From}
	}
	out := append([]opsync.Entity{entity(f)}, recordRows(series, records)...)
	if sp == nil {
		return out
	}
	r := map[string]any{"id": root, "recurrence": sp.Rule, "due": map[string]string{"date": sp.Due}, "habit": true, "completed_at": nil, "deleted_at": nil}
	if sp.Completed {
		r["completed_at"] = 100
	}
	return append(append(out, entity(r)), recordRows(root, sp.Records)...)
}

func load(t *testing.T) vectors {
	t.Helper()
	b, err := os.ReadFile("../../web/src/lib/habits.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var v vectors
	if err := json.Unmarshal(b, &v); err != nil {
		t.Fatal(err)
	}
	return v
}

// forkGrids are the grids where the web app differs from the shared vectors on purpose
// (fork: habit-overdue-today), the same as FORK_GRIDS in web/src/lib/habits.test.ts.
var forkGrids = map[string]map[string]string{
	"history start: overdue without records":                        {"2026-10": "............................MMP"},
	"daily, the day is over: at risk, still pending and not missed": {"2026-10": "..........DDDMPUUUUUUUUUUUUUUUU"},
	"a new habit with no records has no history":                    {"2026-10": "...................PUUUUUUUUUUU"},
}

func TestHistoryBeyondPieceLimit(t *testing.T) {
	all := rows("every day", "2026-01-01", nil, nil)
	all[0]["habit_start_date"] = opsync.JSONOf("2025-12-31")
	for i := 1; i <= opsync.MaxPieces; i++ {
		date := AddDays("2026-01-01", i)
		parent := all[i-1].String("id")
		all = append(all, entity(map[string]any{"id": opsync.PieceID(parent, date), "habit": true, "recurrence": "every day",
			"due": map[string]string{"date": date}, "split_from": map[string]string{"series": parent, "date": date}}))
	}
	last := all[len(all)-1]
	id := last.String("id")
	if got := View(id, last, all, dueDate(last), nil, Options{}); got.HistoryStart != "2025-12-31" {
		t.Fatalf("lost history start: %+v", got)
	}
	all[0]["recurrence"] = opsync.JSONOf("every wed")
	delete(all[0], "habit")
	days := Days(id, last, all, "2025-12-31", "2026-01-01", dueDate(last))
	if days[0].State != Missed || days[1].State != Blank || PieceFor(id, last, all, "2025-12-31") != series {
		t.Fatalf("backfill must use the original Wednesday rule and owner: %+v", days)
	}
	all = append(all, recordRows(series, map[string]string{"2025-12-31": "done"})...)
	all[0]["habit_start_date"] = opsync.JSONOf(nil)
	if got := Days(id, last, all, "2025-12-31", "2025-12-31", dueDate(last)); got[0].State != Done {
		t.Fatalf("clearing the date hid a saved check-in: %v", got)
	}
}

func TestAmountHistoryStart(t *testing.T) {
	all := rows("every day", "2026-10-12", nil, nil)
	h := all[0]
	h["habit_start_date"] = opsync.JSONOf("2026-10-11")
	h["habit_amount"] = opsync.JSONOf(8)
	if _, _, err := PlanAmount(series, h, all, nil, "2026-10-10", 1, nil, "phone", 1, "2026-10-12"); !errors.Is(err, ErrNotADay) {
		t.Fatalf("before history: %v", err)
	}
	if _, total, err := PlanAmount(series, h, all, nil, "2026-10-11", 1, nil, "phone", 1, "2026-10-12"); err != nil || total != 1 {
		t.Fatalf("first day: %v, %v", total, err)
	}
	if writes, err := PlanActivityCheckIn(series, h, all, nil, "2026-10-10", ActivityCheckIn+"entry", 1, "2026-10-12"); err != nil || len(writes) != 0 {
		t.Fatalf("independent activity should survive without a premature check-in: %v %v", writes, err)
	}
}

func TestVectors(t *testing.T) {
	v := load(t)
	if len(v.Cases) == 0 {
		t.Fatal("no cases")
	}
	for _, c := range v.Cases {
		t.Run(c.Name, func(t *testing.T) {
			all := rows(c.Rule, c.Due, c.Records, c.Split)
			if c.HistoryStart != "" {
				for _, row := range all {
					if c.Split == nil && row.String("id") == series || row.String("id") == root {
						row["habit_start_date"] = opsync.JSONOf(c.HistoryStart)
					}
				}
			}
			if c.Target > 0 {
				all[0]["habit_target"], all[0]["habit_period"] = opsync.JSONOf(c.Target), opsync.JSONOf(c.Period)
			}
			if c.Amount > 0 {
				all[0]["habit_amount"] = opsync.JSONOf(c.Amount)
			}
			if c.Mode != "" {
				all[0]["habit_mode"] = opsync.JSONOf(c.Mode)
			}
			opts := Options{WeekStart: c.WeekStart}
			for date, byDevice := range c.Tallies {
				for device, n := range byDevice {
					opts.Tallies = append(opts.Tallies, entity(map[string]any{"series_id": series, "date": date, "device": device, "count": n, "deleted_at": nil}))
				}
			}
			got := ComputeWith(series, all[0], all, c.Today, opts)
			switch {
			case c.Stats == nil && got != nil:
				t.Fatalf("stats = %+v, want nil", *got)
			case c.Stats != nil && got == nil:
				t.Fatalf("stats = nil, want %+v", *c.Stats)
			case c.Stats != nil && *got != *c.Stats:
				t.Fatalf("stats = %+v, want %+v", *got, *c.Stats)
			}
			for _, g := range c.Grids {
				from := g.Month + "-01"
				to := AddDays(time.Date(atoi(g.Month[:4]), time.Month(atoi(g.Month[5:])+1), 1, 0, 0, 0, 0, time.UTC).Format(time.DateOnly), -1)
				var b strings.Builder
				for _, d := range DaysWith(series, all[0], all, from, to, c.Today, opts) {
					b.WriteString(char[d.State])
				}
				if b.String() != g.Days {
					t.Fatalf("%s: %s, want %s", g.Month, b.String(), g.Days)
				}
				// With OverdueToday the days read as the web app's (forkGrids, web habits.test.ts).
				fork := Options{Tallies: opts.Tallies, WeekStart: opts.WeekStart, OverdueToday: true}
				want := g.Days
				if f, ok := forkGrids[c.Name][g.Month]; ok {
					want = f
				}
				b.Reset()
				for _, d := range DaysWith(series, all[0], all, from, to, c.Today, fork) {
					b.WriteString(char[d.State])
				}
				if b.String() != want {
					t.Fatalf("overdue today %s: %s, want %s", g.Month, b.String(), want)
				}
			}
		})
	}
	for _, c := range v.SetAmount {
		if got := OwnForExact(c.Others, c.Exact); got != c.Want {
			t.Errorf("exact %v with %v from others = %v, want %v", c.Exact, c.Others, got, c.Want)
		}
	}
	for _, p := range v.Previous {
		r, err := recurrence.Parse(p.Rule)
		if err != nil {
			t.Fatal(err)
		}
		recs := map[string]bool{}
		for _, d := range p.Records {
			recs[d] = true
		}
		want := ""
		if p.Want != nil {
			want = *p.Want
		}
		if got := PreviousScheduled(r, p.Due, p.Before, recs); got != want {
			t.Errorf("previous %s before %s = %q, want %q", p.Rule, p.Before, got, want)
		}
	}
}

func atoi(s string) int {
	n := 0
	for _, c := range s {
		n = n*10 + int(c-'0')
	}
	return n
}

func TestScheduled(t *testing.T) {
	cases := []struct {
		rule, due, date string
		want            bool
	}{
		{"every weekday", "2026-10-14", "2026-10-17", false},
		{"every weekday", "2026-10-14", "2026-10-16", true},
		{"every last day", "", "2026-02-28", true},
		{"every last weekday", "", "2026-10-30", true},
		{"every last weekday", "", "2026-10-31", false},
		{"every 1st weekday", "", "2026-03-02", true},
		{"every 2nd weekday", "", "2027-01-04", true},
		{"every 2nd tuesday", "", "2026-10-13", true},
		{"every last friday", "", "2026-10-23", false},
		{"every 3 days", "2026-10-14", "2026-10-08", true},
		{"every 3 days", "2026-10-14", "2026-10-09", false},
		{"every year", "2026-02-28", "2024-02-28", true},
		{"every day", "", "2026-10-14", false},
		{"every day until 2026-10-20", "2026-10-14", "2026-10-21", false},
		{"every 1st, 15th", "", "2026-10-15", true},
		{"every 1st, 15th", "", "2026-10-14", false},
		{"every 15th, 31st", "", "2027-02-28", true},
	}
	for _, c := range cases {
		r, err := recurrence.Parse(c.rule)
		if err != nil {
			t.Fatal(err)
		}
		if got := r.Scheduled(c.due, c.date); got != c.want {
			t.Errorf("%s (%s) on %s = %v", c.rule, c.due, c.date, got)
		}
	}
}

func TestLogicalToday(t *testing.T) {
	at := time.Date(2026, 10, 15, 1, 30, 0, 0, time.UTC)
	if got := LogicalToday(at, time.UTC, 240); got != "2026-10-14" {
		t.Fatalf("got %s", got)
	}
	if got := LogicalToday(at, time.UTC, 0); got != "2026-10-15" {
		t.Fatalf("got %s", got)
	}
}

func TestEarlyCheckIn(t *testing.T) {
	const today = "2026-10-15" // Thursday before the next Monday/Friday occurrence.
	const due = "2026-10-16"
	tasks := rows("every mon, fri", due, map[string]string{"2026-10-09": "done"}, nil)
	row := tasks[0]
	for _, tc := range []struct{ date, state string }{{today, LogDone}, {today, LogTiny}, {"2026-10-12", LogDone}, {"2026-10-12", LogSkipped}} {
		t.Run(tc.date+"/"+tc.state, func(t *testing.T) {
			ws, err := PlanLog(series, row, tasks, tc.date, tc.state, "outside", 1000, today)
			if err != nil || len(ws) != 1 || !ws[0].Create || ws[0].ID != opsync.OccurrenceID(series, tc.date) {
				t.Fatalf("writes = %+v, err = %v", ws, err)
			}
			rec := opsync.Entity(ws[0].Patch)
			if rec.String("occurrence_date") != tc.date || dueDate(rec) != tc.date || rec.Number("completed_at") != 1000 || rec.Bool("tiny") != (tc.state == LogTiny) || rec.Bool("skipped") != (tc.state == LogSkipped) || rec.String("description") != "outside" {
				t.Fatalf("record = %+v", rec)
			}
		})
	}
	for _, tc := range []struct {
		date, state string
		want        error
	}{{today, LogSkipped, ErrNotADay}, {today, LogFailed, ErrNotADay}, {today, LogClear, ErrNotADay}, {"2026-10-14", LogDone, ErrNotADay}, {due, LogDone, ErrFuture}} {
		if ws, err := PlanLog(series, row, tasks, tc.date, tc.state, "", 1000, today); len(ws) != 0 || !errors.Is(err, tc.want) {
			t.Errorf("%s %s: writes = %+v, err = %v, want %v", tc.date, tc.state, ws, err, tc.want)
		}
	}
}

func TestActivityRestoreDates(t *testing.T) {
	const today = "2026-10-15"
	tasks := rows("every day", today, nil, nil)
	row := tasks[0]
	row["habit_amount"] = opsync.JSONOf(3)
	row["deadline"] = opsync.JSONOf("2026-10-20")
	ws, _, err := PlanAmount(series, row, tasks, nil, today, 3, nil, ActivityCheckIn+"log", 1000, today)
	var before opsync.Entity
	if err != nil || len(ws) == 0 || json.Unmarshal(ws[0].Patch["activity_restore"], &before) != nil ||
		!before.Bool("advanced") || dueDate(before) != today || before.String("deadline") != "2026-10-20" || string(before["record"]) != "null" {
		t.Fatalf("unexpected restore snapshot %s, err = %v", before, err)
	}
}

func TestEarlyAmountAndValue(t *testing.T) {
	const today = "2026-10-15"
	tasks := rows("every mon, fri", "2026-10-16", nil, nil)
	row := tasks[0]
	rid := opsync.OccurrenceID(series, today)
	row["habit_measure"] = opsync.JSONOf(true)
	ws, err := PlanValue(series, row, tasks, today, LogTiny, "", 4.5, 1000, today)
	if err != nil || len(ws) != 1 || ws[0].ID != rid || opsync.NumberOf(ws[0].Patch["habit_value"]) != 4.5 || !opsync.Entity(ws[0].Patch).Bool("tiny") {
		t.Errorf("value writes = %+v, err = %v", ws, err)
	}
	delete(row, "habit_measure")
	row["habit_amount"] = opsync.JSONOf(3)
	ws, sum, err := PlanAmount(series, row, tasks, nil, today, 3, nil, "phone", 1000, today)
	if err != nil || sum != 3 || len(ws) != 2 || ws[0].ID != TallyID(series, today, "phone") || opsync.Entity(ws[0].Patch).String("date") != today || ws[1].ID != rid || opsync.Entity(ws[1].Patch).Number("completed_at") != 1000 {
		t.Errorf("sum = %v, writes = %+v, err = %v", sum, ws, err)
	}
}

// Taking today's amount below the goal takes the check-in back: the series is
// due today again, unless a later day was recorded since (web habitUncheck.test.ts).
func TestPlanAmountBelowTheGoal(t *testing.T) {
	const yesterday, today, tomorrow, next = "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28"
	cases := []struct {
		name, due, date string
		records         map[string]string
		wantDue         string
	}{
		{"today", tomorrow, today, map[string]string{today: "done"}, today},
		{"a later day recorded since", next, today, map[string]string{today: "done", tomorrow: "done"}, ""},
		{"a past day", tomorrow, yesterday, map[string]string{yesterday: "done", today: "done"}, ""},
		{"not reached", today, today, nil, ""},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			all := rows("every day", c.due, c.records, nil)
			all[0]["habit_amount"] = opsync.JSONOf(2)
			all[0]["due"] = opsync.JSONOf(map[string]string{"date": c.due, "time": "07:00"})
			all[0]["start"] = opsync.JSONOf(c.due)
			tallies := []opsync.Entity{entity(map[string]any{"id": TallyID(series, c.date, "d"), "series_id": series, "date": c.date, "device": "d", "count": 2, "deleted_at": nil})}
			writes, sum, err := PlanAmount(series, all[0], all, tallies, c.date, -1, nil, "d", 200, today)
			if err != nil || sum != 1 {
				t.Fatalf("sum = %v, err = %v", sum, err)
			}
			cleared, due, start := false, "", ""
			for _, w := range writes {
				switch w.ID {
				case opsync.OccurrenceID(series, c.date):
					cleared = !opsync.IsNull(w.Patch["deleted_at"])
				case series:
					due, start = string(w.Patch["due"]), opsync.StringOf(w.Patch["start"])
				}
			}
			if cleared != (c.records != nil) {
				t.Errorf("check-in cleared = %v", cleared)
			}
			want := ""
			if c.wantDue != "" {
				want = `{"date":"` + c.wantDue + `","time":"07:00"}`
			}
			if due != want || start != c.wantDue {
				t.Errorf("series moved to %q (start %q), want %q", due, start, want)
			}
		})
	}
}
