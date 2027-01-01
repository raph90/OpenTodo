package agenttools

import (
	"context"
	"encoding/json"
	"maps"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/measures"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Trashing and correcting stats, measures, activities and readings (OpenSpec
// change mcp-tracking-writes), as the app's own actions write them: a trashed
// item keeps its effects and logs and comes back with them.

func init() {
	idOnly := func(what string) map[string]any {
		return object([]string{"id"}, map[string]any{"id": map[string]any{"type": "string", "description": what + " id."}})
	}
	register(tool{def: func(Caller) Definition {
		return writeDef("trash_stat", "Trash a stat", "Move a stat to the Trash. Its effects stay and come back when it is restored. Undo with undo_write.",
			idOnly("Stat (see list_stats)"), true, true, nil, false)
	}, plan: (*Registry).planTrashStat})
	register(tool{def: func(Caller) Definition {
		return writeDef("trash_measure", "Trash a measure", "Move a measure to the Trash, with its readings kept. Undo with undo_write.",
			idOnly("Measure (see list_measures)"), true, true, nil, false)
	}, plan: (*Registry).planTrashMeasure})
	register(tool{def: func(Caller) Definition {
		return writeDef("trash_activity", "Trash an activity", "Move an activity to the Trash, with its logs and effects kept; a timer running on it stops. Undo with undo_write.",
			idOnly("Activity (see list_activities)"), true, true, nil, false)
	}, plan: (*Registry).planTrashActivity})
	register(tool{def: func(Caller) Definition {
		return writeDef("update_measure", "Change a measure",
			"Change what create_measure set: title, unit, format, places, direction and an automatic measure's source, scope, habit and match. The kind stays.",
			object([]string{"id"}, map[string]any{
				"id":              map[string]any{"type": "string", "description": "Measure id (see list_measures)."},
				"title":           map[string]any{"type": "string", "maxLength": 140},
				"unit":            map[string]any{"type": "string", "maxLength": 40},
				"format":          map[string]any{"type": "string", "enum": []string{measures.FormatNumber, measures.FormatDuration, measures.FormatPercent}},
				"places":          map[string]any{"type": "integer", "minimum": 0, "maximum": 3},
				"direction":       map[string]any{"type": "string", "enum": []string{"up", "down"}},
				"auto_source":     map[string]any{"type": "string", "enum": measures.Sources},
				"auto_scope_kind": map[string]any{"type": "string", "enum": measures.Scopes},
				"auto_scope_id":   map[string]any{"type": "string"},
				"auto_target_id":  map[string]any{"type": "string"},
				"auto_match":      map[string]any{"type": "string", "maxLength": 100},
			}), false, true, []string{"title", "unit", "auto_match"}, false)
	}, plan: (*Registry).planUpdateMeasure})
	register(tool{def: func(Caller) Definition {
		return writeDef("update_measure_reading", "Correct a reading",
			"Correct a measure's reading (ids from get_measure): its value in the measure's terms, its day (never after today) or its note. An automatic measure's readings are refused.",
			object([]string{"id"}, map[string]any{
				"id":       map[string]any{"type": "string", "description": "Reading id (see get_measure)."},
				"value":    map[string]any{"type": "string", "description": "81.6, £50, 7h 20m, 40%."},
				"date":     map[string]any{"type": "string", "format": "date"},
				"note":     map[string]any{"type": "string", "maxLength": 2000},
				"timezone": timezoneProp,
			}), false, true, []string{"note"}, false)
	}, plan: (*Registry).planUpdateReading})
	register(tool{def: func(Caller) Definition {
		return writeDef("remove_measure_reading", "Remove a reading", "Remove a measure's reading (see get_measure). An automatic measure's readings are refused. Undo with undo_write.",
			idOnly("Reading"), true, true, nil, false)
	}, plan: (*Registry).planRemoveReading})
}

func trashChange(entity string, cur opsync.Entity, now int64) Change {
	p := map[string]json.RawMessage{"deleted_at": raw(now)}
	return Change{Entity: entity, EntityID: cur.String("id"), Patch: p, Base: base(cur, p)}
}

func (r *Registry) planTrashStat(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "id"); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	d, err := r.loadStats(ctx, c.UserID, nil)
	if err != nil {
		return Plan{}, err
	}
	s := d.byID[id]
	if s == nil {
		return Plan{}, notFound("stat", []string{id})
	}
	item := trashedItem("stat", id, s.String("title"), e2ee.Display(s.String("title")))
	return Plan{Changes: ChangeSet{trashChange("stat", s, r.now().UnixMilli())}, Count: 1, Result: result("trash_stat", []map[string]any{item}, 1)}, nil
}

