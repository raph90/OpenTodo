// Package stats works out a stat's level (OpenSpec change stats, D3): each
// day's points from what the owner did, through the stat's effects, and the
// level those points give with drift back to the baseline. Levels are
// computed, never stored. It is the Go twin of web/src/lib/statLevel.ts; both
// run web/src/lib/statLevel.vectors.json.
package stats

import (
	"cmp"
	"encoding/json"
	"math"
	"slices"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/kept"
	"github.com/OpenTodoApp/opentodo/internal/measures"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Bands, from lowest to highest.
const (
	VeryBad   = "very_bad"
	Bad       = "bad"
	OK        = "ok"
	Good      = "good"
	Excellent = "excellent"
)

var bandNames = [5]string{VeryBad, Bad, OK, Good, Excellent}

var defaultBounds = [4]float64{20, 40, 60, 80}

// halfLife is the slow part's half-life in days for "How long it lasts"
// (M4); the fast part halves every fastHalfLife days.
var halfLife = map[string]float64{"days": 14, "weeks": 42, "months": 120}

const fastHalfLife = 5

// Bounds are where Bad, OK, Good and Excellent start: the stat's own, or the
// defaults when they are not rising within 0 to 100.
func Bounds(stat opsync.Entity) [4]float64 {
	var b [4]float64
	for i, f := range []string{"band_bad", "band_ok", "band_good", "band_excellent"} {
		raw, ok := stat[f]
		if !ok || opsync.IsNull(raw) {
			return defaultBounds
		}
		b[i] = opsync.NumberOf(raw)
		if b[i] < 0 || b[i] > 100 || (i > 0 && b[i] <= b[i-1]) {
			return defaultBounds
		}
	}
	return b
}

// BandOf is the band of a level.
func BandOf(level float64, stat opsync.Entity) string {
	b := Bounds(stat)
	i := 0
	for i < 4 && level >= b[i] {
		i++
	}
	return bandNames[i]
}

// Baseline is the stat's baseline within 0 to 100 (50 when unset).
func Baseline(stat opsync.Entity) float64 {
	raw, ok := stat["baseline"]
	if !ok || opsync.IsNull(raw) {
		return 50
	}
	return min(100, max(0, opsync.NumberOf(raw)))
}

// Level is a stat's level on one day.
type Level struct {
	Date  string  `json:"date"`
	Level float64 `json:"level"`
	// Set is how far a level set by hand moved it that day (fork change
	// stat-set-one-offs); IsSet marks such a day.
	Set   float64 `json:"-"`
	IsSet bool    `json:"-"`
}

// Levels is a stat's level each day from from (the day it was made) to today:
// the baseline plus a fast and a slow part. Each day both parts decay, then
// take half the day's points each; past 0 or 100 both shrink in proportion so
// the level sits there.
func Levels(baseline float64, lasts, from, today string, points map[string]float64) []Level {
	return LevelsSet(baseline, lasts, from, today, points, nil)
}

// LevelsSet is Levels with the levels set by hand (fork change stat-set): on a
// day in sets the level becomes that value, 0 to 100, after the day's points,
// and fades back from there as a fresh change of that size would.
func LevelsSet(baseline float64, lasts, from, today string, points, sets map[string]float64) []Level {
	base := min(100, max(0, baseline))
	h, ok := halfLife[lasts]
	if !ok {
		h = halfLife["weeks"]
	}
	fastKeep, slowKeep := math.Pow(0.5, 1.0/fastHalfLife), math.Pow(0.5, 1/h)
	var fast, slow float64
	var out []Level
	for d := from; d <= today; d = habits.AddDays(d, 1) {
		fast *= fastKeep
		slow *= slowKeep
		p := points[d]
		fast += p / 2
		slow += p / 2
		if level := base + fast + slow; (level > 100 || level < 0) && fast+slow != 0 {
			bound := 0.0
			if level > 100 {
				bound = 100
			}
			k := (bound - base) / (fast + slow)
			fast *= k
			slow *= k
		}
		if v, ok := sets[d]; ok {
			before := base + fast + slow
			offset := min(100, max(0, v)) - base
			fast, slow = offset/2, offset/2
			out = append(out, Level{Date: d, Level: base + fast + slow, Set: base + fast + slow - before, IsSet: true})
			continue
		}
		out = append(out, Level{Date: d, Level: base + fast + slow})
	}
	return out
}

// Data is what a stat reads besides its effects.
type Data struct {
	Tasks     []opsync.Entity
	Tallies   []opsync.Entity
	WeekStart *int
	Projects  []opsync.Entity
	Labels    []opsync.Entity
	Measures  []opsync.Entity
	// Readings are each measure's readings, oldest first, as its page shows
	// them (activity amounts included).
	Readings map[string][]measures.Reading
	// DayOf is the owner's logical day of an instant in milliseconds.
	DayOf func(ms float64) string
}

// DayIn is a DayOf for a zone and a day start in minutes.
func DayIn(loc *time.Location, dayStart int) func(float64) string {
	return func(ms float64) string { return habits.LogicalToday(time.UnixMilli(int64(ms)), loc, dayStart) }
}

// Part is one effect's share of a day: its points after the cap, and how
// many times it fired.
type Part struct {
	EffectID string  `json:"effect_id"`
	Points   float64 `json:"points"`
	Count    float64 `json:"count"`
}

// triggers are the source, trigger pairs a stat reads (D2); any other effect
// is ignored, one written by a newer client too.
var triggers = map[string][]string{
	"activity": {""}, "habit": {"done", "tiny", "missed"}, "task": {""},
	"label": {"done", "overdue"}, "project": {"done", "overdue"}, "measure": {"over", "under"},
}

func byID(rows []opsync.Entity) map[string]opsync.Entity {
	out := make(map[string]opsync.Entity, len(rows))
	for _, r := range rows {
		out[r.String("id")] = r
	}
	return out
}

// Effects are the effects on a stat that count: not deleted, a known source
// and trigger, a live source; in their order.
func Effects(statID string, effects []opsync.Entity, d Data) []opsync.Entity {
	tasks := byID(d.Tasks)
	rows := map[string]map[string]opsync.Entity{"label": byID(d.Labels), "project": byID(d.Projects), "measure": byID(d.Measures)}
	live := func(kind, id string) bool {
		switch kind {
		case "activity":
			t, ok := tasks[id]
			return ok && habits.IsOpenActivity(t)
		case "habit", "task":
			t, ok := tasks[id]
			return ok && !t.Deleted()
		}
		r, ok := rows[kind][id]
		return ok && !r.Deleted()
	}
	var out []opsync.Entity
	for _, e := range effects {
		if e.Deleted() || e.String("target_kind") != "stat" || e.String("target_id") != statID || e.Number("amount") == 0 {
			continue
		}
		kind := e.String("source_kind")
		if !slices.Contains(triggers[kind], e.String("trigger")) || !live(kind, e.String("source_id")) {
			continue
		}
		out = append(out, e)
	}
	slices.SortStableFunc(out, func(a, b opsync.Entity) int {
		return cmp.Or(cmp.Compare(a.Number("position"), b.Number("position")), cmp.Compare(a.Number("created_at"), b.Number("created_at")), cmp.Compare(a.String("id"), b.String("id")))
	})
	return out
}

func labelsOf(t opsync.Entity) []string {
	var out []string
	_ = json.Unmarshal(t["labels"], &out)
	return out
}

func dueOf(t opsync.Entity) string {
	var due struct {
		Date string `json:"date"`
	}
	_ = json.Unmarshal(t["due"], &due)
	return due.Date
}

func completed(t opsync.Entity) bool {
	return !opsync.IsNull(t["completed_at"]) && !t.Bool("skipped") && !t.Bool("failed") && !t.Bool("slipped")
}

func isRecord(t opsync.Entity) bool {
	id := t.String("series_id")
	return id != "" && opsync.IsRecordOf(id, t)
}

// plainTask is a task that is not a habit, an activity or a habit's record.
func plainTask(t opsync.Entity, tasks map[string]opsync.Entity) bool {
	if t.Bool("habit") || t.Bool("habit_activity") {
		return false
	}
	// A record whose series is gone (a deleted habit's check-ins) is not one either.
	if id := t.String("series_id"); id != "" {
		s, ok := tasks[id]
		return ok && !s.Deleted() && !s.Bool("habit")
	}
	return true
}

// withinProject is a project and its sub-projects, at any depth.
func withinProject(id string, projects []opsync.Entity) map[string]bool {
	children := map[string][]string{}
	for _, p := range projects {
		if parent := p.String("parent_id"); parent != "" && !p.Deleted() {
			children[parent] = append(children[parent], p.String("id"))
		}
	}
	ids := map[string]bool{}
	var walk func(string)
	walk = func(p string) {
		if ids[p] {
			return
		}
		ids[p] = true
		for _, c := range children[p] {
			walk(c)
		}
	}
	walk(id)
	return ids
}

type tally struct{ points, count float64 }

// Points are each day's points of a stat from from to today: every effect's
// count and points on each day, after its daily cap, in effect order.
func Points(statID string, effects []opsync.Entity, d Data, from, today string) map[string][]Part {
	d.Tallies = habits.EffectiveTallies(d.Tasks, effects, d.Tallies)
	return points(statID, effects, d, from, today)
}

func points(statID string, effects []opsync.Entity, d Data, from, today string) map[string][]Part {
	out := map[string][]Part{}
	if from > today {
		return out
	}
	tasks := byID(d.Tasks)
	list := Effects(statID, effects, d)
	var keptIDs, trashed map[string]bool
	for _, e := range list {
		id, src, trigger, amount := e.String("id"), e.String("source_id"), e.String("trigger"), e.Number("amount")
		days := map[string]*tally{}
		bump := func(date string, points, count float64) {
			v := days[date]
			if v == nil {
				v = &tally{}
				days[date] = v
			}
			v.points += points
			v.count += count
		}
		switch e.String("source_kind") {
		case "activity":
			serving := habits.Serving(tasks[src])
			for date, total := range habits.ActivityTotals(src, d.Tallies) {
				bump(date, total/serving*amount, total/serving)
			}
		case "habit":
			habitPoints(tasks[src], src, trigger, amount, e.Bool("holds"), list, d, from, today, bump)
		case "task":
			if t := tasks[src]; completed(t) {
				bump(d.DayOf(t.Number("completed_at")), amount, 1)
			}
			for _, r := range d.Tasks {
				if !r.Deleted() && completed(r) && opsync.IsRecordOf(src, r) {
					bump(d.DayOf(r.Number("completed_at")), amount, 1)
				}
			}
		case "label", "project":
			var in func(opsync.Entity) bool
			if e.String("source_kind") == "label" {
				in = func(t opsync.Entity) bool { return slices.Contains(labelsOf(t), src) }
			} else {
				ids := withinProject(src, d.Projects)
				in = func(t opsync.Entity) bool { return ids[t.String("project_id")] }
			}
			if keptIDs == nil {
				keptIDs = kept.OfRows(d.Tasks)
				trashed = map[string]bool{}
				for _, p := range d.Projects {
					if p.Deleted() {
						trashed[p.String("id")] = true
					}
				}
			}
			// Overdue days add up as runs: +1 where a task becomes late, -1 the day after it stops.
			runs := map[string]float64{}
			for _, t := range d.Tasks {
				if t.Deleted() || keptIDs[t.String("id")] || trashed[t.String("project_id")] || !plainTask(t, tasks) || !in(t) {
					continue
				}
				if trigger == "done" {
					if completed(t) {
						bump(d.DayOf(t.Number("completed_at")), amount, 1)
					}
					continue
				}
				// Overdue: every whole day after its date, until the day before it was done (or today).
				// A done occurrence's record is history; an open one (a moved occurrence) is late on its own date.
				due := dueOf(t)
				if due == "" || (isRecord(t) && !opsync.IsNull(t["completed_at"])) {
					continue
				}
				end := today
				if !opsync.IsNull(t["completed_at"]) {
					end = min(today, habits.AddDays(d.DayOf(t.Number("completed_at")), -1))
				}
				start := max(habits.AddDays(due, 1), from)
				if start > end {
					continue
				}
				runs[start]++
				runs[habits.AddDays(end, 1)]--
			}
			late := 0.0
			for day := from; day <= today; day = habits.AddDays(day, 1) {
				late += runs[day]
				if late != 0 {
					bump(day, amount*late, late)
				}
			}
		case "measure":
			kind := byID(d.Measures)[src].String("kind")
			rs := d.Readings[src]
			for day := from; day <= today; day = habits.AddDays(day, 1) {
				v, ok := measures.ValueAt(kind, rs, day)
				if ok && ((trigger == "over" && v > e.Number("threshold")) || (trigger == "under" && v < e.Number("threshold"))) {
					bump(day, amount, 1)
				}
			}
		}
		capped := !opsync.IsNull(e["cap"])
		limit := math.Abs(e.Number("cap"))
		for date, v := range days {
			if date < from || date > today || v.points == 0 {
				continue
			}
			p := v.points
			if capped && math.Abs(p) > limit {
				p = math.Copysign(limit, p)
			}
			if p == 0 {
				continue
			}
			out[date] = append(out[date], Part{EffectID: id, Points: p, Count: v.count})
		}
	}
	return out
}

// finishedOn is a completed series' last day and the mark it takes: completing
// its last occurrence wrote no record. "" for a series still going.
func finishedOn(series opsync.Entity) (string, string) {
	if opsync.IsNull(series["completed_at"]) {
		return "", ""
	}
	switch {
	case series.Bool("skipped") && series.Bool("failed"):
		return dueOf(series), habits.Failed
	case series.Bool("skipped"):
		return dueOf(series), habits.Skipped
	case series.Bool("tiny"):
		return dueOf(series), habits.Tiny
	}
	return dueOf(series), habits.Done
}

// habitPoints are a habit effect's points: done (scaled by an amount habit's
// goal), tiny, or failed or missed, each on its own day, read from the days as its page shows them.
func habitPoints(series opsync.Entity, src, trigger string, amount float64, holding bool, list []opsync.Entity, d Data, from, today string, bump func(string, float64, float64)) {
	cells := habits.DaysWith(src, series, d.Tasks, habits.AddDays(from, -1), today, today, habits.Options{Tallies: d.Tallies, WeekStart: d.WeekStart, OverdueToday: true})
	goal := habits.Goal(series)
	// A finished series: its due day takes the series' own mark, and the days after it are not the habit's.
	last, lastMark := finishedOn(series)
	// With no tiny effect of its own, a tiny day gets half of done's points (M3).
	tinyToo := trigger == "done" && !slices.ContainsFunc(list, func(x opsync.Entity) bool {
		return x.String("source_kind") == "habit" && x.String("source_id") == src && x.String("trigger") == "tiny"
	})
	for _, c := range cells {
		if last != "" && c.Date > last {
			continue
		}
		if last != "" && c.Date == last && (c.State == habits.Pending || c.State == habits.Blank || c.State == habits.Missed || c.State == habits.Upcoming) {
			c.State = lastMark
		}
		switch {
		case trigger == "missed":
			if c.State == habits.Failed || c.State == habits.Slipped || (c.State == habits.Missed && c.Date < today) {
				bump(c.Date, amount, 1)
			}
		case trigger == "tiny":
			if c.State == habits.Tiny {
				bump(c.Date, amount, 1)
			}
		case c.State == habits.Tiny:
			if tinyToo {
				bump(c.Date, amount/2, 1)
			}
		case !holding && goal > 0 && c.Amount != 0 && c.State != habits.Skipped && c.State != habits.Failed && c.State != habits.Missed:
			bump(c.Date, amount*c.Amount/goal, 1)
		case c.State == habits.Done:
			bump(c.Date, amount, 1)
		}
	}
}

// Daily is each day's total points.
func Daily(parts map[string][]Part) map[string]float64 {
	out := make(map[string]float64, len(parts))
	for d, list := range parts {
		for _, p := range list {
			out[d] += p.Points
		}
	}
	return out
}

// Day is what moved a stat on one day.
type Day struct {
	Kind    string   `json:"kind,omitempty"`
	Value   *float64 `json:"value,omitempty"`
	Holders []string `json:"holders,omitempty"`
	Date    string   `json:"date"`
	Parts   []Part   `json:"parts"`
	Total   float64  `json:"total"`
}

// Summary is a stat over a period: what the Stats tab and a stat's page show.
type Summary struct {
	Level float64 `json:"level"`
	Band  string  `json:"band"`
	// Change is today's level less the level the day before the period (the
	// baseline when the stat is newer).
	Change float64 `json:"change"`
	// Spark is the daily levels over the period.
	Spark []float64 `json:"spark"`
	// Moved are the days of the period with points, newest first.
	Moved []Day `json:"moved"`
	// Drift is what fading did over the period: the change less its points and sets.
	Drift float64 `json:"drift"`
	// Set is how far levels set by hand moved it over the period, on SetDays days.
	Set     float64 `json:"set,omitempty"`
	SetDays int     `json:"-"`
}

// Summarize is a stat over the last weeks weeks to today.
func Summarize(stat opsync.Entity, levels []Level, parts map[string][]Part, weeks int, today string) Summary {
	start := habits.AddDays(today, -7*weeks+1)
	before := habits.AddDays(start, -1)
	base := Baseline(stat)
	level, prior := base, base
	if len(levels) > 0 {
		level = levels[len(levels)-1].Level
	}
	s := Summary{Spark: []float64{}, Moved: []Day{}}
	for _, l := range levels {
		if l.Date == before {
			prior = l.Level
		}
		if l.Date >= start {
			s.Spark = append(s.Spark, l.Level)
			if l.IsSet {
				s.Set += l.Set
				s.SetDays++
			}
		}
	}
	var points float64
	for date, list := range parts {
		if date < start || date > today || len(list) == 0 {
			continue
		}
		var total float64
		for _, p := range list {
			total += p.Points
		}
		points += total
		s.Moved = append(s.Moved, Day{Date: date, Parts: list, Total: total})
	}
	slices.SortFunc(s.Moved, func(a, b Day) int { return cmp.Compare(b.Date, a.Date) })
	s.Level, s.Band, s.Change = level, BandOf(level, stat), level-prior
	s.Drift = s.Change - points - s.Set
	return s
}
