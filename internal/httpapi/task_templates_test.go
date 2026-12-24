package httpapi

import "testing"

func TestTaskTemplatesREST(t *testing.T) {
	e := newEnv(t, true)
	const path = "/api/v1/task_templates"
	resp, out := e.do("GET", path, nil)
	e.mustStatus(resp, 401, out)
	for _, item := range []struct{ method, suffix string }{{"POST", ""}, {"POST", "/x/use"}, {"DELETE", "/x"}} {
		resp, out = e.do(item.method, path+item.suffix, nil)
		e.mustStatus(resp, 401, out)
	}
	resp, out = e.do("POST", "/api/v1/auth/register", map[string]string{"email": "template@example.com", "name": "Ada", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", path, map[string]any{})
	e.mustStatus(resp, 400, out)
	resp, out = e.do("POST", path, map[string]any{"task_id": "missing"})
	e.mustStatus(resp, 404, out)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Ship a PBI", "priority": 2})
	e.mustStatus(resp, 201, out)
	root := out["id"].(string)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Deploy", "parent_id": root})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", path, map[string]any{"task_id": root})
	e.mustStatus(resp, 201, out)
	id := out["id"].(string)
	resp, out = e.do("GET", path, nil)
	e.mustStatus(resp, 200, out)
	if len(out["task_templates"].([]any)) != 1 {
		t.Fatal(out)
	}
	resp, out = e.do("POST", path+"/"+id+"/use", nil)
	e.mustStatus(resp, 201, out)
	copyID := out["id"].(string)
	if copyID == root {
		t.Fatal("reused source id")
	}
	resp, out = e.do("GET", "/api/v1/tasks", nil)
	e.mustStatus(resp, 200, out)
	found := false
	for _, item := range out["tasks"].([]any) {
		row := item.(map[string]any)
		if row["parent_id"] == copyID && row["title"] == "Deploy" {
			found = true
		}
	}
	if !found {
		t.Fatal(out)
	}
	resp, out = e.do("DELETE", path+"/"+id, nil)
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", path+"/"+id+"/use", nil)
	e.mustStatus(resp, 404, out)
}