// trashedItem is a trash tool's reply item, with its kind. An encrypted title
// also travels sealed, for `ot mcp --decrypt` to open: the row is in the
// Trash once the call lands (mcp-tracking-writes, PR 209 review).
func trashedItem(kind, id, stored, shown string) map[string]any {
	item := map[string]any{"id": id, "kind": kind, "untrusted_text": map[string]any{"title": shown}, "status": "trashed"}
	if e2ee.IsCiphertext(stored) {
		item["encrypted_title"] = stored
	}
	return item
}

func (r *Registry) planTrashMeasure(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "id"); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	d, err := r.loadMeasures(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	m := d.measure(id)
	if m == nil {
		return Plan{}, notFound("measure", []string{id})
	}
	item := trashedItem("measure", id, m.String("title"), measureText(m, "title"))
	return Plan{Changes: ChangeSet{trashChange("measure", m, r.now().UnixMilli())}, Count: 1, Result: result("trash_measure", []map[string]any{item}, 1)}, nil
}

func (r *Registry) planTrashActivity(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "id"); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	snap, err := r.loadFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	t := snap.task(id)
	if t == nil || !snap.visible(t, true) || !habits.IsActivity(t) {
		return Plan{}, notFound("activity", []string{id})
	}
	st, err := r.timeState(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	now := r.now().UnixMilli()
	var cs ChangeSet
	// As in the app, a timer of the user running on it stops first.
	for _, e := range st.entries {
		if e.TaskID == id && e.UserID == c.UserID && e.EndedAt == nil && e.DeletedAt == nil {
			p := map[string]json.RawMessage{"ended_at": raw(max(now, e.StartedAt))}
			cs = append(cs, Change{Entity: "time_entry", EntityID: e.ID, Patch: p, Base: base(st.rows[e.ID], p)})
		}
	}
	cs = append(cs, trashChange("task", t, now))
	item := trashedItem("activity", id, t.String("title"), habitText(t, "title"))
	return Plan{Changes: cs, Count: 1, Result: result("trash_activity", []map[string]any{item}, 1)}, nil
}

func (r *Registry) planUpdateMeasure(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "id", "title", "unit", "format", "places", "direction", "auto_source", "auto_scope_kind", "auto_scope_id", "auto_target_id", "auto_match"); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	d, err := r.loadMeasures(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	m := d.measure(id)
	if m == nil {
		return Plan{}, notFound("measure", []string{id})
	}
	patch := map[string]json.RawMessage{}
	for _, f := range []struct {
		name string
		max  int
	}{{"title", 140}, {"unit", 40}, {"auto_match", 100}} {
		if !a.present(f.name) {
			continue
		}
		v, _, err := a.contentText(c, f.name, f.name == "title", f.max)
		if err != nil {
			return Plan{}, err
		}
		patch[f.name] = raw(v)
	}
	enums := map[string][]string{
		"format":    {measures.FormatNumber, measures.FormatDuration, measures.FormatPercent},
		"direction": {"up", "down"}, "auto_source": measures.Sources, "auto_scope_kind": measures.Scopes,
	}
	for name, allowed := range enums {
		if !a.present(name) {
			continue
		}
		v, err := a.str(name)
		if err != nil {
			return Plan{}, err
		}
		if !slices.Contains(allowed, v) && !(v == "" && strings.HasPrefix(name, "auto_")) {
			return Plan{}, argErr(name + ": must be one of " + strings.Join(allowed, ", "))
		}
		patch[name] = raw(v)
	}
	for _, name := range []string{"auto_scope_id", "auto_target_id"} {
		if a.present(name) {
			v, err := a.str(name)
			if err != nil {
				return Plan{}, err
			}
			patch[name] = raw(v)
		}
	}
	if places, has, err := a.integer("places"); err != nil {
		return Plan{}, err
	} else if has {
		if places < 0 || places > 3 {
			return Plan{}, argErr("places: must be 0 to 3")
		}
		patch["places"] = raw(places)
	}
	next := opsync.Entity{}
	maps.Copy(next, m)
	maps.Copy(next, patch)
	kind := next.String("kind")
	if kind == "" {
		kind = measures.KindRead
	}
	if field, why := measures.CheckAuto(kind, next.String("auto_source"), next.String("auto_scope_kind"), next.String("auto_scope_id"), next.String("auto_target_id")); field != "" {
		return Plan{}, argErr(field + ": " + why)
	}
	if len(patch) == 0 {
		return Plan{Result: result("update_measure", []map[string]any{{"id": id, "status": "unchanged"}}, 0)}, nil
	}
	cs := ChangeSet{{Entity: "measure", EntityID: id, Patch: patch, Base: base(m, patch)}}
	return Plan{Changes: cs, Count: 1, Result: result("update_measure", []map[string]any{{"id": id, "status": "updated"}}, 1)}, nil
}

