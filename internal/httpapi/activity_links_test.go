package httpapi

import (
	"sync"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/habits"
)

func TestSplitTaskActivityLink(t *testing.T) {
	e := registeredEnv(t)
	e.now.Freeze(time.Date(2026, 10, 12, 12, 0, 0, 0, time.UTC))
	uid := e.userID()
	seedOps(t, e, uid, "task", "activity", map[string]any{"title": "Exercise", "habit": true, "habit_activity": true, "habit_step": 3})
	seedOps(t, e, uid, "task", "walk", map[string]any{"title": "Walk", "recurrence": "every day", "due": map[string]string{"date": "2026-10-12"}})
	seedOps(t, e, uid, "effect", "link", map[string]any{"source_kind": "task", "source_id": "walk", "target_kind": "activity", "target_id": "activity"})
	resp, out := e.do("POST", "/api/v1/tasks/walk/split", map[string]any{"from": "2026-10-13", "changes": map[string]any{"title": "Run"}})
	e.mustStatus(resp, 200, out)
	piece := out["id"].(string)
	check := func(want float64) {
		t.Helper()
		rows, err := e.sync.List(t.Context(), uid, "habit_tally", false)
		if err != nil {
			t.Fatal(err)
		}
		if got := habits.ActivityTotals("activity", rows)["2026-10-12"]; got != want {
			t.Fatalf("got %v, want %v", got, want)
		}
	}
	check(0)
	resp, out = e.do("PATCH", "/api/v1/tasks/"+piece, map[string]any{"completed_at": e.now.Now().UnixMilli()})
	e.mustStatus(resp, 200, out)
	check(3)
}

func TestConcurrentTaskCompletionsFillLinkedGoalOnce(t *testing.T) {
	e, _, agent, c := agentReady(t)
	_, second := e.namedToken("Second assistant", "agent")
	uid, date := e.userID(), localToday(e.now.Now())
	seedOps(t, e, uid, "task", "activity", map[string]any{"title": "Exercise", "habit": true, "habit_activity": true})
	seedOps(t, e, uid, "task", "goal", map[string]any{"title": "Move", "habit": true, "habit_amount": 2, "recurrence": "every day", "due": map[string]string{"date": date}})
	seedOps(t, e, uid, "effect", "goal-link", map[string]any{"source_kind": "habit", "source_id": "goal", "target_kind": "activity", "target_id": "activity", "trigger": "check_in"})
	for _, id := range []string{"walk", "run", "lift"} {
		seedOps(t, e, uid, "task", id, map[string]any{"title": id})
		seedOps(t, e, uid, "effect", id+"-link", map[string]any{"source_kind": "task", "source_id": id, "target_kind": "activity", "target_id": "activity"})
	}

	// Session PATCH, agent PATCH (CallAll) and MCP each write a different tally device.
	var wg sync.WaitGroup
	wg.Go(func() {
		resp, out := e.do("PATCH", "/api/v1/tasks/walk", map[string]any{"completed_at": e.now.Now().UnixMilli()})
		if resp.StatusCode != 200 {
			t.Errorf("session PATCH: %d %v", resp.StatusCode, out)
		}
	})
	wg.Go(func() {
		resp, out := c.do("PATCH", "/api/v1/tasks/run", map[string]any{"completed_at": e.now.Now().UnixMilli()}, bearer(agent)...)
		if resp.StatusCode != 200 {
			t.Errorf("agent PATCH: %d %v", resp.StatusCode, out)
		}
	})
	c.mustTool(second, "complete_tasks", map[string]any{"ids": []string{"lift"}})
	wg.Wait()

	rows, err := e.sync.List(t.Context(), uid, "habit_tally", false)
	if err != nil {
		t.Fatal(err)
	}
	if got := habits.ActivityTotals("activity", rows)[date]; got != 3 {
		t.Fatalf("got %v servings, want 3", got)
	}
	if got := habits.ActivityTotals("goal", rows)[date]; got != 2 {
		t.Fatalf("got %v towards the goal, want 2", got)
	}
}

func TestRestHabitActivityLinkRetraction(t *testing.T) {
	for field, value := range map[string]any{"skipped": true, "deleted_at": 1234} {
		t.Run(field, func(t *testing.T) {
			e := registeredEnv(t)
			uid := e.userID()
			date := dayOffset(0)
			seedOps(t, e, uid, "task", "activity", map[string]any{"title": "Exercise", "habit": true, "habit_activity": true})
			seedOps(t, e, uid, "task", "walk", map[string]any{"title": "Walk", "habit": true, "recurrence": "every day", "due": map[string]string{"date": date}})
			seedOps(t, e, uid, "effect", "link", map[string]any{"source_kind": "habit", "source_id": "walk", "target_kind": "activity", "target_id": "activity"})
			resp, out := e.do("PATCH", "/api/v1/tasks/walk", map[string]any{"completed_at": 1000})
			e.mustStatus(resp, 200, out)
			check := func(want float64) {
				t.Helper()
				rows, err := e.sync.List(t.Context(), uid, "habit_tally", false)
				if err != nil {
					t.Fatal(err)
				}
				if got := habits.ActivityTotals("activity", rows)[date]; got != want {
					t.Fatalf("got %v servings, want %v", got, want)
				}
			}
			check(1)
			resp, out = e.do("PATCH", "/api/v1/tasks/"+occurrenceID("walk", date), map[string]any{field: value})
			e.mustStatus(resp, 200, out)
			check(0)
		})
	}
}

