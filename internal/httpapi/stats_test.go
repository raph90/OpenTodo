package httpapi

import (
	"fmt"
	"testing"
	"time"
)

// stats 4.2: /api/v1/stats lists stats over a period and one stat's summary,
// needs a session or token, and refuses an unknown id or period.
func TestStatsRoutes(t *testing.T) {
	e := newEnv(t, true)
	resp, out := e.do("GET", "/api/v1/stats", nil)
	e.mustStatus(resp, 401, out)

	resp, out = e.do("POST", "/api/v1/auth/register", map[string]string{"email": "a@example.com", "name": "A", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/activities", map[string]any{"title": "Pizza"})
	e.mustStatus(resp, 201, out)
	pizza := out["results"].([]any)[0].(map[string]any)["id"].(string)

	now := time.Now().UnixMilli()
	ops := []map[string]any{}
	put := func(entity, id string, fields map[string]any) {
		for f, v := range fields {
			ops = append(ops, map[string]any{"id": fmt.Sprintf("op-%d", len(ops)), "entity": entity, "entityId": id, "field": f, "value": v, "ts": now, "device": "test"})
		}
	}
	put("stat", "nutrition", map[string]any{"title": "Nutrition", "kind": "effort", "baseline": 50, "lasts": "weeks", "position": 1, "created_at": now - 86_400_000})
	put("effect", "e1", map[string]any{"source_kind": "activity", "source_id": pizza, "target_kind": "stat", "target_id": "nutrition", "amount": -3, "position": 1, "created_at": now})
	resp, out = e.do("POST", "/api/v1/sync", map[string]any{"device": "test", "cursor": 0, "ops": ops})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("POST", "/api/v1/activities/"+pizza+"/log", map[string]any{})
	e.mustStatus(resp, 201, out)

	resp, out = e.do("GET", "/api/v1/stats?weeks=1", nil)
	e.mustStatus(resp, 200, out)
	list := out["stats"].([]any)
	if len(list) != 1 || out["weeks"] != 1.0 {
		t.Fatalf("stats = %v", out)
	}
	if s := list[0].(map[string]any); s["level"] != 47.0 || s["band"] != "ok" || s["change"] != -3.0 {
		t.Fatalf("Nutrition = %v", s)
	}

	resp, out = e.do("GET", "/api/v1/stats/nutrition", nil)
	e.mustStatus(resp, 200, out)
	moved := out["moved"].([]any)
	if len(moved) != 1 || moved[0].(map[string]any)["total"] != -3.0 || len(out["effects"].([]any)) != 1 {
		t.Fatalf("summary = %v", out)
	}

	if out["breakdown"] == nil {
		t.Fatal(out)
	}
	resp, out = e.do("POST", "/api/v1/stats", map[string]any{"kind": "measured", "title": "Sleep", "zero": 5, "hundred": 8, "measure_id": "hours"})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("GET", "/api/v1/stats/"+out["id"].(string), nil)
	e.mustStatus(resp, 200, out)
	if fmt.Sprint(out["bands"]) != "[25 50 75 100]" {
		t.Fatalf("measured defaults = %v", out["bands"])
	}
	if out["kind"] != "measured" || out["level"] != nil || out["band"] != nil {
		t.Fatal(out)
	}
	for _, c := range []struct {
		path string
		code int
	}{{"/api/v1/stats/nope", 404}, {"/api/v1/stats?weeks=3", 400}, {"/api/v1/stats?weeks=x", 400}} {
		resp, out = e.do("GET", c.path, nil)
		e.mustStatus(resp, c.code, out)
	}
}
