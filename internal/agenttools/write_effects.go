package agenttools

import (
	"context"
	"encoding/json"
	"maps"
	"math"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/measures"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Connections (OpenSpec change mcp-tracking-writes): the effects the app makes
// between activities, habits, tasks, labels, projects and measures (sources)
// and stats, measures and goals (targets), read and written as the app writes
// them. A stat's members stay with update_stat.

var effectSources = []string{"activity", "habit", "task", "label", "project", "measure"}

// statTriggers are the triggers each source has on a stat (stats D2), as the app offers them.
var statTriggers = map[string][]string{
	"activity": {""}, "habit": {"done", "tiny", "missed"}, "task": {""},
	"label": {"done", "overdue"}, "project": {"done", "overdue"}, "measure": {"over", "under"},
}

func init() {
	register(tool{def: func(Caller) Definition {
		return writeDef("add_effect", "Connect two things",
			"Add an effect, as the app adds one. Pairs: an activity onto a counted measure, a goal that averages activities, or a stat (amount per unit logged, not zero); "+
				"onto a stat, a habit (trigger done, tiny or missed), a task, a label or project (trigger done or overdue) or a measure (trigger over or under a threshold), "+
				"with non-zero points and an optional daily cap, onto an effort stat; an activity, habit, task, label or project as a holding action of a measured stat (holds true, no amount); "+
				"a habit onto a read or counted measure, asked at check-in, with an optional suggested value (preset).",
			object([]string{"source_kind", "source_id", "target_kind", "target_id"}, map[string]any{
				"source_kind": map[string]any{"type": "string", "enum": effectSources},
				"source_id":   map[string]any{"type": "string"},
				"target_kind": map[string]any{"type": "string", "enum": []string{"stat", "measure", "goal"}},
				"target_id":   map[string]any{"type": "string"},
				"amount":      map[string]any{"type": "number", "description": "Points on a stat, or the amount per unit logged on a measure or goal. Not zero."},
				"trigger":     map[string]any{"type": "string", "enum": []string{"done", "tiny", "missed", "overdue", "over", "under"}, "description": "Left out for an activity or a task, which have none."},
				"threshold":   map[string]any{"type": "number", "description": "A measure source: the value it is over or under."},
				"cap":         map[string]any{"type": []string{"number", "null"}, "description": "Most points in one day, either way (a number, 0 or more)."},
				"holds":       map[string]any{"type": "boolean", "description": "A holding action of a measured stat: it stops the stat fading for 7 days."},
				"preset":      map[string]any{"type": "number", "description": "A habit onto a measure: the reading suggested at check-in."},
			}), false, false, nil, false)
	}, plan: (*Registry).planAddEffect})
	register(tool{def: func(Caller) Definition {
		return writeDef("update_effect", "Change a connection",
			"Change an effect's amount, trigger, threshold, daily cap (null clears it) or suggested reading, under add_effect's rules. A stat's members change with update_stat.",
			object([]string{"id"}, map[string]any{
				"id":        map[string]any{"type": "string", "description": "Effect id (see list_effects)."},
				"amount":    map[string]any{"type": "number"},
				"trigger":   map[string]any{"type": "string"},
				"threshold": map[string]any{"type": "number"},
				"cap":       map[string]any{"type": []string{"number", "null"}},
				"preset":    map[string]any{"type": []string{"number", "null"}},
			}), false, true, nil, false)
	}, plan: (*Registry).planUpdateEffect})
	register(tool{def: func(Caller) Definition {
		return writeDef("remove_effects", "Remove connections",
			"Remove effects (see list_effects). Undo with undo_write.",
			object([]string{"ids"}, map[string]any{
				"ids": map[string]any{"type": "array", "minItems": 1, "maxItems": PerCall, "items": map[string]any{"type": "string"}},
			}), true, true, nil, false)
	}, plan: (*Registry).planRemoveEffects})
}

func (r *Registry) listEffects(ctx context.Context, userID string, a args) (map[string]any, error) {
	if err := a.only("", "source_id", "target_id"); err != nil {
		return nil, err
	}
	src, err := a.str("source_id")
	if err != nil {
		return nil, err
	}
	tgt, err := a.str("target_id")
	if err != nil {
		return nil, err
	}
	d, err := r.loadStats(ctx, userID, nil)
	if err != nil {
		return nil, err
	}
	if err := r.keptSources(ctx, userID, d); err != nil {
		return nil, err
	}
	goals, err := r.goalTitles(ctx, userID)
	if err != nil {
		return nil, err
	}
	name := func(kind, id string) string {
		switch kind {
		case "stat":
			if s := d.byID[id]; s != nil {
				return e2ee.Display(s.String("title"))
			}
			return ""
		case "goal":
			return goals[id]
		}
		return d.titles(kind, id)
	}
	out := []map[string]any{}
	for _, e := range d.effects {
		if e.Deleted() || e.String("source_kind") == "stat" || d.keptAway(e) || (src != "" && e.String("source_id") != src) || (tgt != "" && e.String("target_id") != tgt) {
			continue
		}
		out = append(out, effectRow(e, name))
	}
	res := map[string]any{"effects": out, "server_time": r.serverTime()}
	// At most MaxItems, saying so when cut (mcp-server design D3): narrow with source_id or target_id.
	if len(out) > MaxItems {
		res["effects"], res["truncated"] = out[:MaxItems], true
	}
	return res, nil
}

// keptSources reads, only when the user keeps projects away, those projects
// and every task in them, the Trash included: an effect keeps pointing at a
// trashed task or project, and a trashed project stays kept away.
func (r *Registry) keptSources(ctx context.Context, userID string, d *statData) error {
	if r.exclusions == nil {
		return nil
	}
	if own, err := r.exclusions.own(ctx); err != nil || len(own) == 0 {
		return err
	}
	projects, err := r.list(ctx, userID, "project", true)
	if err != nil {
		return err
	}
	if d.keptProjects, err = r.keptAway(ctx, projects); err != nil || len(d.keptProjects) == 0 {
		return err
	}
	all, err := r.list(ctx, userID, "task", true)
	if err != nil {
		return err
	}
	d.keptTasks = map[string]bool{}
	for _, t := range all {
		if d.keptProjects[t.String("project_id")] {
			d.keptTasks[t.String("id")] = true
		}
	}
	return nil
}

// keptAway: an effect whose source lies in a project kept away from AI
// assistants, or is that project. It is neither listed nor changed; one whose
// source is gone stays listed, so it can be removed.
func (d *statData) keptAway(e opsync.Entity) bool {
	switch id := e.String("source_id"); e.String("source_kind") {
	case "activity", "habit", "task":
		return d.keptTasks[id]
	case "project":
		return d.keptProjects[id]
	}
	return false
}

func effectRow(e opsync.Entity, name func(kind, id string) string) map[string]any {
	sk, tk := e.String("source_kind"), e.String("target_kind")
	row := map[string]any{
		"id":     e.String("id"),
		"source": map[string]any{"kind": sk, "id": e.String("source_id")},
		"target": map[string]any{"kind": tk, "id": e.String("target_id")},
		"untrusted_text": map[string]any{
			"source": name(sk, e.String("source_id")), "target": name(tk, e.String("target_id")),
		},
		"amount": e.Number("amount"), "trigger": e.String("trigger"), "holds": e.Bool("holds"),
	}
	if sk == "measure" {
		row["threshold"] = e.Number("threshold")
	}
	if cfg, ok := habits.ParseActivityLink(e.String("activity_link")); ok && sk == "activity" && tk == "activity" && cfg.Per != nil {
		row["per"] = *cfg.Per
	}
	if !opsync.IsNull(e["cap"]) && e["cap"] != nil {
		row["cap"] = e.Number("cap")
	}
	if !opsync.IsNull(e["preset"]) && e["preset"] != nil {
		row["preset"] = e.Number("preset")
	}
	return row
}

func (r *Registry) goalTitles(ctx context.Context, userID string) (map[string]string, error) {
	goals, err := r.list(ctx, userID, "goal", false)
	if err != nil {
		return nil, err
	}
	out := map[string]string{}
	for _, g := range goals {
		if !g.Deleted() {
			out[g.String("id")] = e2ee.Display(g.String("title"))
		}
	}
	return out, nil
}

// effectEnds checks that a source and a target exist and are live, and returns the stat or measure targeted;
// adding (add_effect) also asks for an open habit, activity or task.
func (r *Registry) effectEnds(ctx context.Context, c Caller, d *statData, sk, sid, tk, tid string, adding bool) (opsync.Entity, error) {
	snap := d.md.snap
	switch sk {
	case "activity", "habit", "task":
		t := snap.task(sid)
		// A new connection needs an open source; an existing one stays editable once its habit is finished.
		ok := t != nil && snap.visible(t, false) && (!adding || opsync.IsNull(t["completed_at"]))
		switch sk {
		case "activity":
			ok = ok && habits.IsListedActivity(t)
		case "habit":
			ok = ok && habits.IsHabit(t) && !habits.IsActivity(t)
		default:
			ok = ok && !habits.IsHabit(t) && !habits.IsActivity(t)
		}
		if !ok {
			return nil, argErr("source_id: no open " + sk + " has this id")
		}
	case "label":
		if _, ok := snap.labels[sid]; !ok {
			return nil, argErr("source_id: no label has this id")
		}
	case "project":
		if p := snap.projects[sid]; p == nil || p.Deleted() {
			return nil, argErr("source_id: no project has this id")
		}
	case "measure":
		if d.md.measure(sid) == nil {
			return nil, argErr("source_id: no measure has this id")
		}
	default:
		return nil, argErr("source_kind: expected one of activity, habit, task, label, project, measure")
	}
	switch tk {
	case "stat":
		if s := d.byID[tid]; s != nil {
			return s, nil
		}
	case "measure":
		if m := d.md.measure(tid); m != nil {
			return m, nil
		}
	case "goal":
		g, err := r.get(ctx, c.UserID, "goal", tid)
		if err != nil {
			return nil, err
		}
		if g != nil && !g.Deleted() {
			// Only an average of activities takes activity effects, as the app offers goals.
			if g.String("metric_kind") != "average" || g.String("metric_source") != "activities" {
				return nil, argErr("target_id: this goal is not an average of activities, so no activity moves it")
			}
			return g, nil
		}
	default:
		return nil, argErr("target_kind: expected stat, measure or goal")
	}
	return nil, argErr("target_id: no " + tk + " has this id")
}

// fades: a measured stat read as a fading estimate, the only reading that holding
// actions keep up (stat_views.go measured); not an activity rate, an average, an
// automatic measure or a habit's number.
func (d *statData) fades(s opsync.Entity) bool {
	if s.String("kind") != "measured" || s.String("activity_id") != "" || s.String("read") == "average" {
		return false
	}
	id := s.String("measure_id")
	if _, ok := measures.ParseHabitRef(id); ok {
		return false
	}
	m := d.md.measure(id)
	return m != nil && !m.Deleted() && m.String("kind") != measures.KindAutomatic
}

// effectRules checks an effect's fields for its pair, as the app's editors allow
// them; fades says whether the target stat keeps holding actions.
func effectRules(sk, tk string, target, next opsync.Entity, fades bool) error {
	amount := next.Number("amount")
	if math.IsNaN(amount) || math.IsInf(amount, 0) {
		return argErr("amount: expected a number")
	}
	switch {
	case sk == "habit" && tk == "measure":
		if k := target.String("kind"); k != measures.KindRead && k != measures.KindCounted {
			return argErr("target_id: a habit asks for a read or counted measure only")
		}
		return nil
	case tk == "measure" || tk == "goal":
		if sk != "activity" {
			return argErr("only an activity moves a " + tk + "; a habit can ask for a measure's reading")
		}
		// Only a counted measure sums what is logged (loadMeasures derives no reading for another).
		if tk == "measure" && target.String("kind") != measures.KindCounted {
			return argErr("target_id: an activity moves a counted measure only")
		}
		if amount == 0 {
			return argErr("amount: must not be zero")
		}
		return nil
	}
	// Onto a stat.
	if target.String("kind") == "composite" {
		return argErr("target_id: a composite stat is made of stats; use update_stat's members")
	}
	if next.Bool("holds") {
		if target.String("kind") != "measured" {
			return argErr("holds: only a measured stat has holding actions")
		}
		if !fades {
			return argErr("holds: only a stat read as a fading estimate of its measure has holding actions, not an activity rate, an average, an automatic measure or a habit's number")
		}
		if sk == "measure" {
			return argErr("holds: a measure cannot be a holding action; an activity, habit, task, label or project can")
		}
		return nil
	}
	// A measured stat reads its measure; points move an effort stat only.
	if target.String("kind") != "effort" {
		return argErr("target_id: points move an effort stat; a measured stat takes holding actions (holds true)")
	}
	if !slices.Contains(statTriggers[sk], next.String("trigger")) {
		return argErr("trigger: a " + sk + " on a stat takes " + triggerList(statTriggers[sk]))
	}
	if amount == 0 {
		return argErr("amount: points must not be zero")
	}
	if c := next["cap"]; c != nil && !opsync.IsNull(c) && next.Number("cap") < 0 {
		return argErr("cap: must be 0 or more")
	}
	return nil
}

func triggerList(ts []string) string {
	if len(ts) == 1 && ts[0] == "" {
		return "no trigger"
	}
	return strings.Join(ts, ", ")
}

// numberArg reads an optional number; a null is reported when allowed.
func numberArg(a args, name string, nullOK bool) (json.RawMessage, bool, error) {
	v, ok := a[name]
	if !ok {
		return nil, false, nil
	}
	if opsync.IsNull(v) {
		if !nullOK {
			return nil, false, argErr(name + ": expected a number")
		}
		return nullRaw, true, nil
	}
	var n float64
	if json.Unmarshal(v, &n) != nil || math.IsNaN(n) || math.IsInf(n, 0) {
		return nil, false, argErr(name + ": expected a number")
	}
	return raw(n), true, nil
}

func (r *Registry) planAddEffect(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "source_kind", "source_id", "target_kind", "target_id", "amount", "trigger", "threshold", "cap", "holds", "preset"); err != nil {
		return Plan{}, err
	}
	var sk, sid, tk, tid string
	for _, p := range []struct {
		name string
		to   *string
	}{{"source_kind", &sk}, {"source_id", &sid}, {"target_kind", &tk}, {"target_id", &tid}} {
		v, err := a.str(p.name)
		if err != nil {
			return Plan{}, err
		}
		if v == "" {
			return Plan{}, argErr(p.name + ": required")
		}
		*p.to = v
	}
	d, err := r.loadStats(ctx, c.UserID, nil)
	if err != nil {
		return Plan{}, err
	}
	if err := r.keptSources(ctx, c.UserID, d); err != nil {
		return Plan{}, err
	}
	target, err := r.effectEnds(ctx, c, d, sk, sid, tk, tid, true)
	if err != nil {
		return Plan{}, err
	}
	now := stamp()
	patch := map[string]json.RawMessage{
		"source_kind": raw(sk), "source_id": raw(sid), "target_kind": raw(tk), "target_id": raw(tid),
		"amount": raw(0), "trigger": raw(""), "threshold": raw(0), "cap": nullRaw, "holds": raw(false),
		"position": raw(now), "created_at": raw(now), "deleted_at": nullRaw,
	}
	for _, name := range []string{"amount", "threshold"} {
		if v, ok, err := numberArg(a, name, false); err != nil {
			return Plan{}, err
		} else if ok {
			patch[name] = v
		}
	}
	if v, ok, err := numberArg(a, "cap", true); err != nil {
		return Plan{}, err
	} else if ok {
		patch["cap"] = v
	}
	if a.present("trigger") {
		t, err := a.str("trigger")
		if err != nil {
			return Plan{}, err
		}
		patch["trigger"] = raw(t)
	} else if ts := statTriggers[sk]; tk == "stat" && len(ts) > 0 {
		patch["trigger"] = raw(ts[0])
	}
	if a.present("holds") {
		h, err := a.boolean("holds")
		if err != nil {
			return Plan{}, err
		}
		patch["holds"] = raw(h)
		if h {
			patch["amount"], patch["trigger"], patch["cap"] = raw(0), raw(""), nullRaw
		}
	}
	id := ids.New()
	if sk == "habit" && tk == "measure" {
		// One link per habit and measure, with the app's own id for it.
		id = ids.NameID("habit-measure-link", sid+":"+tid)
		patch = map[string]json.RawMessage{
			"source_kind": raw(sk), "source_id": raw(sid), "target_kind": raw(tk), "target_id": raw(tid),
			"preset": nullRaw, "created_at": raw(now), "deleted_at": nullRaw,
		}
		if v, ok, err := numberArg(a, "preset", true); err != nil {
			return Plan{}, err
		} else if ok {
			patch["preset"] = v
		}
		if e := d.effectByID[id]; e != nil && !e.Deleted() {
			return Plan{}, toolErr("conflict", "this habit already asks for this measure; change it with update_effect ("+id+")")
		}
	} else if a.present("preset") {
		return Plan{}, argErr("preset: only a habit onto a measure takes one")
	}
	next := opsync.Entity{}
	maps.Copy(next, patch)
	if err := effectRules(sk, tk, target, next, d.fades(target)); err != nil {
		return Plan{}, err
	}
	ch := Change{Entity: "effect", EntityID: id, Create: true, Patch: patch}
	if cur := d.effectByID[id]; cur != nil {
		ch.Create, ch.Base = false, base(cur, patch)
	}
	return Plan{Changes: ChangeSet{ch}, Count: 1, Result: result("add_effect", []map[string]any{{"id": id, "status": "created"}}, 1)}, nil
}

