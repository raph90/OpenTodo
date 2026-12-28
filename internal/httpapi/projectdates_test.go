package httpapi

import (
	"strings"
	"sync"
	"testing"
)

// TestProjectDatesREST (OpenSpec change project-dates): projects take an
// optional start date and deadline; REST refuses a start after the deadline,
// a sub-project outside its parent's dates (on create, patch and move), and a
// parent's new dates that leave out a sub-project. An undated parent, or side,
// sets no bound.
func TestProjectDatesREST(t *testing.T) {
	e := ownerEnv(t)
	create := func(body map[string]any) string {
		t.Helper()
		resp, out := e.do("POST", "/api/v1/projects", body)
		e.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	refused := func(method, path string, body map[string]any, word string) {
		t.Helper()
		resp, out := e.do(method, path, body)
		e.mustStatus(resp, 400, out)
		if errCode(out) != "invalid_input" || !strings.Contains(errMessage(out), word) {
			t.Fatalf("%s %s %v: %v", method, path, body, out)
		}
	}

	launch := create(map[string]any{"name": "Launch", "start_date": "2027-01-01", "deadline": "2027-03-31"})
	resp, out := e.do("GET", "/api/v1/projects/"+launch, nil)
	e.mustStatus(resp, 200, out)
	if out["start_date"] != "2027-01-01" || out["deadline"] != "2027-03-31" {
		t.Fatalf("dates not returned: %v", out)
	}
	refused("PATCH", "/api/v1/projects/"+launch, map[string]any{"start_date": "2027-04-01"}, "on or before")

	// A sub-project inside fits; outside is refused on create.
	site := create(map[string]any{"name": "Site", "parent_id": launch, "start_date": "2027-01-10", "deadline": "2027-02-28"})
	refused("POST", "/api/v1/projects", map[string]any{"name": "Late", "parent_id": launch, "deadline": "2027-04-15"}, "2027-01-01 to 2027-03-31")
	// And on patch.
	refused("PATCH", "/api/v1/projects/"+site, map[string]any{"start_date": "2026-12-20"}, "parent")
	// The parent cannot shrink past its sub-project.
	refused("PATCH", "/api/v1/projects/"+launch, map[string]any{"deadline": "2027-02-01"}, `"Site"`)
	resp, out = e.do("PATCH", "/api/v1/projects/"+launch, map[string]any{"deadline": "2027-02-28"})
	e.mustStatus(resp, 200, out)

	// Moving a dated project under a parent it does not fit is refused.
	later := create(map[string]any{"name": "Later", "start_date": "2027-06-01"})
	refused("PATCH", "/api/v1/projects/"+later, map[string]any{"parent_id": launch}, "parent")

	// An undated parent sets no bound; nor does an undated side.
	open := create(map[string]any{"name": "Open"})
	create(map[string]any{"name": "Anything", "parent_id": open, "start_date": "2020-01-01", "deadline": "2030-01-01"})
	half := create(map[string]any{"name": "Half", "start_date": "2027-01-01"})
	create(map[string]any{"name": "Long", "parent_id": half, "start_date": "2027-02-01", "deadline": "2029-01-01"})
	refused("POST", "/api/v1/projects", map[string]any{"name": "Early", "parent_id": half, "deadline": "2026-12-01"}, "parent")

	// Clearing dates is always allowed.
	resp, out = e.do("PATCH", "/api/v1/projects/"+site, map[string]any{"start_date": nil, "deadline": nil})
	e.mustStatus(resp, 200, out)
	if out["start_date"] != nil || out["deadline"] != nil {
		t.Fatalf("cleared dates = %v", out)
	}
}

// Two edits that each pass alone must not both land (project-dates): a start
// moved past the deadline another request moves in. The check and the write
// hold one lock, so the second edit is checked against the first's result.
func TestProjectDatesConcurrentEdits(t *testing.T) {
	e := ownerEnv(t)
	resp, out := e.do("POST", "/api/v1/projects", map[string]any{"name": "Launch", "start_date": "2027-01-01", "deadline": "2027-03-31"})
	e.mustStatus(resp, 201, out)
	id := out["id"].(string)
	for round := range 25 {
		resp, out = e.do("PATCH", "/api/v1/projects/"+id, map[string]any{"start_date": "2027-01-01", "deadline": "2027-03-31"})
		e.mustStatus(resp, 200, out)
		var wg sync.WaitGroup
		for _, body := range []map[string]any{{"start_date": "2027-03-15"}, {"deadline": "2027-03-01"}} {
			wg.Add(1)
			go func(body map[string]any) {
				defer wg.Done()
				e.do("PATCH", "/api/v1/projects/"+id, body)
			}(body)
		}
		wg.Wait()
		resp, out = e.do("GET", "/api/v1/projects/"+id, nil)
		e.mustStatus(resp, 200, out)
		if s, d := out["start_date"].(string), out["deadline"].(string); s > d {
			t.Fatalf("round %d: both edits landed: %s to %s", round, s, d)
		}
	}
}

// A write the caller may not make answers the same whatever hidden dates say
// (PR #159 review): a viewer's date edit is forbidden, and a parent the caller
// cannot see is not found, inside or outside its range.
func TestProjectDatesRefusalsHideDates(t *testing.T) {
	se := newShareEnv(t)
	resp, out := se.alice.do("POST", "/api/v1/projects", map[string]any{"name": "Secret", "start_date": "2027-01-01", "deadline": "2027-03-31"})
	se.alice.mustStatus(resp, 201, out)
	secret := out["id"].(string)
	resp, out = se.alice.do("PATCH", "/api/v1/projects/"+se.project, map[string]any{"parent_id": secret})
	se.alice.mustStatus(resp, 200, out)
	se.share(se.alice, "bob@example.com", "viewer")
	for _, day := range []string{"2027-02-01", "2027-05-01"} {
		resp, out = se.bob.do("PATCH", "/api/v1/projects/"+se.project, map[string]any{"deadline": day})
		if resp.StatusCode != 403 {
			t.Fatalf("viewer's deadline %s: %d %v", day, resp.StatusCode, out)
		}
		resp, out = se.bob.do("POST", "/api/v1/projects", map[string]any{"name": "Mine", "parent_id": secret, "deadline": day})
		if resp.StatusCode != 400 || !strings.Contains(errMessage(out), "not found") {
			t.Fatalf("hidden parent, deadline %s: %d %v", day, resp.StatusCode, out)
		}
	}
}

// The app's dates check sees a sub-project the caller cannot (PR #162 review):
// bob, an admin of alice's shared project, may not shorten it past her private
// sub-project's deadline, and the answer never names it.
func TestProjectDatesCheckSeesHiddenChildren(t *testing.T) {
	se := newShareEnv(t)
	se.share(se.alice, "bob@example.com", "admin")
	resp, out := se.alice.do("POST", "/api/v1/projects", map[string]any{"name": "Secret", "parent_id": se.project, "deadline": "2027-05-01"})
	se.alice.mustStatus(resp, 201, out)
	secret := out["id"].(string)
	if resp, _ := se.bob.do("GET", "/api/v1/projects/"+secret, nil); resp.StatusCode != 404 {
		t.Fatalf("bob sees the private sub-project: %d", resp.StatusCode)
	}
	check := func(deadline string) any {
		t.Helper()
		resp, out := se.bob.do("POST", "/api/v1/projects/"+se.project+"/dates-check", map[string]any{"deadline": deadline})
		se.bob.mustStatus(resp, 200, out)
		return out["problem"]
	}
	if p := check("2027-03-31"); p == nil || strings.Contains(p.(string), "Secret") {
		t.Fatalf("shortened past the hidden sub-project: %v", p)
	}
	if p := check("2027-06-01"); p != nil {
		t.Fatalf("a deadline after it: %v", p)
	}
	if resp, _ := se.carol.do("POST", "/api/v1/projects/"+se.project+"/dates-check", map[string]any{"deadline": "2027-03-31"}); resp.StatusCode != 404 {
		t.Fatalf("carol, not a member: %d", resp.StatusCode)
	}
}

// TestProjectDatesRestoreChecked (PR #166 review): a trashed sub-project restored
// keeps its dates, so a restore that would leave it outside its parent's dates,
// shortened while it was in the Trash, is refused; one that fits goes through.
func TestProjectDatesRestoreChecked(t *testing.T) {
	e := ownerEnv(t)
	create := func(body map[string]any) string {
		t.Helper()
		resp, out := e.do("POST", "/api/v1/projects", body)
		e.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	launch := create(map[string]any{"name": "Launch", "deadline": "2027-06-30"})
	site := create(map[string]any{"name": "Site", "parent_id": launch, "deadline": "2027-05-31"})
	resp, out := e.do("DELETE", "/api/v1/projects/"+site, nil)
	if resp.StatusCode >= 300 {
		t.Fatalf("trash: %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("PATCH", "/api/v1/projects/"+launch, map[string]any{"deadline": "2027-03-31"})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("PATCH", "/api/v1/projects/"+site, map[string]any{"deleted_at": nil})
	e.mustStatus(resp, 400, out)
	if errCode(out) != "invalid_input" || !strings.Contains(errMessage(out), "parent") {
		t.Fatalf("restore outside the parent's dates: %v", out)
	}
	resp, out = e.do("PATCH", "/api/v1/projects/"+launch, map[string]any{"deadline": "2027-06-30"})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("PATCH", "/api/v1/projects/"+site, map[string]any{"deleted_at": nil})
	e.mustStatus(resp, 200, out)
}

// TestProjectDatesRestoreParentHoldsChildren (PR #168 review): restoring a
// trashed parent keeps its dates, which must still hold its live sub-projects,
// moved later while it was in the Trash.
func TestProjectDatesRestoreParentHoldsChildren(t *testing.T) {
	e := ownerEnv(t)
	create := func(body map[string]any) string {
		t.Helper()
		resp, out := e.do("POST", "/api/v1/projects", body)
		e.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	launch := create(map[string]any{"name": "Launch", "deadline": "2027-03-31"})
	site := create(map[string]any{"name": "Site", "parent_id": launch, "deadline": "2027-02-28"})
	resp, out := e.do("DELETE", "/api/v1/projects/"+launch, nil)
	if resp.StatusCode >= 300 {
		t.Fatalf("trash: %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("PATCH", "/api/v1/projects/"+site, map[string]any{"deadline": "2027-05-31"})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("PATCH", "/api/v1/projects/"+launch, map[string]any{"deleted_at": nil})
	e.mustStatus(resp, 400, out)
	if errCode(out) != "invalid_input" || !strings.Contains(errMessage(out), "Site") {
		t.Fatalf("restore around a sub-project that no longer fits: %v", out)
	}
}

// TestProjectSectorsREST (OpenSpec change project-sectors): a project takes a
// time sector beside its dates; a relative word is refused; a sub-project's
// period sits inside its parent's; dates-check reads the sector; null clears.
func TestProjectSectorsREST(t *testing.T) {
	e := ownerEnv(t)
	create := func(body map[string]any) string {
		t.Helper()
		resp, out := e.do("POST", "/api/v1/projects", body)
		e.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	refused := func(method, path string, body map[string]any, word string) {
		t.Helper()
		resp, out := e.do(method, path, body)
		e.mustStatus(resp, 400, out)
		if errCode(out) != "invalid_input" || !strings.Contains(errMessage(out), word) {
			t.Fatalf("%s %s %v: %v", method, path, body, out)
		}
	}
	house := create(map[string]any{"name": "House", "sector": "2027-Q1"})
	resp, out := e.do("GET", "/api/v1/projects/"+house, nil)
	e.mustStatus(resp, 200, out)
	if out["sector"] != "2027-Q1" {
		t.Fatalf("sector not returned: %v", out)
	}
	refused("PATCH", "/api/v1/projects/"+house, map[string]any{"sector": "next month"}, "sector")
	kitchen := create(map[string]any{"name": "Kitchen", "parent_id": house, "sector": "2027-02"})
	refused("PATCH", "/api/v1/projects/"+kitchen, map[string]any{"sector": "2027-04"}, "2027-Q1")
	refused("PATCH", "/api/v1/projects/"+house, map[string]any{"sector": "2027-01"}, `"Kitchen"`)
	// A dated sub-project past the parent's period is refused too.
	refused("PATCH", "/api/v1/projects/"+kitchen, map[string]any{"deadline": "2027-04-02"}, "2027-Q1")
	resp, out = e.do("POST", "/api/v1/projects/"+kitchen+"/dates-check", map[string]any{"sector": "2027-05"})
	e.mustStatus(resp, 200, out)
	if p, _ := out["problem"].(string); !strings.Contains(p, "2027-Q1") {
		t.Fatalf("dates-check = %v", out)
	}
	resp, out = e.do("POST", "/api/v1/projects/"+kitchen+"/dates-check", map[string]any{"sector": nil})
	e.mustStatus(resp, 200, out)
	if out["problem"] != nil {
		t.Fatalf("dates-check null = %v", out)
	}
	resp, out = e.do("PATCH", "/api/v1/projects/"+house, map[string]any{"sector": ""})
	e.mustStatus(resp, 200, out)
}
