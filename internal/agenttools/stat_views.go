package agenttools

import (
	"cmp"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/measures"
	"github.com/OpenTodoApp/opentodo/internal/stats"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/zoned"
	"slices"
	"strings"
)

// One evaluation per live stat per request. A back edge from an offline edit has no level.
type statResult struct {
	levels      []stats.Level
	sum         stats.Summary
	attribution stats.Attribution
	extra       map[string]any
	holds       []opsync.Entity
}

func (d *statData) evaluate(s opsync.Entity, weeks int) *statResult {
	id := s.String("id")
	if v, ok := d.cache[id]; ok {
		return v
	}
	d.cache[id] = nil
	v := &statResult{extra: map[string]any{}}
	switch s.String("kind") {
	case "measured":
		d.measured(s, weeks, v)
	case "composite":
		d.composite(s, weeks, v)
	default:
		v.levels, _, v.sum = d.worked(s, weeks)
		var parts []stats.Contribution
		for _, day := range v.sum.Moved {
			for _, part := range day.Parts {
				e := d.effectByID[part.EffectID]
				parts = append(parts, stats.Contribution{Kind: e.String("source_kind"), Source: e.String("source_id"), Stat: id, Count: part.Count, Points: part.Points})
			}
		}
		// A level set by hand is its own part, not drift (fork change stat-set-one-offs).
		if v.sum.SetDays > 0 {
			parts = append(parts, stats.Contribution{Kind: "set", Source: id, Stat: id, Count: float64(v.sum.SetDays), Points: v.sum.Set})
		}
		v.attribution = stats.Breakdown(v.sum.Change, parts, v.sum.Drift)
	}
	d.cache[id] = v
	return v
}

func (d *statData) measured(s opsync.Entity, weeks int, v *statResult) {
	if id := s.String("activity_id"); id != "" {
		d.activityRate(s, id, weeks, v)
		return
	}
	id := s.String("measure_id")
	md := d.md
	kind, unit, read := "", "", "latest"
	var rs []measures.Reading
	if ref, ok := measures.ParseHabitRef(id); ok {
		if t := md.snap.task(ref.SeriesID); t != nil && md.snap.visible(t, true) {
			rs = measures.HabitSeries(ref, t, md.snap.tasks, d.today, md.opts, "")
			unit, _, _ = measures.HabitFormat(t, ref.Number)
		}
	} else if m := md.measure(id); m != nil && !m.Deleted() {
		kind, unit, rs = m.String("kind"), measureText(m, "unit"), md.readings[id]
		if kind != measures.KindAutomatic {
			read = "estimate"
			if s.String("read") == "average" {
				read = "average"
			}
		}
	}
	values := stats.DailyValues(kind, rs)
	var holds map[string][]string
	if read == "estimate" {
		v.holds, holds = stats.Holds(s.String("id"), d.effects, d.data, stats.FirstReading(values, d.today), d.today)
	}
	days := stats.MeasuredLevels(s, read, values, holds, d.today)
	for _, day := range days {
		v.levels = append(v.levels, day.Level)
	}
	v.sum = stats.MeasuredSummary(s, days, weeks, d.today)
	v.extra["read"], v.extra["measure_id"], v.extra["unit"] = read, id, unit
	if len(days) == 0 {
		if read == "estimate" {
			v.extra["estimate"], v.extra["tested"], v.extra["tested_on"] = nil, nil, nil
		} else {
			v.extra["value"] = nil
		}
		return
	}
	last := days[len(days)-1]
	if read == "estimate" {
		v.extra["estimate"], v.extra["tested"], v.extra["tested_on"] = round1(last.Value), last.Tested, last.TestedOn
	} else {
		v.extra["value"] = last.Value
	}
	v.attribution = stats.Breakdown(v.sum.Change, []stats.Contribution{{Kind: "measure", Source: id, Stat: s.String("id"), Count: 1, Points: v.sum.Change}}, 0)
}

func (d *statData) activityRate(s opsync.Entity, id string, weeks int, v *statResult) {
	span := 14
	if !opsync.IsNull(s["window_days"]) {
		span = int(s.Number("window_days"))
	}
	hid := s.String("confirmation_habit_id")
	v.extra = map[string]any{"read": "activity", "window_days": span, "rate_period": cmp.Or(s.String("rate_period"), "day"), "zero": s.Number("zero"), "hundred": s.Number("hundred"), "included_days": 0, "value": nil}
	snap := d.md.snap
	a := snap.task(id)
	if a == nil || !snap.visible(a, true) || !habits.IsOpenActivity(a) || s.String("measure_id") != "" || span < 1 {
		return
	}
	v.extra["activity_id"], v.extra["unit"] = id, habitText(a, "habit_unit")
	start := habits.AddDays(d.today, -84)
	if ms := s.Number("created_at"); ms > 0 {
		start = min(start, d.data.DayOf(ms))
	}
	from := habits.AddDays(start, 1-min(span, 3640))
	var confirmed map[string]bool
	if hid != "" {
		h := snap.task(hid)
		if h == nil || !snap.visible(h, true) || !habits.IsHabit(h) || habits.IsAvoid(h) || !opsync.IsNull(h["completed_at"]) {
			return
		}
		v.extra["confirmation_habit_id"] = hid
		confirmed = d.confirmedDays(hid, h, from)
	}
	tallies := habits.EffectiveTallies(d.data.Tasks, d.effects, d.data.Tallies)
	days, count := stats.RollingLevels(s, habits.ActivityTotals(id, tallies), confirmed, from, d.today)
	for len(days) > 0 && days[0].Date < start {
		days = days[1:]
	}
	for _, day := range days {
		v.levels = append(v.levels, day.Level)
	}
	if count == 0 {
		return
	}
	v.sum = stats.MeasuredSummary(s, days, weeks, d.today)
	v.extra["included_days"], v.extra["value"] = count, days[len(days)-1].Value
	v.attribution = stats.Breakdown(v.sum.Change, []stats.Contribution{{Kind: "activity", Source: id, Stat: s.String("id"), Count: float64(count), Points: v.sum.Change}}, 0)
}

