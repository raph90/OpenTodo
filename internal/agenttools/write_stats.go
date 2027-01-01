package agenttools

import (
	"context"
	"encoding/json"
	"maps"
	"math"
	"slices"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/measures"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func init() {
	for _, create := range []bool{true, false} {
		register(tool{def: func(Caller) Definition {
			name, title, required := "update_stat", "Edit a stat", []string{"id"}
			fields := map[string]any{
				"id":                    map[string]any{"type": "string"},
				"title":                 map[string]any{"type": "string", "maxLength": 140},
				"activity_id":           map[string]any{"type": "string"},
				"confirmation_habit_id": map[string]any{"type": "string", "description": "Full check-ins confirm days. Empty string clears."},
				"window_days":           map[string]any{"type": "integer", "minimum": 1, "maximum": 3640},
				"rate_period":           map[string]any{"type": "string", "enum": []string{"day", "week"}},
				"measure_id":            map[string]any{"type": "string", "description": "A measured stat reading a measure or habit number (see list_measures) instead of an activity."},
				"read":                  map[string]any{"type": "string", "enum": []string{"estimate", "average"}, "description": "A measure: estimate (the latest test, fading without one) or average (7-day average)."},
				"fade":                  map[string]any{"type": "string", "enum": []string{"slow", "normal", "fast"}, "description": "An estimate: how fast it fades."},
				"floor":                 map[string]any{"type": []string{"number", "null"}, "description": "An estimate: the value it fades towards."},
				"zero":                  map[string]any{"type": "number", "description": "A measured stat: the value scoring 0 (the higher one when lower is better)."},
				"hundred":               map[string]any{"type": "number", "description": "A measured stat: the value scoring 100."},
				"baseline":              map[string]any{"type": "number", "minimum": 0, "maximum": 100, "description": "An effort stat: the level it drifts back to."},
				"lasts":                 map[string]any{"type": "string", "enum": []string{"days", "weeks", "months"}, "description": "An effort stat: how long a change lasts."},
				"bands":                 map[string]any{"type": "array", "minItems": 4, "maxItems": 4, "items": map[string]any{"type": "number"}, "description": "Where Bad, OK, Good and Excellent start: four numbers rising within 0 to 100."},
				"icon":                  map[string]any{"type": []string{"string", "null"}, "description": "An icon name from list_icons, or null."},
				"color":                 map[string]any{"type": "string", "description": "#rrggbb."},
				"members": map[string]any{"type": "array", "maxItems": PerCall, "description": "Complete membership. Include all members to retain.", "items": object([]string{"id", "weight"}, map[string]any{
					"id": map[string]any{"type": "string"}, "weight": map[string]any{"type": "number", "exclusiveMinimum": 0},
				})},
			}
			if create {
				name, title, required = "create_stat", "Create a stat", []string{"title", "kind"}
				fields["id"] = chosenIDProp
				fields["kind"] = map[string]any{"type": "string", "enum": []string{"effort", "measured", "composite"}}
			}
			return writeDef(name, title, "Configure a stat. effort: moved by its effects (add_effect), drifting back to baseline over lasts. "+
				"measured: an activity's rate (activity_id, optional window_days, rate_period, confirmation_habit_id) or a measure (measure_id, read, fade, floor), scored from zero to hundred. "+
				"composite: a weighted mean of member stats (members). Any kind takes title, icon, color and bands. Read stat_summary before replacing members.", object(required, fields), !create, !create, []string{"title"}, false)
		}, plan: func(r *Registry, ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
			return r.planStat(ctx, c, a, create)
		}})
	}
}

