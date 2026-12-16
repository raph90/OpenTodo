package httpapi

import (
	"strings"
	"testing"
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
