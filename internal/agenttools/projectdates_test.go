package agenttools

import (
	"encoding/json"
	"strings"
	"testing"
)

// TestProjectDatesTools (OpenSpec change project-dates): create_project and
// update_project take start_date and deadline, refuse a bad date, a start after
// the deadline, a sub-project outside its parent's dates and a parent that no
// longer holds a sub-project; null clears; list_projects carries them.
func TestProjectDatesTools(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	id := func(out map[string]any) string { return out["results"].([]map[string]any)[0]["id"].(string) }
	refused := func(tool string, args map[string]any, word string) {
		t.Helper()
		if _, err := f.call(c, tool, args); !isArgErr(err) || !strings.Contains(err.Error(), word) {
			t.Fatalf("%s %v: %v", tool, args, err)
		}
	}
	launch := id(f.mustCall(c, "create_project", map[string]any{"name": "Launch", "start_date": "2027-01-01", "deadline": "2027-03-31", "client_request_id": "r-launch"}))
	if str(f.entity("u1", "project", launch), "deadline") != "2027-03-31" {
		t.Fatal("create_project did not set the deadline")
	}
	refused("create_project", map[string]any{"name": "Bad", "deadline": "31/03/2027", "client_request_id": "r-bad"}, "YYYY-MM-DD")
	refused("update_project", map[string]any{"id": launch, "start_date": "2027-04-01"}, "on or before")
	site := id(f.mustCall(c, "create_project", map[string]any{"name": "Site", "parent_id": launch, "start_date": "2027-01-10", "client_request_id": "r-site"}))
	refused("create_project", map[string]any{"name": "Late", "parent_id": launch, "deadline": "2027-05-01", "client_request_id": "r-late"}, "parent")
	refused("update_project", map[string]any{"id": site, "deadline": "2027-04-30"}, "parent")
	refused("update_project", map[string]any{"id": launch, "start_date": "2027-01-15"}, `"Site"`)
	f.mustCall(c, "update_project", map[string]any{"id": launch, "start_date": nil, "deadline": nil})
	if str(f.entity("u1", "project", launch), "deadline") != "" {
		t.Fatal("null did not clear the deadline")
	}
	// An undated parent: anything goes.
	f.mustCall(c, "update_project", map[string]any{"id": site, "deadline": "2030-01-01"})
	raw, _ := json.Marshal(f.mustCall(Caller{UserID: "u1", Scope: "read"}, "list_projects", nil)["projects"])
	if !strings.Contains(string(raw), `"start_date":"2027-01-10","deadline":"2030-01-01"`) {
		t.Fatalf("projects = %s", raw)
	}
}
