package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/habits"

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
	if msg := averageRangeProblem(body, existing); msg != "" {
		writeError(w, http.StatusBadRequest, "invalid_input", msg)
		return false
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
	"metric_source":  {"", "habit", "activities"},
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
	if t == nil || !habits.IsHabit(t) {
		return "goal.metric_habit_id must name one of your habits", nil
	}
	return "", nil
}

// averageRangeProblem: an Average goal saved with its settings scores from its
// start to its target, so At or above needs a start at or below the target and
// Below a start above it (goal-average-metric spec rule 5).
func averageRangeProblem(body map[string]json.RawMessage, existing opsync.Entity) string {
	field := func(k string) json.RawMessage {
		if v, ok := body[k]; ok {
			return v
		}
		if existing != nil {
			return existing[k]
		}
		return nil
	}
	if opsync.StringOf(field("metric_kind")) != "average" || opsync.StringOf(field("metric_group")) == "" {
		return ""
	}
	target := field("metric_target")
	if opsync.IsNull(target) || len(target) == 0 {
		return ""
	}
	t := opsync.NumberOf(target)
	start := 0.0
	if s := field("metric_start"); len(s) > 0 && !opsync.IsNull(s) {
		start = opsync.NumberOf(s)
	}
	if opsync.StringOf(field("metric_direction")) == "below" {
		if start <= t {
			return "goal.metric_start must be above goal.metric_target for direction below"
		}
	} else if start > t {
		return "goal.metric_start must not be above goal.metric_target for direction above"
	}
	return ""
}
