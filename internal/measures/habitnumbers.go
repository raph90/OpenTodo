package measures

import (
	"math"
	"regexp"
	"strconv"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Habit numbers (D5), the port of web/src/lib/habitNumbers.ts: a habit's
// streak, strength, kept rate, amount and value read like a measure, computed
// from its rows and never stored. A day's number is the habit as it stood at
// the end of that day; today's is what the habit's page shows.

// HabitRef names a habit number: habit:<task>:<number>[:<weeks>].
type HabitRef struct {
	SeriesID string
	Number   string
	Weeks    int
}

var habitRefForm = regexp.MustCompile(`^habit:([^:]+):(streak|strength|rate|amount|value)(?::(\d+))?$`)

// ParseHabitRef reads a habit number reference.
func ParseHabitRef(ref string) (HabitRef, bool) {
	m := habitRefForm.FindStringSubmatch(ref)
	if m == nil {
		return HabitRef{}, false
	}
	weeks := 4
	if m[3] != "" {
		if n, _ := strconv.Atoi(m[3]); n == 1 || n == 4 || n == 12 {
			weeks = n
		}
	}
	return HabitRef{SeriesID: m[1], Number: m[2], Weeks: weeks}, true
}

// String writes the reference back, with weeks only for a rate or an amount.
func (r HabitRef) String() string {
	if r.Number == "rate" || r.Number == "amount" {
		return "habit:" + r.SeriesID + ":" + r.Number + ":" + strconv.Itoa(r.Weeks)
	}
	return "habit:" + r.SeriesID + ":" + r.Number
}

// HabitNumbersOf lists the numbers a habit offers.
func HabitNumbersOf(series opsync.Entity) []string {
	out := []string{"streak", "strength", "rate"}
	if habits.Measured(series) {
		out = append(out, "value")
	} else if habits.Goal(series) > 0 {
		out = append(out, "amount")
	}
	return out
}

// HabitFormat is how a habit number shows: its unit, format and places.
func HabitFormat(series opsync.Entity, number string) (unit, format string, places float64) {
	switch number {
	case "streak":
		return "days", FormatNumber, 0
	case "strength":
		return "", FormatNumber, 0
	case "rate":
		return "", FormatPercent, 0
	}
	return series.String("habit_unit"), FormatNumber, 1
}

// asOf is the habit's rows and tallies as they stood at the end of date.
func asOf(id string, series opsync.Entity, tasks, tallies []opsync.Entity, date string) (opsync.Entity, []opsync.Entity, []opsync.Entity) {
	rows := make([]opsync.Entity, 0, len(tasks))
	for _, t := range tasks {
		if opsync.IsRecordOf(id, t) && opsync.RecordDate(t) > date {
			continue
		}
		rows = append(rows, t)
	}
	next := habits.AddDays(date, 1)
	s := series
	var due struct {
		Date string `json:"date"`
	}
	if opsync.IsNull(series["due"]) || jsonInto(series["due"], &due) != nil || due.Date >= next {
		s = opsync.Entity{}
		for k, v := range series {
			s[k] = v
		}
		s["due"] = opsync.JSONOf(map[string]string{"date": next})
	}
	var ts []opsync.Entity
	for _, x := range tallies {
		if x.String("date") <= date {
			ts = append(ts, x)
		}
	}
	return s, rows, ts
}

func numberOn(ref HabitRef, series opsync.Entity, rows []opsync.Entity, date, today string, opts habits.Options) (float64, bool) {
	id := ref.SeriesID
	switch ref.Number {
	case "streak", "strength":
		st := habits.ComputeWith(id, series, rows, today, opts)
		if st == nil {
			return 0, false
		}
		if ref.Number == "streak" {
			return float64(st.Current), true
		}
		return float64(st.Strength), true
	case "rate":
		kept, due := 0, 0
		for _, d := range habits.DaysWith(id, series, rows, habits.AddDays(date, 1-ref.Weeks*7), date, today, opts) {
			switch {
			case d.State == habits.Done || d.State == habits.Tiny:
				kept++
				due++
			case d.State == habits.Failed:
				due++
			case (d.State == habits.Partial || d.State == habits.Missed) && d.Date != today:
				due++
			}
		}
		if due == 0 {
			return 0, false
		}
		return math.Round(float64(kept)/float64(due)*1000) / 10, true
	case "amount":
		from := habits.AddDays(date, 1-ref.Weeks*7)
		sum := 0.0
		for d, v := range habits.AmountsOf(map[string]bool{id: true}, opts.Tallies) {
			if d >= from && d <= date {
				sum += v
			}
		}
		return sum, true
	case "value":
		for _, t := range rows {
			if !t.Deleted() && opsync.IsRecordOf(id, t) && opsync.RecordDate(t) == date {
				if v := habits.ValueOf(t); v != nil {
					return *v, true
				}
			}
		}
	}
	return 0, false
}

// HabitSeries is a habit number's history as readings, one a day from the
// habit's first record (or from, if later) to today; a measured habit's value
// only on days with one.
func HabitSeries(ref HabitRef, series opsync.Entity, tasks []opsync.Entity, today string, opts habits.Options, from string) []Reading {
	start := ""
	for _, t := range tasks {
		if t.Deleted() || !opsync.IsRecordOf(ref.SeriesID, t) {
			continue
		}
		if d := opsync.RecordDate(t); d != "" && (start == "" || d < start) {
			start = d
		}
	}
	if from > start {
		start = from
	}
	if start == "" || start > today {
		return nil
	}
	var out []Reading
	for d := start; d <= today; d = habits.AddDays(d, 1) {
		var v float64
		var ok bool
		if d == today {
			v, ok = numberOn(ref, series, tasks, d, today, opts)
		} else {
			s, rows, ts := asOf(ref.SeriesID, series, tasks, opts.Tallies, d)
			o := opts
			o.Tallies = ts
			v, ok = numberOn(ref, s, rows, d, d, o)
		}
		if ok {
			out = append(out, Reading{ID: ref.String() + ":" + d, Date: d, Value: v})
		}
	}
	return out
}
