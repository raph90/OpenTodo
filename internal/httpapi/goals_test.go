package httpapi

import (
	"testing"
)

// goals 1.3: authenticated CRUD on /api/v1/goals and /api/v1/goal_metric_entries,
// unauthenticated 401, and invalid date range 400.
func TestGoalsCollection(t *testing.T) {
	e := newEnv(t, true)

	// Unauthenticated request is rejected with 401.
	resp, out := e.do("GET", "/api/v1/goals", nil)
	e.mustStatus(resp, 401, out)

	resp, out = e.do("POST", "/api/v1/auth/register", map[string]string{"email": "g@example.com", "name": "G", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)

	// Invalid date range (target_date < start_date) returns 400.
	resp, out = e.do("POST", "/api/v1/goals", map[string]any{
		"title":       "Half marathon",
		"start_date":  "2026-06-01",
		"target_date": "2026-05-01",
	})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("bad dates: %d %v", resp.StatusCode, out)
	}

	// Create goal.
	resp, out = e.do("POST", "/api/v1/goals", map[string]any{
		"title":           "Run a half marathon",
		"start_date":      "2026-01-01",
		"target_date":     "2026-06-30",
		"pinned_to_today": true,
	})
	e.mustStatus(resp, 201, out)
	gid := out["id"].(string)

	// List goals.
	resp, out = e.do("GET", "/api/v1/goals", nil)
	e.mustStatus(resp, 200, out)
	if n := len(out["goals"].([]any)); n != 1 {
		t.Fatalf("goals count = %d", n)
	}

	// Patch goal with invalid target_date fails.
	resp, out = e.do("PATCH", "/api/v1/goals/"+gid, map[string]any{"target_date": "2025-12-31"})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("bad patch: %d %v", resp.StatusCode, out)
	}

	// A description goes through the op log and reads back (goal-description).
	resp, out = e.do("PATCH", "/api/v1/goals/"+gid, map[string]any{"description": "Why: run with Sam"})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("GET", "/api/v1/goals/"+gid, nil)
	e.mustStatus(resp, 200, out)
	if out["description"] != "Why: run with Sam" {
		t.Fatalf("description = %v", out["description"])
	}

	// Create metric entry.
	resp, out = e.do("POST", "/api/v1/goal_metric_entries", map[string]any{
		"goal_id": gid,
		"date":    "2026-03-01",
		"value":   10.5,
		"note":    "First 10k",
	})
	e.mustStatus(resp, 201, out)

	// Delete goal (tombstone).
	resp, out = e.do("DELETE", "/api/v1/goals/"+gid, nil)
	e.mustStatus(resp, 204, out)
}

// goal-average-metric 1.2: the Average settings are checked: enum values, and a
// habit source must name one of the person's habits; no token is 401.
func TestGoalAverageSettings(t *testing.T) {
	e := newEnv(t, true)
	resp, out := e.do("PATCH", "/api/v1/goals/x", map[string]any{"metric_group": "week"})
	e.mustStatus(resp, 401, out)
	resp, out = e.do("POST", "/api/v1/auth/register", map[string]string{"email": "avg@example.com", "name": "A", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)

	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Read in bed", "recurrence": "every day", "due": map[string]any{"date": "2026-03-01"}, "habit": true, "habit_measure": true, "habit_unit": "pages"})
	e.mustStatus(resp, 201, out)
	habit := out["id"].(string)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Not a habit"})
	e.mustStatus(resp, 201, out)
	plain := out["id"].(string)

	resp, out = e.do("POST", "/api/v1/goals", map[string]any{"title": "Pages", "metric_kind": "average", "metric_group": "fortnight"})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("bad group: %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("POST", "/api/v1/goals", map[string]any{
		"title": "Pages", "metric_kind": "average", "metric_source": "habit", "metric_habit_id": habit,
		"metric_group": "week", "metric_combine": "sum", "metric_fill": 0, "metric_window_weeks": 8, "metric_target": 100,
	})
	e.mustStatus(resp, 201, out)
	gid := out["id"].(string)
	if out["metric_habit_id"] != habit || out["metric_combine"] != "sum" {
		t.Fatalf("goal = %v", out)
	}
	resp, out = e.do("PATCH", "/api/v1/goals/"+gid, map[string]any{"metric_habit_id": plain})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("not a habit: %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("PATCH", "/api/v1/goals/"+gid, map[string]any{"metric_combine": "median"})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("bad combine: %d %v", resp.StatusCode, out)
	}
	// At or above with a start over the target, or Below with one under it, would score backwards.
	for _, patch := range []map[string]any{{"metric_start": 150}, {"metric_direction": "below"}} {
		resp, out = e.do("PATCH", "/api/v1/goals/"+gid, patch)
		if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Fatalf("%v: %d %v", patch, resp.StatusCode, out)
		}
	}
	resp, out = e.do("PATCH", "/api/v1/goals/"+gid, map[string]any{"metric_direction": "below", "metric_start": 150})
	e.mustStatus(resp, 200, out)
}
