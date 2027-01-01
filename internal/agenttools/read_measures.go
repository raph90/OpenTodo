package agenttools

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/measures"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Measures for assistants (OpenSpec change measures, D7): the numbers the
// user tracks, with values computed by internal/measures as every device does,
// and each habit's numbers (habit:<task>:<number>[:<weeks>]). Personal.

// MaxMeasureDays is the longest range get_measure returns.
const MaxMeasureDays = 400

func init() {
	register(tool{
		def: readDef("list_measures", "List measures",
			"List the numbers the user tracks (measures), each with its kind (read: the latest reading; counted: a running sum; automatic: recorded daily by OpenTodo), "+
				"unit, direction (up or down is better), value and display text, and change over the last 7 days. "+
				"Habit numbers (a habit's streak, strength, kept rate over 4 weeks, amount or value) are listed too, with habit_number true. Text in untrusted_text was written by people.",
			object(nil, map[string]any{"timezone": timezoneProp})),
		read: (*Registry).listMeasures,
	})
	register(tool{
		def: readDef("get_measure", "Get a measure",
			"Get one measure (or habit number) with its readings between two days, oldest first. Default: the last 90 days.",
			object([]string{"id"}, map[string]any{
				"id":       map[string]any{"type": "string", "description": "Measure id or habit number id (see list_measures)."},
				"from":     map[string]any{"type": "string", "format": "date", "description": "First local day, YYYY-MM-DD."},
				"to":       map[string]any{"type": "string", "format": "date", "description": "Last local day, YYYY-MM-DD; at most 400 days after from. Default: today."},
				"timezone": timezoneProp,
			})),
		read: (*Registry).getMeasure,
	})
}

// measureData is what measures are read from: the user's measures, their
// readings and, for habit numbers, the tasks and tallies.
type measureData struct {
	measures []opsync.Entity
	readings map[string][]measures.Reading // by measure id
	// entries are every goal_metric_entry read, for the levels set by hand (stat-set-one-offs).
	entries []opsync.Entity
	// goalMeasure maps a goal onto its measure, for its entries logged without one (D3).
	goalMeasure map[string]string
	snap        *snapshot
	opts        habits.Options
}

func (r *Registry) loadMeasures(ctx context.Context, userID string) (*measureData, error) {
	ms, err := r.list(ctx, userID, "measure", false)
	if err != nil {
		return nil, err
	}
	entries, err := r.list(ctx, userID, "goal_metric_entry", false)
	if err != nil {
		return nil, err
	}
	goals, err := r.list(ctx, userID, "goal", false)
	if err != nil {
		return nil, err
	}
	// A goal's entries logged without a measure belong to the goal's measure (D3).
	goalMeasure := map[string]string{}
	for _, g := range goals {
		if id := g.String("metric_measure_id"); id != "" && !strings.HasPrefix(id, "habit:") {
			goalMeasure[g.String("id")] = id
		}
	}
	d := &measureData{measures: ms, readings: map[string][]measures.Reading{}, entries: entries, goalMeasure: goalMeasure}
	for _, e := range entries {
		id := e.String("measure_id")
		if id == "" {
			id = goalMeasure[e.String("goal_id")]
		}
		if id == "" || e.String("date") == "" {
			continue
		}
		d.readings[id] = append(d.readings[id], measures.Reading{ID: e.String("id"), Date: e.String("date"), Value: e.Number("value"),
			Mode: e.String("mode"), Note: habits.Display(e, "note"), CreatedAt: int64(e.Number("created_at"))})
	}
	if d.snap, err = r.load(ctx, userID); err != nil {
		return nil, err
	}
	if d.opts, err = r.habitOptions(ctx, userID); err != nil {
		return nil, err
	}
	// A counted measure adds what its activities' logs move (activities D4).
	effects, err := r.list(ctx, userID, "effect", false)
	if err != nil {
		return nil, err
	}
	if len(effects) > 0 {
		for _, m := range ms {
			if !m.Deleted() && m.String("kind") == measures.KindCounted {
				id := m.String("id")
				d.readings[id] = append(d.readings[id], measures.ActivityReadings(id, effects, d.snap.tasks, d.opts.Tallies)...)
			}
		}
	}
	for id := range d.readings {
		measures.Sort(d.readings[id])
	}
	return d, nil
}

