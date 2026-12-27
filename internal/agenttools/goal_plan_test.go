package agenttools

import (
	"encoding/json"
	"strings"
	"testing"
)

// TestGoalPlanField (fork change goal-plans, task 5.1): update_tasks plans a task
// on a goal (schedule_tasks gives its day), get_task carries plan_goal_id, and null takes it
// off the plan keeping the due date.
func TestGoalPlanField(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	out := f.mustCall(c, "create_tasks", map[string]any{"items": []any{map[string]any{"title": "Book a scan"}}, "client_request_id": "r-plan"})
	id := out["results"].([]map[string]any)[0]["id"].(string)

	f.mustCall(c, "schedule_tasks", map[string]any{"ids": []string{id}, "due": map[string]any{"date": "2026-12-22"}})
	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": id, "plan_goal_id": "goal-1"}}})
	if e := f.entity("u1", "task", id); str(e, "plan_goal_id") != "goal-1" {
		t.Fatalf("planned %v", e["plan_goal_id"])
	}
	raw, _ := json.Marshal(f.mustCall(c, "get_task", map[string]any{"id": id}))
	if !strings.Contains(string(raw), `"plan_goal_id":"goal-1"`) {
		t.Fatalf("get_task = %s", raw)
	}
	if _, err := f.call(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": id, "plan_goal_id": 4}}}); !isArgErr(err) {
		t.Fatalf("number: %v", err)
	}

	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": id, "plan_goal_id": nil}}})
	e := f.entity("u1", "task", id)
	if str(e, "plan_goal_id") != "" {
		t.Fatalf("unplanned %v", e["plan_goal_id"])
	}
	raw, _ = json.Marshal(e["due"])
	if !strings.Contains(string(raw), "2026-12-22") {
		t.Fatalf("due lost: %s", raw)
	}
}

// TestGoalPlanGoals (fork change goal-plan-goals): get_task names every goal whose plan a
// task is on, plan_goal_id first and the others in plan_goal_ids.
func TestGoalPlanGoals(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	f.task("u1", "t-run", "Run", map[string]any{"plan_goal_id": "g-fit", "plan_goal_ids": []any{"g-calm"}})
	raw, _ := json.Marshal(f.mustCall(c, "get_task", map[string]any{"id": "t-run"}))
	if !strings.Contains(string(raw), `"plan_goal_id":"g-fit"`) || !strings.Contains(string(raw), `"plan_goal_ids":["g-calm"]`) {
		t.Fatalf("get_task = %s", raw)
	}
	f.task("u1", "t-read", "Read", nil)
	raw, _ = json.Marshal(f.mustCall(c, "get_task", map[string]any{"id": "t-read"}))
	if strings.Contains(string(raw), "plan_goal_ids") {
		t.Fatalf("unplanned task names goals: %s", raw)
	}
}