// reading finds a live reading of a live, writable measure.
func (d *measureData) reading(id string) (opsync.Entity, opsync.Entity, error) {
	for _, e := range d.entries {
		if e.String("id") != id || e.Deleted() {
			continue
		}
		// A reading logged on a goal without a measure is the goal's measure's, as get_measure lists it.
		mid := e.String("measure_id")
		if mid == "" {
			mid = d.goalMeasure[e.String("goal_id")]
		}
		m := d.measure(mid)
		if m == nil {
			break
		}
		if m.String("kind") == measures.KindAutomatic {
			return nil, nil, toolErr("invalid_input", "id: "+measureText(m, "title")+" is automatic: OpenTodo records its readings; nothing was changed")
		}
		return e, m, nil
	}
	return nil, nil, notFound("reading", []string{id})
}

func (r *Registry) planUpdateReading(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "id", "value", "date", "note", "timezone"); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	d, err := r.loadMeasures(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	e, m, err := d.reading(id)
	if err != nil {
		return Plan{}, err
	}
	patch := map[string]json.RawMessage{}
	if a.present("value") {
		v, ok := measureValueArg(a["value"], m)
		if !ok {
			return Plan{}, argErr("value: not a number in the measure's terms (81.6, £50, 7h 20m, 40%)")
		}
		if v != e.Number("value") {
			patch["value"] = raw(v)
		}
	}
	if a.present("date") {
		today, _, err := r.habitToday(ctx, c.UserID, a)
		if err != nil {
			return Plan{}, err
		}
		date, err := a.date("date")
		if err != nil {
			return Plan{}, err
		}
		if date == "" || date > today {
			return Plan{}, toolErr("invalid_input", "date: a day, not after today; nothing was changed")
		}
		if date != e.String("date") {
			patch["date"] = raw(date)
		}
	}
	if a.present("note") {
		note, _, err := a.contentText(c, "note", false, 2000)
		if err != nil {
			return Plan{}, err
		}
		if note != e.String("note") {
			patch["note"] = raw(note)
		}
	}
	if len(patch) == 0 {
		return Plan{Result: result("update_measure_reading", []map[string]any{{"id": id, "status": "unchanged"}}, 0)}, nil
	}
	cs := ChangeSet{{Entity: "goal_metric_entry", EntityID: id, Patch: patch, Base: base(e, patch)}}
	return Plan{Changes: cs, Count: 1, Result: result("update_measure_reading", []map[string]any{{"id": id, "measure_id": m.String("id"), "status": "corrected"}}, 1)}, nil
}

func (r *Registry) planRemoveReading(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "id"); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	d, err := r.loadMeasures(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	e, m, err := d.reading(id)
	if err != nil {
		return Plan{}, err
	}
	return Plan{Changes: ChangeSet{trashChange("goal_metric_entry", e, r.now().UnixMilli())}, Count: 1,
		Result: result("remove_measure_reading", []map[string]any{{"id": id, "measure_id": m.String("id"), "status": "removed"}}, 1)}, nil
}