func TestRestTaskActivityLinkLogicalDay(t *testing.T) {
	e := registeredEnv(t)
	uid := e.userID()
	e.now.Freeze(time.Date(2026, 10, 12, 6, 0, 0, 0, time.UTC))
	e.server.tzOffsets.Store(uid, -5*60)
	seedOps(t, e, uid, "user_prefs", "me", map[string]any{"day_start": "04:00"})
	seedOps(t, e, uid, "task", "activity", map[string]any{"title": "Exercise", "habit": true, "habit_activity": true})
	seedOps(t, e, uid, "task", "walk", map[string]any{"title": "Walk"})
	seedOps(t, e, uid, "effect", "link", map[string]any{"source_kind": "task", "source_id": "walk", "target_kind": "activity", "target_id": "activity"})
	resp, out := e.do("PATCH", "/api/v1/tasks/walk", map[string]any{"completed_at": e.now.Now().UnixMilli()})
	e.mustStatus(resp, 200, out)
	rows, err := e.sync.List(t.Context(), uid, "habit_tally", false)
	if err != nil {
		t.Fatal(err)
	}

	if got := habits.ActivityTotals("activity", rows); got["2026-10-11"] != 1 {
		t.Fatalf("expected a serving before day start on the previous day, got %v", got)
	}
}

func TestRestActivityLinkActions(t *testing.T) {
	t.Run("REST", func(t *testing.T) {
		for _, action := range []string{"delete", "delete-task", "delete-occurrence", "reset", "final", "post", "backdate"} {
			t.Run(action, func(t *testing.T) {
				e := registeredEnv(t)
				uid := e.userID()
				now := time.Date(2026, 10, 14, 12, 0, 0, 0, time.UTC)
				e.now.Freeze(now)
				e.server.tzOffsets.Store(uid, -5*60)
				date := "2026-10-14"
				if action == "post" || action == "backdate" {
					date = "2026-10-11"
				}
				seedOps(t, e, uid, "user_prefs", "me", map[string]any{"day_start": "04:00"})
				seedOps(t, e, uid, "task", "activity", map[string]any{"title": "Exercise", "habit": true, "habit_activity": true})
				seedOps(t, e, uid, "habit_tally", "manual", map[string]any{"series_id": "activity", "device": "manual", "date": date, "count": 5})
				kind := "task"
				walk := map[string]any{"title": "Walk", "recurrence": "every day", "due": map[string]string{"date": date}}
				switch action {
				case "delete-task":
					delete(walk, "recurrence")
				case "delete", "final":
					kind, walk["habit"] = "habit", true
					if action == "final" {
						walk["recurrence"] = "every day until " + date
					}
				case "reset":
					seedOps(t, e, uid, "task", "parent", map[string]any{"title": "Steps", "reopen_subtasks": true, "recurrence": "every day", "due": walk["due"]})
					walk = map[string]any{"title": "Walk", "parent_id": "parent"}
				case "post", "backdate":
					seedOps(t, e, uid, "task", "goal", map[string]any{"title": "Goal", "habit": true, "habit_amount": 2, "recurrence": "every day", "due": walk["due"]})
					seedOps(t, e, uid, "effect", "goal-link", map[string]any{"source_kind": "habit", "source_id": "goal", "target_kind": "activity", "target_id": "activity", "trigger": "check_in"})
					if action == "backdate" {
						delete(walk, "recurrence")
					}
				}
				seedOps(t, e, uid, "task", "walk", walk)
				seedOps(t, e, uid, "effect", "link", map[string]any{"source_kind": kind, "source_id": "walk", "target_kind": "activity", "target_id": "activity"})
				check := func(id string, want float64) {
					t.Helper()
					rows, err := e.sync.List(t.Context(), uid, "habit_tally", false)
					if err != nil {
						t.Fatal(err)
					}
					if got := habits.ActivityTotals(id, rows); got[date] != want {
						t.Errorf("%s totals %v, want %v on %s", id, got, want, date)
					}
				}
				method, path, at := "PATCH", "/api/v1/tasks/walk", now
				if action == "post" {
					method, path = "POST", path+"/occurrences/"+date+"/complete"
				}
				if action == "post" || action == "backdate" {
					at = time.Date(2026, 10, 12, 6, 0, 0, 0, time.UTC)
				}
				resp, out := e.do(method, path, map[string]any{"completed_at": at.UnixMilli()})
				e.mustStatus(resp, 200, out)
				check("activity", 6)
				switch action {
				case "delete-task":
					resp, out = e.do("DELETE", path, nil)
					e.mustStatus(resp, 204, out)
				case "delete", "delete-occurrence":
					resp, out = e.do("DELETE", "/api/v1/tasks/"+occurrenceID("walk", date), nil)
					e.mustStatus(resp, 204, out)
				case "reset":
					resp, out = e.do("PATCH", "/api/v1/tasks/parent", map[string]any{"completed_at": now.UnixMilli()})
					e.mustStatus(resp, 200, out)
				case "final":
					e.now.Freeze(now.AddDate(0, 0, 1))
					resp, out = e.do("PATCH", path, map[string]any{"completed_at": nil})
					e.mustStatus(resp, 200, out)
				default:
					check("goal", 2)
					return
				}
				check("activity", 5)
			})
		}
	})
}
