package httpapi

import (
	"context"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// activities 6.2: /api/v1/activities lists, creates and logs activities by id
// or by name, refuses what log_activity refuses, and needs a session or token.
func TestActivitiesRoutes(t *testing.T) {
	e := newEnv(t, true)
	resp, out := e.do("GET", "/api/v1/activities", nil)
	e.mustStatus(resp, 401, out)
	resp, out = e.do("POST", "/api/v1/activities/log", map[string]any{"name": "choc"})
	e.mustStatus(resp, 401, out)

	resp, out = e.do("POST", "/api/v1/auth/register", map[string]string{"email": "a@example.com", "name": "A", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)

	resp, out = e.do("POST", "/api/v1/activities", map[string]any{"title": "Chocolate", "unit": "g", "serving": 20})
	e.mustStatus(resp, 201, out)
	choc := out["results"].([]any)[0].(map[string]any)["id"].(string)
	resp, out = e.do("POST", "/api/v1/activities", map[string]any{"title": "Chores"})
	e.mustStatus(resp, 201, out)

	resp, out = e.do("POST", "/api/v1/activities/log", map[string]any{"name": "choc", "amount": 45})
	e.mustStatus(resp, 201, out)
	if item := out["results"].([]any)[0].(map[string]any); item["id"] != choc || item["total"] != 45.0 {
		t.Fatalf("logged = %v", item)
	}
	resp, out = e.do("POST", "/api/v1/activities/"+choc+"/log", map[string]any{})
	e.mustStatus(resp, 201, out)
	if total := out["results"].([]any)[0].(map[string]any)["total"]; total != 65.0 {
		t.Fatalf("a serving more = %v", total)
	}
	resp, out = e.do("GET", "/api/v1/activities", nil)
	e.mustStatus(resp, 200, out)
	if list := out["activities"].([]any); len(list) != 2 || list[0].(map[string]any)["today"] != 65.0 {
		t.Fatalf("activities = %v", list)
	}

	for _, c := range []struct {
		path string
		body map[string]any
		code int
		has  string
	}{
		{"/api/v1/activities/log", map[string]any{"name": "pizza"}, 404, ""},
		{"/api/v1/activities/log", map[string]any{"name": "ch"}, 400, "Chocolate, Chores"},
		{"/api/v1/activities/log", map[string]any{}, 400, "name"},
		{"/api/v1/activities/" + choc + "/log", map[string]any{"amount": 0}, 400, "amount"},
		{"/api/v1/activities/" + choc + "/log", map[string]any{"date": "2099-01-01"}, 400, "date"},
		{"/api/v1/activities/" + choc + "/log", map[string]any{"colour": "red"}, 400, "colour"},
		{"/api/v1/activities", map[string]any{"title": "Run", "serving": -1}, 400, "serving"},
	} {
		resp, out := e.do("POST", c.path, c.body)
		if resp.StatusCode != c.code || !strings.Contains(errMessage(out), c.has) {
			t.Fatalf("%s %v: %d %v", c.path, c.body, resp.StatusCode, out)
		}
	}
}

// Logs at the same moment each count: the tally is read and written back one
// call at a time (PR #78 review).
func TestConcurrentActivityLogsAllCount(t *testing.T) {
	e := newEnv(t, true)
	resp, out := e.do("POST", "/api/v1/auth/register", map[string]string{"email": "a@example.com", "name": "A", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/activities", map[string]any{"title": "Water", "unit": "glasses"})
	e.mustStatus(resp, 201, out)
	id := out["results"].([]any)[0].(map[string]any)["id"].(string)
	const n = 20
	var wg sync.WaitGroup
	for range n {
		wg.Go(func() {
			if resp, out := e.do("POST", "/api/v1/activities/"+id+"/log", map[string]any{"amount": 1}); resp.StatusCode != 201 {
				t.Errorf("log: %d %v", resp.StatusCode, out)
			}
		})
	}
	wg.Wait()
	resp, out = e.do("GET", "/api/v1/activities", nil)
	e.mustStatus(resp, 200, out)
	if today := out["activities"].([]any)[0].(map[string]any)["today"]; today != float64(n) {
		t.Fatalf("today = %v, want %d", today, n)
	}
}

// The habit route and an agent token's REST logs take the same lock (PR #80
// review): amounts logged at once each count.
func TestConcurrentHabitAndAgentLogsAllCount(t *testing.T) {
	e, _, agent, c := agentReady(t)
	resp, out := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Water", "due": map[string]any{"date": localToday(e.now.Now())}, "recurrence": "every day", "habit": true})
	e.mustStatus(resp, 201, out)
	water := out["id"].(string)
	resp, out = e.do("PATCH", "/api/v1/tasks/"+water, map[string]any{"habit_amount": 50, "habit_unit": "glasses"})
	e.mustStatus(resp, 200, out)
	const n = 12
	var wg sync.WaitGroup
	for range n {
		wg.Go(func() {
			if resp, out := e.do("POST", "/api/v1/habits/"+water+"/log", map[string]any{"amount": 1}); resp.StatusCode != 200 {
				t.Errorf("habit log: %d %v", resp.StatusCode, out)
			}
		})
	}
	wg.Wait()
	resp, out = e.do("POST", "/api/v1/habits/"+water+"/log", map[string]any{"amount": 1})
	e.mustStatus(resp, 200, out)
	if got := out["habit"].(map[string]any)["today_amount"]; got != float64(n+1) {
		t.Fatalf("today_amount = %v, want %d", got, n+1)
	}

	resp, out = e.do("POST", "/api/v1/activities", map[string]any{"title": "Tea"})
	e.mustStatus(resp, 201, out)
	tea := out["results"].([]any)[0].(map[string]any)["id"].(string)
	for range n {
		wg.Go(func() {
			if resp, out := c.do("POST", "/api/v1/activities/"+tea+"/log", map[string]any{"amount": 1}, bearer(agent)...); resp.StatusCode != 201 {
				t.Errorf("agent log: %d %v", resp.StatusCode, out)
			}
		})
	}
	wg.Wait()
	resp, out = e.do("GET", "/api/v1/activities", nil)
	e.mustStatus(resp, 200, out)
	for _, a := range out["activities"].([]any) {
		if a := a.(map[string]any); a["id"] == tea && a["today"] != float64(n) {
			t.Fatalf("tea today = %v, want %d", a["today"], n)
		}
	}
}

// Two editors of a shared amount habit write the same server tally: logs made
// at once from both accounts each count (PR #80 review).
func TestConcurrentSharedHabitLogsAllCount(t *testing.T) {
	e := newEnv(t, true)
	resp, out := e.do("POST", "/api/v1/auth/register", map[string]string{"email": "owner@example.com", "name": "Owner", "password": davPassword})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/projects", map[string]any{"name": "Team"})
	e.mustStatus(resp, 201, out)
	team := out["id"].(string)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Water", "project_id": team, "due": map[string]any{"date": localToday(e.now.Now())}, "recurrence": "every day", "habit": true})
	e.mustStatus(resp, 201, out)
	water := out["id"].(string)
	resp, out = e.do("PATCH", "/api/v1/tasks/"+water, map[string]any{"habit_amount": 50, "habit_unit": "glasses"})
	e.mustStatus(resp, 200, out)

	ctx := context.Background()
	a := auth.NewService(e.db, time.Hour, false)
	owner, err := a.UserByEmail(ctx, "owner@example.com")
	if err != nil {
		t.Fatal(err)
	}
	_, invite, err := a.CreateInvitation(ctx, owner, "member@example.com", 0)
	if err != nil {
		t.Fatal(err)
	}
	member, err := a.Register(ctx, "member@example.com", "Member", davPassword, invite)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.sync.AddMember(ctx, owner.ID, team, member.ID, opsync.RoleEditor); err != nil {
		t.Fatal(err)
	}
	m := newClientFor(e)
	resp, out = m.do("POST", "/api/v1/auth/login", map[string]string{"email": "member@example.com", "password": davPassword})
	m.mustStatus(resp, 200, out)

	const n = 10
	var wg sync.WaitGroup
	for _, c := range []*env{e, m} {
		for range n {
			wg.Go(func() {
				if resp, out := c.do("POST", "/api/v1/habits/"+water+"/log", map[string]any{"amount": 1}); resp.StatusCode != 200 {
					t.Errorf("habit log: %d %v", resp.StatusCode, out)
				}
			})
		}
	}
	wg.Wait()
	resp, out = e.do("POST", "/api/v1/habits/"+water+"/log", map[string]any{"amount": 1})
	e.mustStatus(resp, 200, out)
	if got := out["habit"].(map[string]any)["today_amount"]; got != float64(2*n+1) {
		t.Fatalf("today_amount = %v, want %d", got, 2*n+1)
	}
}
