package httpapi

import (
	"context"
	"encoding/json"

	"github.com/OpenTodoApp/opentodo/internal/projectdates"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// checkProjectDates validates a project's start date and deadline on a REST
// write (OpenSpec change project-dates): the rule of internal/projectdates,
// with the dates, parent and sub-projects as they will be after the write.
func (s *Server) checkProjectDates(ctx context.Context, uid string, body map[string]json.RawMessage, existing opsync.Entity) (string, error) {
	_, hasStart := body["start_date"]
	_, hasDeadline := body["deadline"]
	_, hasParent := body["parent_id"]
	if !hasStart && !hasDeadline && !hasParent {
		return "", nil
	}
	// Nothing hidden is read for a write that will be refused anyway (PR #159
	// review): a date or parent field the caller's role cannot change is left to
	// the write's own 403, and a parent the caller cannot see to validateParent's
	// "not found", so neither answer depends on dates the caller cannot read.
	if existing != nil {
		_, _, role, err := s.sync.ProjectStatus(ctx, uid, idOf(existing["id"]))
		if err != nil {
			return "", err
		}
		for _, f := range []string{"start_date", "deadline", "parent_id"} {
			if _, has := body[f]; has && !opsync.CanWrite(role, "project", f) {
				return "", nil
			}
		}
	}
	if pid := idOf(body["parent_id"]); hasParent && pid != "" {
		if p, err := s.sync.Get(ctx, uid, "project", pid); err != nil {
			return "", err
		} else if p == nil || p.Deleted() {
			return "", nil
		}
	}
	own := projectdates.Of(existing)
	if hasStart {
		own.Start = projectdates.Of(body).Start
	}
	if hasDeadline {
		own.Deadline = projectdates.Of(body).Deadline
	}
	parentID := idOf(body["parent_id"])
	if !hasParent && existing != nil {
		parentID = idOf(existing["parent_id"])
	}
	// The parent and every sub-project count, also those uid cannot see (a private
	// sub-project of a shared parent): they are checked, never named.
	var getErr error
	seen := func(id string) (opsync.Entity, bool) {
		e, err := s.sync.Get(ctx, uid, "project", id)
		if err != nil && getErr == nil {
			getErr = err
		}
		return e, e != nil
	}
	parent, children, err := projectdates.Gather(ctx, s.sync, uid, seen, idOf(existing["id"]), parentID, existing != nil && (hasStart || hasDeadline), nil)
	if err == nil {
		err = getErr
	}
	if err != nil {
		return "", err
	}
	if msg := projectdates.Check(own, parent, children); msg != "" {
		return "project " + msg, nil
	}
	return "", nil
}
