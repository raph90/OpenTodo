package agenttools

import (
	"context"
	"encoding/json"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"

	"github.com/OpenTodoApp/opentodo/internal/projectdates"
)

// projectDateArgs reads start_date and deadline (YYYY-MM-DD, or null to clear)
// into the patch (OpenSpec change project-dates).
func (a args) projectDateArgs(patch map[string]json.RawMessage) error {
	for _, f := range []string{"start_date", "deadline"} {
		v, ok := a[f]
		if !ok {
			continue
		}
		if string(v) == "null" {
			patch[f] = nullRaw
			continue
		}
		d, err := a.date(f)
		if err != nil {
			return err
		}
		if d == "" {
			return argErr(f + ": must be a date in YYYY-MM-DD form, or null to clear")
		}
		patch[f] = raw(d)
	}
	return nil
}

// checkProjectDates applies the project-dates rule to a project about to be
// written (id "" for a new one): its dates and parent after the patch, and its
// live sub-projects. The snapshot (with this request's planned changes) names
// what the caller sees; the store adds the parent and sub-projects it does not
// (kept away from assistants, or private to someone else), checked but unnamed.
func (r *Registry) checkProjectDates(ctx context.Context, s *snapshot, id string, existing, patch map[string]json.RawMessage) error {
	_, hasStart := patch["start_date"]
	_, hasDeadline := patch["deadline"]
	_, hasParent := patch["parent_id"]
	if !hasStart && !hasDeadline && !hasParent {
		return nil
	}
	own := projectdates.Of(existing)
	if hasStart {
		own.Start = projectdates.Of(patch).Start
	}
	if hasDeadline {
		own.Deadline = projectdates.Of(patch).Deadline
	}
	parentRaw := existing["parent_id"]
	if hasParent {
		parentRaw = patch["parent_id"]
	}
	var pid string
	_ = json.Unmarshal(parentRaw, &pid)
	seen := func(id string) (opsync.Entity, bool) {
		p, ok := s.projects[id]
		return p, ok
	}
	parent, children, err := projectdates.Gather(ctx, r.sync, s.userID, seen, id, pid, id != "" && (hasStart || hasDeadline), s.projList)
	if err != nil {
		return err
	}
	if msg := projectdates.Check(own, parent, children); msg != "" {
		return argErr("start_date, deadline: " + msg)
	}
	return nil
}

// recheckProjectDates applies the dates rule again to planned project changes,
// each against a fresh snapshot with the changes before it: for a write whose
// plan was made outside the project-dates lock.
func (r *Registry) recheckProjectDates(ctx context.Context, c Caller, cs ChangeSet) error {
	for i, ch := range cs {
		if ch.Entity != "project" {
			continue
		}
		snap, err := r.loadFor(ctx, c, cs[:i])
		if err != nil {
			return err
		}
		existing, id := snap.projects[ch.EntityID], ch.EntityID
		if existing == nil {
			id = ""
		}
		if err := r.checkProjectDates(ctx, snap, id, existing, ch.Patch); err != nil {
			return err
		}
	}
	return nil
}

// projectDateProp is the schema of start_date and deadline on create_project and update_project.
func projectDateProp(what string) map[string]any {
	return map[string]any{"type": []string{"string", "null"}, "format": "date",
		"description": "The project's " + what + " as YYYY-MM-DD, null to clear. A sub-project's dates must sit inside its parent's, and a parent's must hold its sub-projects'; an undated parent, or side, sets no bound."}
}
