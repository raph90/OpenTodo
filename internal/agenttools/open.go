package agenttools

import (
	"context"
	"encoding/json"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// MaxOpenProposal is the most items an open proposal a turn sends back may hold
// (OpenSpec change assistant-proposal-editing, design D3).
const MaxOpenProposal = 50

// openEntities are the entities an open proposal may hold: those the write tools plan.
var openEntities = map[string]bool{"task": true, "project": true, "section": true, "label": true, "comment": true, "reminder": true, "note": true, "habit_tally": true, "habit_instance": true}

// OpenProposal checks an open proposal a turn sends back before the loop plans on
// top of it (assistant-proposal-editing D3): every item names an entity a write
// tool plans, every field and base value is one the op schema accepts, a change
// to an existing entity names one the user can see and has not kept away from
// AI assistants, and a new entity's id names nothing visible yet. It returns the
// items kept, in order, and how many were left out.
func (r *Registry) OpenProposal(ctx context.Context, userID string, items ChangeSet) (ChangeSet, int, error) {
	if len(items) == 0 {
		return nil, 0, nil
	}
	snap, err := r.load(ctx, userID)
	if err != nil {
		return nil, 0, err
	}
	visible := map[string]map[string]bool{"task": {}, "project": {}, "section": {}, "label": {}, "note": {}}
	for _, t := range snap.tasks {
		if snap.visible(t, true) {
			visible["task"][t.String("id")] = true
		}
	}
	for id := range snap.projects {
		visible["project"][id] = true
	}
	for id := range snap.sectionProject {
		visible["section"][id] = true
	}
	for id := range snap.labels {
		visible["label"][id] = true
	}
	notes, err := r.liveNotes(ctx, userID, snap)
	if err != nil {
		return nil, 0, err
	}
	for _, n := range notes {
		visible["note"][n.String("id")] = true
	}
	// A proposed check-in may precede its series in the returned draft.
	valid := func(c Change) bool {
		return openEntities[c.Entity] && opsync.ValidEntityID(c.EntityID) && len(c.Patch) > 0 && openFields(c)
	}
	created := map[string]bool{}
	for _, c := range items {
		if c.Entity == "task" && c.Create && !visible["task"][c.EntityID] && valid(c) &&
			!opsync.Entity(c.Patch).Deleted() && snap.visible(c.Patch, true) {
			created[c.EntityID] = true
		}
	}
	var kept ChangeSet
	seen := map[string]bool{}
	for _, c := range items {
		key := c.Entity + "\x00" + c.EntityID
		if seen[key] || !valid(c) {
			continue
		}
		known := visible[c.Entity][c.EntityID]
		if c.Entity == "habit_tally" || c.Entity == "habit_instance" {
			row, err := r.get(ctx, userID, c.Entity, c.EntityID)
			if err != nil {
				return nil, 0, err
			}
			known = row != nil && !row.Deleted()
			series := merge(row, c.Patch).String("series_id")
			newSeries := row == nil && created[series]
			if (!visible["task"][series] && !newSeries) || (row != nil && row.String("series_id") != series) {
				continue
			}
		}
		if c.Create == known {
			// A change to something not visible, or a new entity under a visible id.
			continue
		}
		seen[key] = true
		kept = append(kept, Change{Entity: c.Entity, EntityID: c.EntityID, Create: c.Create, Patch: c.Patch, Base: c.Base, LinkedDates: c.LinkedDates})
	}
	return kept, len(items) - len(kept), nil
}

// openFields reports whether every patch and base value is a field of the entity
// with a value the op schema accepts.
func openFields(c Change) bool {
	check := func(f string, v json.RawMessage) bool {
		return opsync.Validate(opsync.Op{ID: "open", Entity: c.Entity, EntityID: c.EntityID, Field: f, Value: v, TS: 1, Device: "open"}) == nil
	}
	for f, v := range c.Patch {
		if !check(f, v) {
			return false
		}
	}
	for f, v := range c.Base {
		if !check(f, v) {
			return false
		}
	}
	for f, v := range c.LinkedDates {
		if c.Entity != "task" || c.Create || c.Patch[f] == nil || (f != "due" && f != "start" && f != "deadline") || !check(f, v) {
			return false
		}
	}
	return true
}
