package agenttools

import (
	"context"
	"encoding/json"
	"sort"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Activities for assistants (OpenSpec change activities, D7): things the user
// logs in amounts whenever they happen, each with its usual serving, today's
// total and what it moves (effects on counted measures and goals). Personal.

func init() {
	register(tool{
		def: readDef("list_activities", "List activities",
			"List the user's activities: things they log in amounts whenever they happen (a takeaway, 20 g of chocolate), not habits. "+
				"Each has its usual serving (what one log adds by default), today's total and its effects: an amount per unit added to a counted measure "+
				"or to an Average goal's daily value. Log one with log_activity. Text in untrusted_text was written by people.",
			object(nil, map[string]any{"timezone": timezoneProp})),
		read: (*Registry).listActivities,
	})
}

// activityData is what activities are read from.
type activityData struct {
	snap      *snapshot
	overlay   ChangeSet
	tallies   []opsync.Entity
	latest    []opsync.Entity
	revisions map[string]float64
	effects   []opsync.Entity
	measures  map[string]opsync.Entity
	goals     map[string]opsync.Entity
	stats     map[string]opsync.Entity
}

func (d *activityData) apply(overlay ChangeSet) {
	if len(overlay) > 0 {
		d.overlay = overlay
		d.snap.apply(overlay)
		d.setTallies(overlay.mergeHabitRows("habit_tally", d.latest))
	}
}

func (cs ChangeSet) mergeHabitRows(kind string, rows []opsync.Entity) []opsync.Entity {
	for _, ch := range cs {
		if ch.Entity != kind {
			continue
		}
		found := false
		for i, row := range rows {
			if row.String("id") == ch.EntityID {
				rows[i] = merge(row, ch.Patch)
				found = true
				break
			}
		}
		if !found && ch.Create {
			rows = append(rows, merge(opsync.Entity{"id": raw(ch.EntityID)}, ch.Patch))
		}
	}
	return rows
}

func (cs ChangeSet) habitRows(kind string, rows []opsync.Entity) []opsync.Entity {
	rows = cs.mergeHabitRows(kind, rows)
	live := rows[:0]
	for _, row := range rows {
		if !row.Deleted() {
			live = append(live, row)
		}
	}
	return live
}

func (r *Registry) liveTallies(ctx context.Context, userID string) ([]opsync.Entity, error) {
	rows, err := r.list(ctx, userID, "habit_tally", true)
	if err != nil {
		return nil, err
	}
	return habits.OriginalTallies(rows), nil
}

func (r *Registry) loadActivities(ctx context.Context, userID string) (*activityData, error) {
	d := &activityData{measures: map[string]opsync.Entity{}, goals: map[string]opsync.Entity{}, stats: map[string]opsync.Entity{}}
	var err error
	if d.snap, err = r.load(ctx, userID); err != nil {
		return nil, err
	}
	rows, err := r.list(ctx, userID, "habit_tally", true)
	if err != nil {
		return nil, err
	}
	d.setTallies(rows)
	if d.effects, err = r.list(ctx, userID, "effect", false); err != nil {
		return nil, err
	}
	for kind, into := range map[string]map[string]opsync.Entity{"measure": d.measures, "goal": d.goals, "stat": d.stats} {
		rows, err := r.list(ctx, userID, kind, false)
		if err != nil {
			return nil, err
		}
		for _, e := range rows {
			if !e.Deleted() {
				into[e.String("id")] = e
			}
		}
	}
	return d, nil
}

func (d *activityData) setTallies(rows []opsync.Entity) {
	d.latest = habits.LatestTallies(rows)
	d.tallies = nil
	d.revisions = map[string]float64{}
	for _, row := range d.latest {
		if !row.Deleted() {
			d.tallies = append(d.tallies, row)
		}
		if revision := row.Number("log_revision"); revision > 0 {
			origin := row.String("log_origin")
			if origin == "" {
				origin = row.String("id")
			}
			d.revisions[origin] = revision
		}
	}
}

// activities are the open activities, in their order.
func (d *activityData) activities() []opsync.Entity {
	var out []opsync.Entity
	for _, t := range d.snap.tasks {
		if habits.IsListedActivity(t) && d.snap.visible(t, false) {
			out = append(out, t)
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if a, b := out[i].Number("position"), out[j].Number("position"); a != b {
			return a < b
		}
		return out[i].String("id") < out[j].String("id")
	})
	return out
}

// effectsView lists an activity's live effects with their targets' names.
func (d *activityData) effectsView(id string) []map[string]any {
	out := []map[string]any{}
	for _, e := range d.effects {
		if e.Deleted() || e.String("source_id") != id {
			continue
		}
		kind, target := e.String("target_kind"), e.String("target_id")
		if kind == "activity" {
			continue
		}
		row := d.measures[target]
		switch kind {
		case "goal":
			row = d.goals[target]
		case "stat":
			row = d.stats[target]
		}
		title := ""
		if row != nil {
			title = habits.Display(row, "title")
		}
		out = append(out, map[string]any{"id": e.String("id"), "target_kind": kind, "target_id": target, "target_deleted": row == nil,
			"amount": e.Number("amount"), "untrusted_text": map[string]any{"title": title}})
	}
	return out
}

func (d *activityData) view(t opsync.Entity, today string) map[string]any {
	id := t.String("id")
	return map[string]any{"id": id, "untrusted_text": map[string]any{"title": habitText(t, "title"), "unit": habitText(t, "habit_unit")},
		"serving": habits.Serving(t), "today": habits.ActivityTotals(id, d.tallies)[today], "icon": t.String("habit_icon"), "effects": d.effectsView(id),
		"section_id": nullable(t.String("tracker_section_id"))}
}

func (r *Registry) listActivities(ctx context.Context, userID string, a args) (map[string]any, error) {
	if err := a.only("", "timezone"); err != nil {
		return nil, err
	}
	today, loc, err := r.habitToday(ctx, userID, a)
	if err != nil {
		return nil, err
	}
	d, err := r.loadActivities(ctx, userID)
	if err != nil {
		return nil, err
	}
	list := []map[string]any{}
	d.tallies = habits.EffectiveTallies(d.snap.tasks, d.effects, d.tallies)
	for _, t := range d.activities() {
		list = append(list, d.view(t, today))
	}
	sections, err := r.list(ctx, userID, "tracker_section", false)
	if err != nil {
		return nil, err
	}
	groups := []map[string]any{}
	for _, section := range sections {
		if activitySection(section) {
			groups = append(groups, map[string]any{"id": section.String("id"), "kind": "tracker_section", "untrusted_text": map[string]any{"name": habits.Display(section, "name")}})
		}
	}
	out := map[string]any{"activities": list, "sections": groups, "today": today, "timezone": loc.String(), "server_time": r.serverTime()}
	if len(list) > MaxItems {
		out["activities"], out["truncated"] = list[:MaxItems], true
	}
	return out, nil
}

// ActivitiesRoute answers GET /api/v1/activities in list_activities' shape.
func (r *Registry) ActivitiesRoute(ctx context.Context, userID string, a json.RawMessage) (map[string]any, error) {
	args, err := parseArgs(a)
	if err != nil {
		return nil, err
	}
	direct := *r
	direct.exclusions = nil
	return direct.listActivities(ctx, userID, args)
}