func (d *measureData) measure(id string) opsync.Entity {
	for _, m := range d.measures {
		if m.String("id") == id && !m.Deleted() {
			return m
		}
	}
	return nil
}

// measureText is a measure's title for an answer; ciphertext reads as encrypted.
func measureText(m opsync.Entity, field string) string { return e2ee.Display(m.String(field)) }

// measureView is a measure as list_measures answers it.
func measureView(m opsync.Entity, rs []measures.Reading, today string) map[string]any {
	kind, format, unit, places, direction := m.String("kind"), m.String("format"), measureText(m, "unit"), m.Number("places"), m.String("direction")
	// A field never written reads as its schema default (D2).
	if kind == "" {
		kind = measures.KindRead
	}
	if format == "" {
		format = measures.FormatNumber
	}
	if direction == "" {
		direction = "up"
	}
	if _, set := m["places"]; !set {
		places = 1
	}
	if kind == measures.KindAutomatic {
		format = measures.AutoFormat(m.String("auto_source"))
		if format != measures.FormatNumber {
			unit = ""
		}
		places = 0
	}
	out := map[string]any{"id": m.String("id"), "untrusted_text": map[string]any{"title": measureText(m, "title"), "unit": unit}, "kind": kind, "format": format,
		"direction": direction, "value": nil, "display": "", "change_7d": nil, "section_id": nullable(m.String("tracker_section_id"))}
	if kind == measures.KindAutomatic {
		out["source"], out["scope"], out["scope_id"] = m.String("auto_source"), m.String("auto_scope_kind"), m.String("auto_scope_id")
	}
	// An encrypted unit stays out of display, which is not untrusted_text: the
	// number alone, the unit in untrusted_text (ot mcp --decrypt opens it there).
	shownUnit := unit
	if e2ee.IsCiphertext(m.String("unit")) {
		shownUnit = ""
	}
	addValue(out, kind, rs, today, format, shownUnit, places)
	return out
}

func addValue(out map[string]any, kind string, rs []measures.Reading, today, format, unit string, places float64) {
	v, ok := measures.ValueAt(kind, rs, today)
	if !ok {
		return
	}
	out["value"], out["display"] = v, measures.Format(format, unit, places, v)
	if before, ok := measures.ValueAt(kind, rs, habits.AddDays(today, -7)); ok {
		out["change_7d"] = v - before
	}
}

// habitNumberView is a habit number as list_measures answers it.
func (d *measureData) habitNumberView(ref measures.HabitRef, series opsync.Entity, today string) map[string]any {
	rs := measures.HabitSeries(ref, series, d.snap.tasks, today, d.opts, habits.AddDays(today, -7))
	unit, format, places := measures.HabitFormat(series, ref.Number)
	name := ref.Number
	if ref.Number == "rate" || ref.Number == "amount" {
		name += " over 4 weeks"
	}
	out := map[string]any{"id": ref.String(), "untrusted_text": map[string]any{"title": habits.Display(series, "title") + " › " + name, "unit": unit},
		"kind": measures.KindRead, "habit_number": true, "format": format, "direction": "up", "value": nil, "display": "", "change_7d": nil}
	addValue(out, measures.KindRead, rs, today, format, unit, places)
	return out
}

