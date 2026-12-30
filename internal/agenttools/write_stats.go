package agenttools

import (
	"context"
	"encoding/json"
	"maps"
	"slices"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/ids"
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
				"zero":                  map[string]any{"type": "number"},
				"hundred":               map[string]any{"type": "number"},
				"members": map[string]any{"type": "array", "maxItems": PerCall, "description": "Complete membership. Include all members to retain.", "items": object([]string{"id", "weight"}, map[string]any{
					"id": map[string]any{"type": "string"}, "weight": map[string]any{"type": "number", "exclusiveMinimum": 0},
				})},
			}
			if create {
				name, title, required = "create_stat", "Create a stat", []string{"title", "kind"}
				fields["id"] = chosenIDProp
				fields["kind"] = map[string]any{"type": "string", "enum": []string{"measured", "composite"}}
			}
			return writeDef(name, title, "Configure a measured activity rate (activity_id, zero, hundred, optional window_days and rate_period) or a weighted composite. Read stat_summary before replacing members.", object(required, fields), !create, !create, []string{"title"}, false)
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
	var cs ChangeSet
	switch kind {
	case "measured":
		if err := a.only("", append(allowed, "activity_id", "confirmation_habit_id", "window_days", "rate_period", "zero", "hundred")...); err != nil {
			return Plan{}, err
		}
		if !create && cur.String("activity_id") == "" {
			return Plan{}, argErr("only activity measurements can be edited")
		}
		if err := d.activitySettings(cur, a, patch); err != nil {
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
		return Plan{}, argErr("kind: expected measured or composite")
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
		p["band_bad"], p["band_ok"], p["band_good"], p["band_excellent"] = raw(25), raw(50), raw(75), raw(100)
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
