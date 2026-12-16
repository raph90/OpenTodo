package httpapi

import (
	"strings"
	"testing"
)

// measures 6.1: /api/v1/measures lists and reads measures with their values,
// records readings by id or name, refuses what record_measure refuses, and
// needs a session or token.
func TestMeasuresRoutes(t *testing.T) {
	e := newEnv(t, true)
	resp, out := e.do("POST", "/api/v1/measures/readings", map[string]any{"name": "squat", "value": 90})
	e.mustStatus(resp, 401, out)
	resp, out = e.do("GET", "/api/v1/measures", nil)
	e.mustStatus(resp, 401, out)

	resp, out = e.do("POST", "/api/v1/auth/register", map[string]string{"email": "m@example.com", "name": "M", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)

	resp, out = e.do("POST", "/api/v1/measures", map[string]any{"title": "Squat 1RM", "unit": "kg", "kind": "sometimes"})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("bad kind: %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("POST", "/api/v1/measures", map[string]any{"title": "Squat 1RM", "unit": "kg", "kind": "read"})
	e.mustStatus(resp, 201, out)
	squat := out["id"].(string)
	resp, out = e.do("POST", "/api/v1/measures", map[string]any{"title": "Savings", "unit": "£", "kind": "counted", "places": 2})
	e.mustStatus(resp, 201, out)
	savings := out["id"].(string)
	// An automatic measure Count could never read is refused whole (PR #78 review).
	for _, bad := range []map[string]any{
		{"title": "Inbox", "kind": "automatic"},
		{"title": "Tom", "kind": "automatic", "auto_source": "since"},
		{"title": "Admin", "kind": "automatic", "auto_source": "overdue", "auto_scope_kind": "label"},
	} {
		resp, out = e.do("POST", "/api/v1/measures", bad)
		if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Fatalf("%v: %d %v", bad, resp.StatusCode, out)
		}
	}
	resp, out = e.do("POST", "/api/v1/measures", map[string]any{"title": "Inbox", "kind": "automatic", "auto_source": "inbox"})
	e.mustStatus(resp, 201, out)
	inbox := out["id"].(string)
	resp, out = e.do("PATCH", "/api/v1/measures/"+inbox, map[string]any{"auto_source": "since"})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("patch to since without a habit: %d %v", resp.StatusCode, out)
	}

	resp, out = e.do("POST", "/api/v1/measures/readings", map[string]any{"name": "squat", "value": 92.5})
	e.mustStatus(resp, 201, out)
	if v := out["results"].([]any)[0].(map[string]any)["new_value"]; v != 92.5 {
		t.Fatalf("new value = %v", v)
	}
	resp, out = e.do("POST", "/api/v1/measures/"+savings+"/readings", map[string]any{"value": 3000})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/measures/"+savings+"/readings", map[string]any{"value": "£50", "add": true})
	e.mustStatus(resp, 201, out)
	if d := out["results"].([]any)[0].(map[string]any)["new_display"]; d != "£3,050.00" {
		t.Fatalf("display = %v", d)
	}

	resp, out = e.do("GET", "/api/v1/measures", nil)
	e.mustStatus(resp, 200, out)
	if n := len(out["measures"].([]any)); n != 3 {
		t.Fatalf("measures = %d", n)
	}
	resp, out = e.do("GET", "/api/v1/measures/"+squat, nil)
	e.mustStatus(resp, 200, out)
	if n := len(out["readings"].([]any)); n != 1 {
		t.Fatalf("readings = %v", out["readings"])
	}

	for _, c := range []struct {
		path string
		body map[string]any
		code int
		has  string
	}{
		{"/api/v1/measures/readings", map[string]any{"name": "s", "value": 1}, 400, "Savings"},
		{"/api/v1/measures/readings", map[string]any{"name": "weight", "value": 1}, 404, ""},
		{"/api/v1/measures/" + inbox + "/readings", map[string]any{"value": 1}, 400, "measure"},
		{"/api/v1/measures/" + squat + "/readings", map[string]any{"value": 1, "date": "2099-01-01"}, 400, "date"},
		{"/api/v1/measures/" + squat + "/readings", map[string]any{"value": 1, "colour": "red"}, 400, "colour"},
		// A null value is refused, never read as zero (PR #78 review); zero itself is a reading.
		{"/api/v1/measures/" + savings + "/readings", map[string]any{"value": nil}, 400, "value"},
	} {
		resp, out := e.do("POST", c.path, c.body)
		if resp.StatusCode != c.code || !strings.Contains(errMessage(out), c.has) {
			t.Fatalf("%s %v: %d %v", c.path, c.body, resp.StatusCode, out)
		}
	}
}