func (r *Registry) planStat(ctx context.Context, c Caller, a args, create bool) (Plan, error) {
	d, err := r.loadStats(ctx, c.UserID, nil)
	if err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	cur := d.byID[id]
	patch := map[string]json.RawMessage{}
	name, status := "update_stat", "updated"
	kind := cur.String("kind")
	allowed := []string{"id", "title"}
	if create {
		name, status = "create_stat", "created"
		allowed = append(allowed, "kind")
		id, err = a.chosenID("")
		if err != nil {
			return Plan{}, err
		}
		if id == "" {
			id = ids.New()
		}
		kind, err = a.str("kind")
		if err != nil {
			return Plan{}, err
		}
		now := stamp()
		patch["kind"], patch["created_at"], patch["position"], patch["deleted_at"] = raw(kind), raw(now), raw(now), nullRaw
		cur = nil
	} else if cur == nil {
		return Plan{}, notFound("stat", []string{id})
	}
	if create || a.present("title") {
		title, _, err := a.contentText(c, "title", true, 140)
		if err != nil {
			return Plan{}, err
		}
		patch["title"] = raw(title)
	}
	allowed = append(allowed, "icon", "color", "bands")
	if err := statLooks(a, cur, patch, create && kind == "measured"); err != nil {
		return Plan{}, err
	}
	var cs ChangeSet
	switch kind {
	case "effort":
		if err := a.only("", append(allowed, "baseline", "lasts")...); err != nil {
			return Plan{}, err
		}
		if err := effortSettings(a, create, patch); err != nil {
			return Plan{}, err
		}
	case "measured":
		if err := a.only("", append(allowed, "activity_id", "confirmation_habit_id", "window_days", "rate_period", "measure_id", "read", "fade", "floor", "zero", "hundred")...); err != nil {
			return Plan{}, err
		}
		byMeasure := a.present("measure_id") || (!a.present("activity_id") && cur.String("measure_id") != "")
		var err error
		if byMeasure {
			err = d.measureSettings(cur, a, patch)
		} else {
			err = d.activitySettings(cur, a, patch)
		}
		if err != nil {
			return Plan{}, err
		}
	case "composite":
		if err := a.only("", append(allowed, "members")...); err != nil {
			return Plan{}, err
		}
		if a.present("members") {
			cs, err = d.replaceMembers(id, a)
			if err != nil {
				return Plan{}, err
			}
		}
	default:
		return Plan{}, argErr("kind: expected effort, measured or composite")
	}
	if len(patch) > 0 {
		ch := Change{Entity: "stat", EntityID: id, Create: create, Patch: patch}
		if !create {
			ch.Base = base(cur, patch)
		}
		cs = append(ChangeSet{ch}, cs...)
	}
	if create && a.present("id") {
		if err := r.claimIDs(ctx, c, cs, map[string]bool{id: true}); err != nil {
			return Plan{}, err
		}
	}
	n := min(1, len(cs))
	return Plan{Changes: cs, Count: n, Result: result(name, []map[string]any{{"id": id, "status": status}}, n)}, nil
}

func (d *statData) activitySettings(cur opsync.Entity, a args, p map[string]json.RawMessage) error {
	if a.present("activity_id") {
		p["measure_id"] = nullRaw
	}
	if cur == nil {
		p["window_days"], p["rate_period"] = raw(14), raw("day")
	}
	for _, key := range []string{"activity_id", "confirmation_habit_id", "rate_period"} {
		if a.present(key) {
			value, err := a.str(key)
			if err != nil {
				return err
			}
			if key == "rate_period" && value != "day" && value != "week" {
				return argErr("rate_period: expected day or week")
			}
			p[key] = raw(nullable(value))
		}
	}
	for _, key := range []string{"zero", "hundred", "window_days"} {
		if a.present(key) {
			var n float64
			if json.Unmarshal(a[key], &n) != nil || opsync.IsNull(a[key]) {
				return argErr(key + ": expected number")
			}
			if key == "window_days" && (n < 1 || n > 3640 || float64(int(n)) != n) {
				return argErr("window_days: expected 1 to 3640 whole days")
			}
			p[key] = raw(n)
		}
	}
	next := opsync.Entity{}
	maps.Copy(next, cur)
	maps.Copy(next, p)
	if opsync.IsNull(next["zero"]) || opsync.IsNull(next["hundred"]) || next.Number("zero") == next.Number("hundred") {
		return argErr("zero and hundred must be distinct numbers")
	}
	snap := d.md.snap
	t := snap.task(next.String("activity_id"))
	if t == nil || !snap.visible(t, false) || !habits.IsListedActivity(t) {
		return argErr("activity_id: choose an available activity")
	}
	if id := next.String("confirmation_habit_id"); id != "" {
		h := snap.task(id)
		if h == nil || !snap.visible(h, false) || !habits.IsHabit(h) || habits.IsAvoid(h) || !opsync.IsNull(h["completed_at"]) {
			return argErr("confirmation_habit_id: choose an open habit that requires check-ins")
		}
	}
	return nil
}

