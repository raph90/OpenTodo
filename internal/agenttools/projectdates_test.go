package agenttools

import (
	"context"
	"encoding/json"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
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

// A date edit the caller's role refuses is forbidden whatever the hidden
// parent's dates say (PR #159 review): the role is checked before the rule.
func TestProjectDatesRoleBeforeRule(t *testing.T) {
	f := newFixture(t)
	f.put("u1", "project", "boss", map[string]any{"name": "Boss", "position": 1, "created_at": 1, "start_date": "2027-01-01", "deadline": "2027-03-31"})
	f.put("u1", "project", "shared", map[string]any{"name": "Shared", "position": 2, "created_at": 1, "parent_id": "boss"})
	shareWith(f, "shared", opsync.RoleViewer)
	for _, day := range []string{"2027-02-01", "2027-05-01"} {
		if _, err := f.call(agent("u2"), "update_project", map[string]any{"id": "shared", "deadline": day}); toolCode(err) != "forbidden" {
			t.Fatalf("viewer's deadline %s: %v", day, err)
		}
	}
}

// A plan made outside the lock (a relayed write) is checked again against the
// store as it is when the lock is taken.
func TestRecheckProjectDatesSeesNewParentDates(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	f.put("u1", "project", "boss", map[string]any{"name": "Boss", "position": 1, "created_at": 1})
	f.put("u1", "project", "kid", map[string]any{"name": "Kid", "position": 2, "created_at": 1, "parent_id": "boss"})
	p, err := f.reg.Plan(context.Background(), c, "update_project", json.RawMessage(`{"id":"kid","deadline":"2027-05-01"}`), nil)
	if err != nil {
		t.Fatal(err)
	}
	if err := f.reg.recheckProjectDates(context.Background(), c, p.Changes); err != nil {
		t.Fatalf("undated parent: %v", err)
	}
	f.put("u1", "project", "boss", map[string]any{"deadline": "2027-03-31"})
	if err := f.reg.recheckProjectDates(context.Background(), c, p.Changes); !isArgErr(err) {
		t.Fatalf("parent now due in March: %v", err)
	}
}
