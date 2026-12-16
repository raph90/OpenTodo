package httpapi

import (
	"encoding/json"
	"maps"
	"net/http"
	"slices"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/httpapi/httpx"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The activities routes (OpenSpec change activities, D7): the list in
// list_activities' shape, creating one as create_activity does and logging one
// by id or by name as log_activity does. An `agent` token writes through the
// tool registry (agent_rest.go).

func (s *Server) registerActivityRoutes(mux *routes) {
	mux.handle("GET /api/v1/activities", signedIn, s.handleListActivities)
	mux.handle("POST /api/v1/activities", signedIn, s.handleCreateActivity)
	mux.handle("POST /api/v1/activities/{id}/log", signedIn, s.handleLogActivity)
	mux.handle("POST /api/v1/activities/log", signedIn, s.handleLogActivity)
}

func (s *Server) handleListActivities(w http.ResponseWriter, r *http.Request) {
	out, err := s.agentTools.ActivitiesRoute(r.Context(), userFrom(r.Context()).ID, habitQuery(r, map[string]string{"timezone": "timezone"}))
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

// activityBody reads a body whose keys are among allowed.
func activityBody(w http.ResponseWriter, r *http.Request, allowed ...string) (map[string]json.RawMessage, bool) {
	var body map[string]json.RawMessage
	if err := readJSON(r, &body); err != nil {
		badBody(w, err)
		return nil, false
	}
	for k := range body {
		if !slices.Contains(allowed, k) {
			writeError(w, http.StatusBadRequest, "invalid_input", k+": unexpected field")
			return nil, false
		}
	}
	return body, true
}

func (s *Server) handleCreateActivity(w http.ResponseWriter, r *http.Request) {
	body, ok := activityBody(w, r, "id", "title", "unit", "serving", "icon", "effects")
	if !ok {
		return
	}
	s.applyActivityPlan(w, r, func(encrypted bool) (agenttools.Plan, error) {
		uid := userFrom(r.Context()).ID
		return s.agentTools.PlanActivityCreate(r.Context(), uid, httpx.TokenFrom(r.Context()).ID, encrypted, mustJSON(body))
	})
}

func (s *Server) handleLogActivity(w http.ResponseWriter, r *http.Request) {
	body, ok := activityBody(w, r, "name", "amount", "set_total", "date", "timezone")
	if !ok {
		return
	}
	if _, has := body["name"]; r.PathValue("id") == "" && !has {
		writeError(w, http.StatusBadRequest, "invalid_input", "name: is required")
		return
	}
	// The log reads the caller's tally and writes it back: one at a time per account.
	defer s.agentTools.LockTallies(userFrom(r.Context()).ID)()
	s.applyActivityPlan(w, r, func(encrypted bool) (agenttools.Plan, error) {
		uid := userFrom(r.Context()).ID
		return s.agentTools.PlanActivityLog(r.Context(), uid, httpx.TokenFrom(r.Context()).ID, encrypted, r.PathValue("id"), mustJSON(body))
	})
}

// applyActivityPlan writes a plan's changes as the caller's ops and answers 201.
func (s *Server) applyActivityPlan(w http.ResponseWriter, r *http.Request, plan func(encrypted bool) (agenttools.Plan, error)) {
	ctx := r.Context()
	uid := userFrom(ctx).ID
	encrypted, err := s.keys().Enabled(ctx, uid)
	if err != nil {
		s.internal(w, err)
		return
	}
	p, err := plan(encrypted)
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	ts := s.opTS()
	var ops []opsync.Op
	for _, c := range p.Changes {
		ops = append(ops, fieldOps(c.Entity, c.EntityID, c.Patch, ts)...)
	}
	if _, ok := s.applyREST(w, ctx, uid, ops, "", collectionRefusals); !ok {
		return
	}
	writeJSON(w, http.StatusCreated, p.Result)
}

// agentActivityCalls is an agent token's create or log: the tool with the body.
func agentActivityCalls(tool, id string, body map[string]json.RawMessage) []agenttools.ToolCall {
	args := map[string]json.RawMessage{}
	maps.Copy(args, body)
	if id != "" {
		args["id"] = mustJSON(id)
	}
	return []agenttools.ToolCall{{Name: tool, Args: mustJSON(args)}}
}
