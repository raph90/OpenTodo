package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/projectdates"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// checkProjectDates validates a project's start date and deadline on a REST
// write (OpenSpec change project-dates): the rule of internal/projectdates,
// with the dates, parent and sub-projects as they will be after the write.
func (s *Server) checkProjectDates(ctx context.Context, uid string, body map[string]json.RawMessage, existing opsync.Entity) (string, error) {
	_, hasStart := body["start_date"]
	_, hasDeadline := body["deadline"]
	_, hasSector := body["sector"]
	_, hasParent := body["parent_id"]
	// A trashed project restored keeps its dates: they must still fit its parent
	// and its live sub-projects, which may have changed meanwhile (PR #166 review).
	revive := existing != nil && existing.Deleted() && string(body["deleted_at"]) == "null"
	if !hasStart && !hasDeadline && !hasSector && !hasParent && !revive {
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
		for _, f := range []string{"start_date", "deadline", "sector", "parent_id"} {
			if _, has := body[f]; has && !opsync.CanWrite(role, "project", f) {
				return "", nil
			}
		}
		// A trashed project has no role here (role ""); the restore's own
		// permission check still runs on the write. A role that may not restore
		// is left to that answer.
		if revive && role != "" && !opsync.CanWrite(role, "project", "deleted_at") {
			return "", nil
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
	if hasSector {
		own.Sector = projectdates.Of(body).Sector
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
	parent, children, err := projectdates.Gather(ctx, s.sync, uid, seen, idOf(existing["id"]), parentID, existing != nil && (hasStart || hasDeadline || hasSector || revive), nil)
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

// registerProjectDatesRoutes adds the dates check the app asks before it saves
// a project's dates (project-dates; PR #162 review): the device holds only the
// projects the person can see, so a private sub-project of a shared parent, or
// a parent they cannot open, is checked here, never named.
func (s *Server) registerProjectDatesRoutes(mux *routes) {
	mux.handle("POST /api/v1/projects/{id}/dates-check", signedIn, s.handleProjectDatesCheck)
}

// handleProjectDatesCheck answers {"problem": null} when start_date and
// deadline (each a date, or null to clear) and sector fit the rule with every relative,
// else the rule's message. It writes nothing.
func (s *Server) handleProjectDatesCheck(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	uid := userFrom(ctx).ID
	existing, err := s.sync.Get(ctx, uid, "project", r.PathValue("id"))
	if err != nil {
		s.internal(w, err)
		return
	}
	if existing == nil || existing.Deleted() {
		writeError(w, http.StatusNotFound, "not_found", "project not found")
		return
	}
	// Only someone who may change the dates is told about the rule against hidden relatives.
	if _, _, role, err := s.sync.ProjectStatus(ctx, uid, idOf(existing["id"])); err != nil {
		s.internal(w, err)
		return
	} else if !opsync.CanWrite(role, "project", "deadline") {
		writeError(w, http.StatusForbidden, "forbidden", "your role on this project does not allow changing its dates")
		return
	}
	// Fields, so the API description shows the body; absent stays absent, null clears.
	var in struct {
		StartDate json.RawMessage `json:"start_date,omitempty"`
		Deadline  json.RawMessage `json:"deadline,omitempty"`
		Sector    json.RawMessage `json:"sector,omitempty"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	body := map[string]json.RawMessage{}
	if in.StartDate != nil {
		body["start_date"] = in.StartDate
	}
	if in.Deadline != nil {
		body["deadline"] = in.Deadline
	}
	// A sector (project-sectors): a period, or null or "" to clear.
	if in.Sector != nil {
		body["sector"] = in.Sector
		if string(in.Sector) == "null" {
			body["sector"] = json.RawMessage(`""`)
		}
	}
	if !valuesOK(w, "project", body) {
		return
	}
	defer s.agentTools.LockProjectDates()()
	msg, err := s.checkProjectDates(ctx, uid, body, existing)
	if err != nil {
		s.internal(w, err)
		return
	}
	var problem any
	if msg != "" {
		problem = strings.TrimPrefix(msg, "project ")
	}
	writeJSON(w, http.StatusOK, map[string]any{"problem": problem})
}