func (r *Registry) planUpdateEffect(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "id", "amount", "trigger", "threshold", "cap", "preset"); err != nil {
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
	if err := r.keptSources(ctx, c.UserID, d); err != nil {
		return Plan{}, err
	}
	cur := d.effectByID[id]
	if cur == nil || cur.Deleted() || d.keptAway(cur) {
		return Plan{}, notFound("effect", []string{id})
	}
	sk, tk := cur.String("source_kind"), cur.String("target_kind")
	if sk == "stat" {
		return Plan{}, argErr("id: a stat's member changes with update_stat")
	}
	if sk == "activity" && tk == "activity" {
		return Plan{}, argErr("id: an activity link changes with link_activities")
	}
	target, err := r.effectEnds(ctx, c, d, sk, cur.String("source_id"), tk, cur.String("target_id"), false)
	if err != nil {
		return Plan{}, err
	}
	patch := map[string]json.RawMessage{}
	for _, name := range []string{"amount", "threshold"} {
		if v, ok, err := numberArg(a, name, false); err != nil {
			return Plan{}, err
		} else if ok {
			patch[name] = v
		}
	}
	for _, name := range []string{"cap", "preset"} {
		if v, ok, err := numberArg(a, name, true); err != nil {
			return Plan{}, err
		} else if ok {
			patch[name] = v
		}
	}
	if a.present("trigger") {
		t, err := a.str("trigger")
		if err != nil {
			return Plan{}, err
		}
		patch["trigger"] = raw(t)
	}
	habitLink := sk == "habit" && tk == "measure"
	for k := range patch {
		if habitLink != (k == "preset") {
			return Plan{}, argErr(k + ": this connection has no such setting")
		}
		if cur.Bool("holds") && k != "preset" {
			return Plan{}, argErr(k + ": a holding action has no amount, trigger or cap; remove it instead")
		}
	}
	next := opsync.Entity{}
	maps.Copy(next, cur)
	maps.Copy(next, patch)
	if err := effectRules(sk, tk, target, next, d.fades(target)); err != nil {
		return Plan{}, err
	}
	if len(patch) == 0 {
		return Plan{Count: 0, Result: result("update_effect", []map[string]any{{"id": id, "status": "unchanged"}}, 0)}, nil
	}
	ch := Change{Entity: "effect", EntityID: id, Patch: patch, Base: base(cur, patch)}
	return Plan{Changes: ChangeSet{ch}, Count: 1, Result: result("update_effect", []map[string]any{{"id": id, "status": "updated"}}, 1)}, nil
}

