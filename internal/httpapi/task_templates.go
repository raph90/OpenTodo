package httpapi

import (
	"net/http"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
)

func (s *Server) registerTaskTemplates(mux *routes) {
	mux.handle("GET /api/v1/task_templates", signedIn, s.taskTemplates("list_task_templates"))
	mux.handle("POST /api/v1/task_templates", signedIn, s.taskTemplates("save_task_template"))
	mux.handle("POST /api/v1/task_templates/{id}/use", signedIn, s.taskTemplates("use_task_template"))
	mux.handle("DELETE /api/v1/task_templates/{id}", signedIn, s.taskTemplates("remove_task_template"))
}

func (s *Server) taskTemplates(op string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx := r.Context()
		uid := userFrom(ctx).ID
		if r.Method == http.MethodGet {
			p, err := s.agentTools.TaskTemplatesRoute(ctx, uid, op, "", false)
			if err != nil {
				s.writeAgentError(w, err)
				return
			}
			writeJSON(w, http.StatusOK, p.Result)
			return
		}
		id := r.PathValue("id")
		if op == "save_task_template" {
			body, ok := allowedPlanBody(w, r, "task_id")
			if !ok {
				return
			}
			id = idOf(body["task_id"])
		}
		s.applyCreationPlan(w, r, func(encrypted bool) (agenttools.Plan, error) {
			return s.agentTools.TaskTemplatesRoute(ctx, uid, op, id, encrypted)
		})
	}
}
