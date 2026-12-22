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
	var parent *projectdates.Dates
	if parentID != "" {
		p, err := s.sync.Get(ctx, uid, "project", parentID)
		if err != nil {
			return "", err
		}
		if p != nil && !p.Deleted() {
			d := projectdates.Of(p)
			parent = &d
		}
	}
	var children []projectdates.Child
	if existing != nil && (hasStart || hasDeadline) {
		all, err := s.sync.List(ctx, uid, "project", false)
		if err != nil {
			return "", err
		}
		id := idOf(existing["id"])
		for _, c := range all {
			if idOf(c["parent_id"]) == id && !c.Deleted() {
				var name string
				_ = json.Unmarshal(c["name"], &name)
				children = append(children, projectdates.Child{Name: name, Dates: projectdates.Of(c)})
			}
		}
	}
	if msg := projectdates.Check(own, parent, children); msg != "" {
		return "project " + msg, nil
	}
	return "", nil
}
