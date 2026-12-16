package httpapi

import (
	"net/http"
	"strconv"
)

// The stats routes (OpenSpec change stats, D5): reads in list_stats' and
// stat_summary's shapes. Stats are made and edited in the app only.

func (s *Server) registerStatRoutes(mux *routes) {
	mux.handle("GET /api/v1/stats", signedIn, s.handleStats)
	mux.handle("GET /api/v1/stats/{id}", signedIn, s.handleStats)
}

func (s *Server) handleStats(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	// rows=1: the stored rows, as GET /api/v1/{collection} gives any other
	// entity, which `ot mcp --decrypt` opens on an encrypted account.
	if q.Get("rows") == "1" && r.PathValue("id") == "" {
		r.SetPathValue("collection", "stats")
		s.handleList(w, r)
		return
	}
	args := map[string]any{}
	if v := q.Get("weeks"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid_input", "weeks: must be 1, 4 or 12")
			return
		}
		args["weeks"] = n
	}
	if v := q.Get("timezone"); v != "" {
		args["timezone"] = v
	}
	if id := r.PathValue("id"); id != "" {
		args["id"] = id
	}
	out, err := s.agentTools.StatsRoute(r.Context(), userFrom(r.Context()).ID, mustJSON(args))
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}