func (d *statData) replaceMembers(id string, a args) (ChangeSet, error) {
	var items []args
	if json.Unmarshal(a["members"], &items) != nil || items == nil || len(items) > PerCall {
		return nil, argErr("members: expected a bounded array")
	}
	existing := map[string][]opsync.Entity{}
	parents := map[string][]string{}
	for _, e := range d.effects {
		if e.Deleted() || e.String("source_kind") != "stat" || e.String("target_kind") != "stat" {
			continue
		}
		src, target := e.String("source_id"), e.String("target_id")
		if target == id {
			existing[src] = append(existing[src], e)
		}
		parents[src] = append(parents[src], target)
	}
	// An ancestor cannot become a child. Include the parent itself.
	blocked := map[string]bool{id: true}
	queue := []string{id}
	for len(queue) > 0 {
		for _, p := range parents[queue[0]] {
			if !blocked[p] {
				blocked[p] = true
				queue = append(queue, p)
			}
		}
		queue = queue[1:]
	}
	var cs ChangeSet
	now := stamp()
	for i, m := range items {
		if err := m.only("", "id", "weight"); err != nil {
			return nil, err
		}
		src, err := m.str("id")
		if err != nil || blocked[src] || d.byID[src] == nil {
			return nil, argErr("members: unavailable, repeated or circular member")
		}
		blocked[src] = true
		var w float64
		if json.Unmarshal(m["weight"], &w) != nil || w <= 0 {
			return nil, argErr("members: expected a positive weight")
		}
		links := existing[src]
		p := map[string]json.RawMessage{}
		if len(links) == 0 {
			p["source_kind"], p["target_kind"], p["source_id"], p["target_id"] = raw("stat"), raw("stat"), raw(src), raw(id)
			p["weight"], p["position"], p["created_at"], p["deleted_at"] = raw(w), raw(now+int64(i)), raw(now), nullRaw
			cs = append(cs, Change{Entity: "effect", EntityID: ids.New(), Create: true, Patch: p})
			continue
		}
		e := links[0]
		existing[src] = links[1:]
		if e.Number("weight") != w {
			p["weight"] = raw(w)
			cs = append(cs, Change{Entity: "effect", EntityID: e.String("id"), Patch: p, Base: base(e, p)})
		}
	}
	for _, src := range slices.Sorted(maps.Keys(existing)) {
		for _, e := range existing[src] {
			p := map[string]json.RawMessage{"deleted_at": raw(now)}
			cs = append(cs, Change{Entity: "effect", EntityID: e.String("id"), Patch: p, Base: base(e, p)})
		}
	}
	return cs, nil
}

