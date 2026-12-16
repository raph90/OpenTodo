package httpapi

import (
	"encoding/json"
	"maps"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/httpapi/httpx"
	"github.com/OpenTodoApp/opentodo/internal/measures"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The measures routes (OpenSpec change measures, D7): the list and one measure
// with its readings in the shapes of list_measures and get_measure (a habit
// number's id too), and recording a reading as record_measure does. Creating,
// editing and deleting a measure are the generic /api/v1/measures routes,
// checked by measureWriteOK. An `agent` token records through the tool
// registry (agent_rest.go).

func (s *Server) registerMeasureRoutes(mux *routes) {
	mux.handle("GET /api/v1/measures", signedIn, s.handleListMeasures)
	mux.handle("GET /api/v1/measures/{id}", signedIn, s.handleGetMeasure)
	mux.handle("POST /api/v1/measures/{id}/readings", signedIn, s.handleRecordMeasure)
	mux.handle("POST /api/v1/measures/readings", signedIn, s.handleRecordMeasure)
}

func (s *Server) handleListMeasures(w http.ResponseWriter, r *http.Request) {
	// rows=1: the stored rows, as GET /api/v1/{collection} gives any other
	// entity, which `ot mcp --decrypt` opens on an encrypted account.
	if r.URL.Query().Get("rows") == "1" {
		r.SetPathValue("collection", "measures")
		s.handleList(w, r)
		return
	}
	out, err := s.agentTools.MeasuresRoute(r.Context(), userFrom(r.Context()).ID, "", habitQuery(r, map[string]string{"timezone": "timezone"}))
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleGetMeasure(w http.ResponseWriter, r *http.Request) {
	args := habitQuery(r, map[string]string{"from": "from", "to": "to", "timezone": "timezone"})
	out, err := s.agentTools.MeasuresRoute(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"), args)
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleRecordMeasure(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	uid := userFrom(ctx).ID
	var body map[string]json.RawMessage
	if err := readJSON(r, &body); err != nil {
		badBody(w, err)
		return
	}
	for k := range body {
		if !slices.Contains([]string{"name", "value", "add", "date", "note", "timezone"}, k) {
			writeError(w, http.StatusBadRequest, "invalid_input", k+": unexpected field (name, value, add, date, note and timezone are accepted)")
			return
		}
	}
	if v, ok := body["value"]; ok && isJSONNull(v) {
		writeError(w, http.StatusBadRequest, "invalid_input", "value: must be a number or text in the measure's terms, not null")
		return
	} else if ok {
		// REST takes a number; text in the measure's terms is accepted too.
		// As plain decimal text, so 1e3 reads as 1000 (measures.Parse takes no exponent).
		var n float64
		if json.Unmarshal(v, &n) == nil {
			body["value"] = mustJSON(strconv.FormatFloat(n, 'f', -1, 64))
		}
	} else {
		writeError(w, http.StatusBadRequest, "invalid_input", "value: is required")
		return
	}
	encrypted, err := s.keys().Enabled(ctx, uid)
	if err != nil {
		s.internal(w, err)
		return
	}
	plan, err := s.agentTools.PlanMeasureReading(ctx, uid, httpx.TokenFrom(ctx).ID, encrypted, r.PathValue("id"), mustJSON(body))
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	ts := s.opTS()
	var ops []opsync.Op
	for _, c := range plan.Changes {
		ops = append(ops, fieldOps(c.Entity, c.EntityID, c.Patch, ts)...)
	}
	if _, ok := s.applyREST(w, ctx, uid, ops, "", collectionRefusals); !ok {
		return
	}
	writeJSON(w, http.StatusCreated, plan.Result)
}

// agentRecordMeasureCalls is an agent token's reading: record_measure with the body.
func agentRecordMeasureCalls(id string, body map[string]json.RawMessage) []agenttools.ToolCall {
	args := map[string]json.RawMessage{}
	maps.Copy(args, body)
	if v, ok := args["value"]; ok && !isJSONNull(v) {
		var n float64
		if json.Unmarshal(v, &n) == nil {
			args["value"] = mustJSON(strconv.FormatFloat(n, 'f', -1, 64))
		}
	}
	if id != "" {
		args["id"] = mustJSON(id)
	}
	return []agenttools.ToolCall{{Name: "record_measure", Args: mustJSON(args)}}
}

// measureEnums are the closed values of a measure's fields (D2).
var measureEnums = map[string][]string{
	"kind":            {measures.KindRead, measures.KindCounted, measures.KindAutomatic},
	"format":          {measures.FormatNumber, measures.FormatDuration, measures.FormatPercent},
	"direction":       {"up", "down"},
	"auto_source":     append([]string{""}, measures.Sources...),
	"auto_scope_kind": append([]string{""}, measures.Scopes...),
}

// measureWriteOK checks a measure created or patched through /api/v1/measures.
func measureWriteOK(w http.ResponseWriter, body map[string]json.RawMessage, existing opsync.Entity) bool {
	if existing == nil {
		if _, has := body["title"]; !has {
			writeError(w, http.StatusBadRequest, "invalid_input", "measure.title is required")
			return false
		}
	}
	for key, allowed := range measureEnums {
		raw, has := body[key]
		if !has {
			continue
		}
		var v string
		if json.Unmarshal(raw, &v) != nil || !slices.Contains(allowed, v) {
			writeError(w, http.StatusBadRequest, "invalid_input", "measure."+key+" must be one of "+strings.Join(quoted(allowed), ", "))
			return false
		}
	}
	if raw, has := body["places"]; has {
		var n float64
		if json.Unmarshal(raw, &n) != nil || n < 0 || n > 3 || n != float64(int(n)) {
			writeError(w, http.StatusBadRequest, "invalid_input", "measure.places must be a whole number from 0 to 3")
			return false
		}
	}
	// The automatic configuration as it will stand after the write: the body
	// over the stored measure. A measure Count can't read never gets readings.
	merged := func(key string) string {
		if raw, has := body[key]; has {
			var v string
			_ = json.Unmarshal(raw, &v)
			return v
		}
		if existing != nil {
			return existing.String(key)
		}
		return ""
	}
	kind := merged("kind")
	if kind == "" {
		kind = measures.KindRead
	}
	if field, why := measures.CheckAuto(kind, merged("auto_source"), merged("auto_scope_kind"), merged("auto_scope_id"), merged("auto_target_id")); field != "" {
		writeError(w, http.StatusBadRequest, "invalid_input", "measure."+field+": "+why)
		return false
	}
	return true
}

// isJSONNull reports a JSON null, which decodes into a number as zero without an error.
func isJSONNull(v json.RawMessage) bool {
	t := strings.TrimSpace(string(v))
	return t == "" || t == "null"
}