func (d *statData) confirmedDays(id string, h opsync.Entity, from string) map[string]bool {
	confirmed := map[string]bool{}
	// A zoned occurrence can cross midnight and the viewer's day boundary.
	dues := map[string]*zoned.Due{}
	for _, piece := range opsync.HabitLineage(id, h, d.data.Tasks) {
		if habits.Goal(piece.Row) > 0 {
			continue
		}
		// A completed piece can supply its final check-in without an occurrence row.
		if piece.ID != id && !opsync.IsNull(piece.Row["completed_at"]) {
			if due := zoned.DecodeDue(piece.Row["due"]); due != nil && (piece.End == "" || due.Date <= piece.End) {
				if _, recorded := dues[due.Date]; !recorded {
					dues[due.Date] = due
				}
			}
		}
		for _, t := range d.data.Tasks {
			if t.Deleted() || !opsync.IsRecordOf(piece.ID, t) {
				continue
			}
			due := zoned.DecodeDue(t["due"])
			if due == nil {
				due = zoned.DecodeDue(piece.Row["due"])
			}
			dues[opsync.RecordDate(t)] = due
		}
	}
	for _, c := range habits.DaysWith(id, h, d.data.Tasks, habits.AddDays(from, -2), habits.AddDays(d.today, 2), d.today, d.md.opts) {
		if c.State != habits.Done {
			continue
		}
		date := c.Date
		if due := dues[date]; due != nil && due.TZ != nil && due.Time != nil {
			due.Date = date
			if ms, ok := zoned.DueInstantMs(due, d.loc); ok {
				date = d.data.DayOf(float64(ms))
			}
		}
		confirmed[date] = true
	}
	return confirmed
}

func (d *statData) composite(s opsync.Entity, weeks int, v *statResult) {
	var links []opsync.Entity
	var total float64
	for _, e := range d.effects {
		if !e.Deleted() && e.String("target_kind") == "stat" && e.String("target_id") == s.String("id") && e.String("source_kind") == "stat" && e.Number("weight") > 0 && d.byID[e.String("source_id")] != nil {
			links = append(links, e)
			total += e.Number("weight")
		}
	}
	slices.SortFunc(links, func(a, b opsync.Entity) int {
		return cmp.Or(cmp.Compare(a.Number("position"), b.Number("position")), cmp.Compare(a.String("id"), b.String("id")))
	})
	rows := []map[string]any{}
	var members []stats.Member
	var children []*statResult
	var available float64
	for _, e := range links {
		id, w := e.String("source_id"), e.Number("weight")
		child := d.byID[id]
		rows = append(rows, map[string]any{"id": id, "weight": w, "share": w / total, "untrusted_text": map[string]any{"title": e2ee.Display(child.String("title"))}})
		if c := d.evaluate(child, weeks); c != nil && len(c.levels) > 0 {
			members = append(members, stats.Member{Weight: w, Levels: c.levels})
			children = append(children, c)
			if c.levels[len(c.levels)-1].Date == d.today {
				available += w
			}
		}
	}
	v.extra["members"] = rows
	v.levels = stats.CompositeLevels(members)
	if len(v.levels) == 0 || v.levels[len(v.levels)-1].Date != d.today {
		return
	}
	v.sum = stats.Summarize(s, v.levels, nil, weeks, d.today)
	before := habits.AddDays(d.today, -7*weeks)
	for _, l := range v.levels {
		if l.Date >= before {
			v.sum.Change = v.sum.Level - l.Level
			break
		}
	}
	var parts []stats.Contribution
	var drift float64
	for i, c := range children {
		if c.levels[len(c.levels)-1].Date != d.today {
			continue
		}
		scale := members[i].Weight / available
		if c.sum.Change != 0 {
			scale *= (min(100, c.sum.Level) - min(100, c.sum.Level-c.sum.Change)) / c.sum.Change
		}
		for _, p := range c.attribution.Parts {
			p.Points *= scale
			parts = append(parts, p)
		}
		drift += scale * c.attribution.Drift
	}
	v.sum.Drift = drift
	v.attribution = stats.Breakdown(v.sum.Change, parts, drift)
}

func (d *statData) breakdown(a stats.Attribution) map[string]any {
	parts := []map[string]any{}
	for _, p := range a.Parts {
		name := d.titles(p.Kind, p.Source)
		if p.Kind == "set" {
			name = "Set by hand"
		}
		if p.Kind == "measure" && strings.HasPrefix(p.Source, "habit:") {
			if ref, ok := measures.ParseHabitRef(p.Source); ok {
				name = d.titles("habit", ref.SeriesID)
			}
		}
		parts = append(parts, map[string]any{"source_kind": p.Kind, "source_id": p.Source, "stat_id": p.Stat, "count": p.Count, "points": stats.Whole(p.Points), "untrusted_text": map[string]any{"source": name, "stat": e2ee.Display(d.byID[p.Stat].String("title"))}})
	}
	return map[string]any{"parts": parts, "drift": stats.Whole(a.Drift), "other": a.Other}
}

func (v *statResult) row(s opsync.Entity) map[string]any {
	out := statRow(s, v.sum)
	if v.sum.Band == "" {
		out["level"], out["band"] = nil, nil
	}
	for key, value := range v.extra {
		if key == "unit" {
			out["untrusted_text"].(map[string]any)["unit"] = value
		} else {
			out[key] = value
		}
	}
	return out
}
