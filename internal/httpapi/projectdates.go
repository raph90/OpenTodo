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