func (r *Registry) planRemoveEffects(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "ids"); err != nil {
		return Plan{}, err
	}
	list, err := a.idList("ids")
	if err != nil {
		return Plan{}, err
	}
	d, err := r.loadStats(ctx, c.UserID, nil)
	if err != nil {
		return Plan{}, err
	}
	if err := r.keptSources(ctx, c.UserID, d); err != nil {
		return Plan{}, err
	}
	var missing []string
	var cs ChangeSet
	items := []map[string]any{}
	now := stamp()
	for _, id := range list {
		cur := d.effectByID[id]
		if cur == nil || cur.Deleted() || d.keptAway(cur) {
			missing = append(missing, id)
			continue
		}
		if cur.String("source_kind") == "stat" {
			return Plan{}, argErr("ids: " + id + " is a stat's member; change members with update_stat")
		}
		p := map[string]json.RawMessage{"deleted_at": raw(now)}
		cs = append(cs, Change{Entity: "effect", EntityID: id, Patch: p, Base: base(cur, p)})
		items = append(items, map[string]any{"id": id, "status": "removed"})
	}
	if len(missing) > 0 {
		return Plan{}, notFound("effect", missing)
	}
	return Plan{Changes: cs, Count: len(cs), Result: result("remove_effects", items, len(cs))}, nil
}
