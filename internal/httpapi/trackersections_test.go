package httpapi

import "testing"

// tracker-sections (PR 165 review): REST refuses a tab neither list shows, and
// deleting a section moves its activities and measures to "No section".
func TestTrackerSectionsREST(t *testing.T) {
	e := newEnv(t, true)
	resp, out := e.do("POST", "/api/v1/auth/register", map[string]string{"email": "s@example.com", "name": "S", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)

	for _, tab := range []string{"activity", ""} {
		resp, out = e.do("POST", "/api/v1/tracker_sections", map[string]any{"name": "Food", "tab": tab})
		if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Fatalf("tab %q: %d %v", tab, resp.StatusCode, out)
		}
	}
	resp, out = e.do("POST", "/api/v1/tracker_sections", map[string]any{"name": "Food", "tab": "activities"})
	e.mustStatus(resp, 201, out)
	food := out["id"].(string)
	resp, out = e.do("PATCH", "/api/v1/tracker_sections/"+food, map[string]any{"tab": "habits"})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("patch tab: %d %v", resp.StatusCode, out)
	}

	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Chocolate", "tracker_section_id": food})
	e.mustStatus(resp, 201, out)
	choc := out["id"].(string)
	resp, out = e.do("POST", "/api/v1/measures", map[string]any{"title": "Weight", "unit": "kg", "kind": "read", "tracker_section_id": food})
	e.mustStatus(resp, 201, out)
	weight := out["id"].(string)

	resp, out = e.do("DELETE", "/api/v1/tracker_sections/"+food, nil)
	e.mustStatus(resp, 204, out)
	for _, path := range []string{"/api/v1/tasks/" + choc, "/api/v1/measures/" + weight} {
		resp, out = e.do("GET", path, nil)
		e.mustStatus(resp, 200, out)
		if out["tracker_section_id"] != nil {
			t.Fatalf("%s keeps the deleted section: %v", path, out["tracker_section_id"])
		}
	}
}