// statLooks reads what every kind takes: icon, colour and the four bands. A measured stat
// starts with the app's measured bands (25, 50, 75, 100).
func statLooks(a args, cur opsync.Entity, p map[string]json.RawMessage, measuredNew bool) error {
	if v, ok, err := a.icon(""); err != nil {
		return err
	} else if ok {
		p["icon"] = v
	}
	if a.present("color") {
		v, err := a.color("")
		if err != nil {
			return err
		}
		p["color"] = v
	}
	if measuredNew {
		p["band_bad"], p["band_ok"], p["band_good"], p["band_excellent"] = raw(25), raw(50), raw(75), raw(100)
	}
	if !a.present("bands") {
		return nil
	}
	// Read as pointers first: a null would otherwise come through as 0.
	var ptrs []*float64
	if json.Unmarshal(a["bands"], &ptrs) != nil || len(ptrs) != 4 || slices.Contains(ptrs, nil) {
		return argErr("bands: expected four numbers")
	}
	b := make([]float64, len(ptrs))
	for i, x := range ptrs {
		b[i] = *x
	}
	for i, x := range b {
		if math.IsNaN(x) || x < 0 || x > 100 || (i > 0 && x <= b[i-1]) {
			return argErr("bands: four numbers rising within 0 to 100")
		}
	}
	p["band_bad"], p["band_ok"], p["band_good"], p["band_excellent"] = raw(b[0]), raw(b[1]), raw(b[2]), raw(b[3])
	return nil
}

// effortSettings reads an effort stat's baseline (kept within 0 to 100, as the app keeps it) and how long changes last.
func effortSettings(a args, create bool, p map[string]json.RawMessage) error {
	if create {
		p["baseline"], p["lasts"] = raw(50), raw("weeks")
	}
	if v, ok, err := numberArg(a, "baseline", false); err != nil {
		return err
	} else if ok {
		var n float64
		_ = json.Unmarshal(v, &n)
		p["baseline"] = raw(math.Min(100, math.Max(0, n)))
	}
	if a.present("lasts") {
		v, err := a.str("lasts")
		if err != nil {
			return err
		}
		if v != "days" && v != "weeks" && v != "months" {
			return argErr("lasts: expected days, weeks or months")
		}
		p["lasts"] = raw(v)
	}
	return nil
}

// measureSettings reads a measured stat that reads a measure or habit number: how, how fast
// an estimate fades, towards what floor, and its zero and hundred.
func (d *statData) measureSettings(cur opsync.Entity, a args, p map[string]json.RawMessage) error {
	if a.present("measure_id") {
		p["activity_id"], p["confirmation_habit_id"] = nullRaw, nullRaw
	}
	if cur == nil || a.present("measure_id") && cur.String("measure_id") == "" {
		p["read"], p["fade"] = raw("estimate"), raw("normal")
	}
	for _, key := range []string{"measure_id", "read", "fade"} {
		if !a.present(key) {
			continue
		}
		v, err := a.str(key)
		if err != nil {
			return err
		}
		if (key == "read" && v != "estimate" && v != "average") || (key == "fade" && v != "slow" && v != "normal" && v != "fast") {
			return argErr(key + ": not one of the listed values")
		}
		p[key] = raw(v)
	}
	for _, key := range []string{"zero", "hundred"} {
		if v, ok, err := numberArg(a, key, false); err != nil {
			return err
		} else if ok {
			p[key] = v
		}
	}
	if v, ok, err := numberArg(a, "floor", true); err != nil {
		return err
	} else if ok {
		p["floor"] = v
	}
	next := opsync.Entity{}
	maps.Copy(next, cur)
	maps.Copy(next, p)
	if opsync.IsNull(next["zero"]) || opsync.IsNull(next["hundred"]) || next["zero"] == nil || next["hundred"] == nil || next.Number("zero") == next.Number("hundred") {
		return argErr("zero and hundred must be distinct numbers")
	}
	// The source is checked when it is set: a stat whose measure or habit has since gone
	// keeps taking other edits (title, icon, bands).
	if cur != nil && !a.present("measure_id") {
		return nil
	}
	id := next.String("measure_id")
	if ref, ok := measures.ParseHabitRef(id); ok {
		// Only the numbers the habit has (list_measures lists them): a check-in habit has no amount or value.
		if h := d.md.snap.task(ref.SeriesID); h == nil || !d.md.snap.visible(h, false) || !habits.IsHabit(h) || !slices.Contains(measures.HabitNumbersOf(h), ref.Number) {
			return argErr("measure_id: no habit number has this id (see list_measures)")
		}
		return nil
	}
	if d.md.measure(id) == nil {
		return argErr("measure_id: no measure has this id (see list_measures)")
	}
	return nil
}
