package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"slices"
	"strings"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// goalWriteOK validates a goal create (existing nil) or patch: title is
// required on create, and when both start_date and target_date are set,
// target_date must not precede start_date (400 invalid_input).
func goalWriteOK(w http.ResponseWriter, body map[string]json.RawMessage, existing opsync.Entity) bool {
	if existing == nil {
		if _, has := body["done_at"]; !has {
			body["done_at"] = json.RawMessage("0")
		}
		if _, has := body["title"]; !has {
			writeError(w, http.StatusBadRequest, "invalid_input", "goal.title is required")
			return false
		}
	}
	for key, allowed := range goalEnums {
		raw, has := body[key]
		if !has {
			continue
		}
		var v string
		if json.Unmarshal(raw, &v) != nil || !slices.Contains(allowed, v) {
			writeError(w, http.StatusBadRequest, "invalid_input", "goal."+key+" must be one of "+strings.Join(quoted(allowed), ", "))
			return false
		}
	}
	start := goalDateField(body, existing, "start_date")
	target := goalDateField(body, existing, "target_date")
	if start != "" && target != "" && target < start {
		writeError(w, http.StatusBadRequest, "invalid_input", "goal.target_date must be on or after goal.start_date")
		return false
	}
	return true
}

func goalDateField(body map[string]json.RawMessage, existing opsync.Entity, key string) string {
	if raw, ok := body[key]; ok {
		var s string
		if json.Unmarshal(raw, &s) == nil {
			return s
		}
		return ""
	}
	if existing != nil {
		return existing.String(key)
	}
	return ""
}

// goalEnums are the Average metric's settings (goal-average-metric D1).
var goalEnums = map[string][]string{
	"metric_source":  {"", "habit"},
	"metric_group":   {"", "day", "week"},
	"metric_combine": {"", "sum", "mean"},
}

func quoted(vs []string) []string {
	out := make([]string, len(vs))
	for i, v := range vs {
		out[i] = `"` + v + `"`
	}
	return out
}

// goalHabitRef refuses a metric_habit_id that is not one of the person's live
// habit series (goal-average-metric D1).
func (s *Server) goalHabitRef(ctx context.Context, uid string, body map[string]json.RawMessage) (string, error) {
	raw, has := body["metric_habit_id"]
	if !has {
		return "", nil
	}
	var id *string
	if json.Unmarshal(raw, &id) != nil {
		return "goal.metric_habit_id must be a habit id or null", nil
	}
	if id == nil {
		return "", nil
	}
	t, err := s.sync.Get(ctx, uid, "task", *id)
	if err != nil {
		return "", err
	}
	if t == nil || t.Deleted() || !t.Bool("habit") {
		return "goal.metric_habit_id must name one of your habits", nil
	}
	return "", nil
}
