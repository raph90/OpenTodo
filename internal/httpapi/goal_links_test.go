package httpapi

import "testing"

func TestExportSharedGoalLinks(t *testing.T) {
	e := registeredEnv(t)
	for _, parent := range []string{"race", "fitness"} {
		resp, out := e.do("POST", "/api/v1/goal_links", map[string]any{
			"goal_id": parent, "target_kind": "goal", "target_id": "run", "weight": 3, "contributes": parent == "race",
		})
		e.mustStatus(resp, 201, out)
	}
	links := exportEntities(e)["goal_links"].([]any)
	if len(links) != 2 {
		t.Fatalf("want both parents: %v", links)
	}
	for _, value := range links {
		link := value.(map[string]any)
		if link["target_id"] != "run" || link["target_kind"] != "goal" || link["weight"] != float64(3) || link["contributes"] != (link["goal_id"] == "race") {
			t.Fatalf("lost goal relationship: %v", link)
		}
	}
}