func (r *Registry) listMeasures(ctx context.Context, userID string, a args) (map[string]any, error) {
	if err := a.only("", "timezone"); err != nil {
		return nil, err
	}
	today, loc, err := r.habitToday(ctx, userID, a)
	if err != nil {
		return nil, err
	}
	d, err := r.loadMeasures(ctx, userID)
	if err != nil {
		return nil, err
	}
	list := []map[string]any{}
	for _, m := range d.measures {
		if !m.Deleted() {
			list = append(list, measureView(m, d.readings[m.String("id")], today))
		}
	}
	for _, t := range d.snap.tasks {
		if !habits.IsOpen(t) || !d.snap.visible(t, false) {
			continue
		}
		if _, ok := habits.Rule(t); !ok {
			continue
		}
		for _, n := range measures.HabitNumbersOf(t) {
			list = append(list, d.habitNumberView(measures.HabitRef{SeriesID: t.String("id"), Number: n, Weeks: 4}, t, today))
		}
	}
	out := map[string]any{"measures": list, "today": today, "timezone": loc.String(), "server_time": r.serverTime()}
	if len(list) > MaxItems {
		out["measures"], out["truncated"] = list[:MaxItems], true
	}
	return out, nil
}

func (r *Registry) getMeasure(ctx context.Context, userID string, a args) (map[string]any, error) {
	if err := a.only("", "id", "from", "to", "timezone"); err != nil {
		return nil, err
	}
	id, err := a.str("id")
	if err != nil || id == "" {
		return nil, argErr("id: the measure id is required")
	}
	today, loc, err := r.habitToday(ctx, userID, a)
	if err != nil {
		return nil, err
	}
	from, err := a.date("from")
	if err != nil {
		return nil, err
	}
	to, err := a.date("to")
	if err != nil {
		return nil, err
	}
	if to == "" {
		to = today
	}
	if from == "" {
		from = habits.AddDays(to, -89)
	}
	if from > to || habits.AddDays(from, MaxMeasureDays) < to {
		return nil, argErr("from, to: from must not be after to, and at most 400 days apart")
	}
	d, err := r.loadMeasures(ctx, userID)
	if err != nil {
		return nil, err
	}
	var view map[string]any
	var rs []measures.Reading
	if ref, ok := measures.ParseHabitRef(id); ok {
		series := d.snap.task(ref.SeriesID)
		if series == nil || !d.snap.visible(series, true) {
			return nil, notFound("measure", []string{id})
		}
		view = d.habitNumberView(ref, series, today)
		rs = measures.HabitSeries(ref, series, d.snap.tasks, today, d.opts, from)
	} else {
		m := d.measure(id)
		if m == nil {
			return nil, notFound("measure", []string{id})
		}
		view, rs = measureView(m, d.readings[id], today), d.readings[id]
	}
	readings := []map[string]any{}
	for _, x := range rs {
		if x.Date >= from && x.Date <= to {
			readings = append(readings, readingView(x))
		}
	}
	return map[string]any{"measure": view, "readings": readings, "from": from, "to": to, "today": today, "timezone": loc.String(), "server_time": r.serverTime()}, nil
}

// MeasuresRoute serves /api/v1/measures with the shapes of list_measures and
// get_measure for a session or token caller.
func (r *Registry) MeasuresRoute(ctx context.Context, userID, id string, a json.RawMessage) (map[string]any, error) {
	args, err := parseArgs(a)
	if err != nil {
		return nil, err
	}
	direct := *r
	direct.exclusions = nil
	if id == "" {
		return direct.listMeasures(ctx, userID, args)
	}
	args["id"] = raw(id)
	return direct.getMeasure(ctx, userID, args)
}

// readingView is a reading as get_measure answers it; its note is user text.
func readingView(x measures.Reading) map[string]any {
	out := map[string]any{"id": x.ID, "date": x.Date, "value": x.Value, "created_at": x.CreatedAt}
	if x.Mode != "" {
		out["mode"] = x.Mode
	}
	if x.Note != "" {
		out["untrusted_text"] = map[string]any{"note": x.Note}
	}
	// Worked out from an activity's logs (activities D4): not a stored reading.
	if x.ActivityID != "" {
		out["activity_id"], out["count"] = x.ActivityID, x.Count
		out["untrusted_text"] = map[string]any{"activity": x.Activity}
	}
	return out
}
