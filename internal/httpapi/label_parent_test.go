package httpapi

import (
	"net/http"
	"testing"
)

// Sublabels through REST (OpenSpec change nested-labels, D4 and D6): parent_id
// on create and patch, the refusals, and a deletion that moves the sublabels up
// one level in the same write.
func TestLabelParent(t *testing.T) {
	e := ownerEnv(t)
	label := func(body map[string]any) string {
		t.Helper()
		resp, out := e.do("POST", "/api/v1/labels", body)
		e.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	work := label(map[string]any{"name": "Work"})
	meet := label(map[string]any{"name": "Meetings", "parent_id": work})
	one := label(map[string]any{"name": "1on1"})

	resp, out := e.do("PATCH", "/api/v1/labels/"+one, map[string]any{"parent_id": meet})
	e.mustStatus(resp, 200, out)
	if out["parent_id"] != meet {
		t.Fatalf("patch parent_id = %v", out)
	}

	for name, body := range map[string]map[string]any{
		"itself":     {"parent_id": work},
		"a sublabel": {"parent_id": one},
		"unknown":    {"parent_id": "no-such-label"},
		"not an id":  {"parent_id": 7},
	} {
		resp, out := e.do("PATCH", "/api/v1/labels/"+work, body)
		if resp.StatusCode != http.StatusBadRequest || errCode(out) != "invalid_input" {
			t.Fatalf("%s: %d %v", name, resp.StatusCode, out)
		}
	}
	resp, out = e.do("GET", "/api/v1/labels/"+work, nil)
	e.mustStatus(resp, 200, out)
	if out["parent_id"] != nil {
		t.Fatalf("a refused patch changed the label: %v", out)
	}

	// Another workspace's label is no parent.
	resp, out = e.do("POST", "/api/v1/workspaces", map[string]any{"name": "Side"})
	e.mustStatus(resp, 201, out)
	sideWS := out["id"]
	side := label(map[string]any{"name": "Side label", "workspace_id": sideWS})
	resp, out = e.do("PATCH", "/api/v1/labels/"+one, map[string]any{"parent_id": side})
	if resp.StatusCode != http.StatusBadRequest || errCode(out) != "invalid_input" {
		t.Fatalf("other workspace: %d %v", resp.StatusCode, out)
	}
	// A workspace_id alone may not split the tree: not a sublabel away from its parent,
	// nor a parent away from its sublabels. Taking the parent off in the same write is fine.
	for name, id := range map[string]string{"a sublabel": one, "a parent": work} {
		resp, out := e.do("PATCH", "/api/v1/labels/"+id, map[string]any{"workspace_id": sideWS})
		if resp.StatusCode != http.StatusBadRequest || errCode(out) != "invalid_input" {
			t.Fatalf("workspace move of %s: %d %v", name, resp.StatusCode, out)
		}
	}
	// null and the default workspace's own id are one workspace: nesting across them, or a
	// workspace_id PATCH between them, is no move (review of #230).
	def := defaultWorkspaceID(t, e)
	explicit := label(map[string]any{"name": "Explicit default", "workspace_id": def})
	resp, out = e.do("PATCH", "/api/v1/labels/"+explicit, map[string]any{"parent_id": work})
	e.mustStatus(resp, 200, out)
	for name, id := range map[string]string{"a sublabel": explicit, "a parent": work} {
		resp, out := e.do("PATCH", "/api/v1/labels/"+id, map[string]any{"workspace_id": def})
		e.mustStatus(resp, 200, out)
		_ = name
	}
	resp, out = e.do("PATCH", "/api/v1/labels/"+work, map[string]any{"workspace_id": nil})
	e.mustStatus(resp, 200, out)
	loose := label(map[string]any{"name": "Loose", "parent_id": work})
	resp, out = e.do("PATCH", "/api/v1/labels/"+loose, map[string]any{"workspace_id": sideWS, "parent_id": nil})
	e.mustStatus(resp, 200, out)

	// Deleting Meetings moves 1on1 up to Work; deleting Work makes it top level.
	resp, out = e.do("DELETE", "/api/v1/labels/"+meet, nil)
	e.mustStatus(resp, 204, out)
	resp, out = e.do("GET", "/api/v1/labels/"+one, nil)
	e.mustStatus(resp, 200, out)
	if out["parent_id"] != work {
		t.Fatalf("after deleting its parent: %v", out)
	}
	resp, out = e.do("PATCH", "/api/v1/labels/"+work, map[string]any{"deleted_at": 1})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("GET", "/api/v1/labels/"+one, nil)
	e.mustStatus(resp, 200, out)
	if out["parent_id"] != nil || out["deleted_at"] != nil {
		t.Fatalf("after deleting the top label: %v", out)
	}

	anon := newClientAt(e, "10.9.9.8")
	anon.expect("PATCH", "/api/v1/labels/"+one, map[string]any{"parent_id": nil}, http.StatusUnauthorized, "unauthorized")
}

// An agent token nests through the REST routes and the MCP tools, by id or
// name, with the same refusals.
func TestLabelParentAgent(t *testing.T) {
	e, _, secret, c := agentReady(t)
	resp, out := e.do("POST", "/api/v1/labels", map[string]any{"name": "Work"})
	e.mustStatus(resp, 201, out)
	work := out["id"].(string)

	created := e.mustTool(secret, "create_label", map[string]any{"name": "Hiring", "parent": "work"})
	hiring := created["results"].([]any)[0].(map[string]any)["id"].(string)
	resp, out = e.do("GET", "/api/v1/labels/"+hiring, nil)
	e.mustStatus(resp, 200, out)
	if out["parent_id"] != work {
		t.Fatalf("create_label parent: %v", out)
	}

	refused := func(name string, args map[string]any) {
		t.Helper()
		out := e.rpc(secret, "tools/call", map[string]any{"name": name, "arguments": args})
		if out["error"] == nil {
			t.Fatalf("%s accepted %v: %v", name, args, out)
		}
	}
	refused("update_labels", map[string]any{"updates": []any{map[string]any{"id": work, "parent": hiring}}})
	// Reverse the edge in both update orders. Only the final graph must be acyclic.
	for _, parents := range [][2]any{{hiring, nil}, {nil, work}} {
		e.mustTool(secret, "update_labels", map[string]any{"updates": []any{
			map[string]any{"id": work, "parent": parents[0]},
			map[string]any{"id": hiring, "parent": parents[1]},
		}})
		for i, id := range []string{work, hiring} {
			resp, out = e.do("GET", "/api/v1/labels/"+id, nil)
			e.mustStatus(resp, 200, out)
			if out["parent_id"] != parents[i] {
				t.Fatalf("reversed parent for %s: %v", id, out)
			}
		}
	}
	refused("create_label", map[string]any{"name": "Lost", "parent": "nowhere"})
	e.mustTool(secret, "update_labels", map[string]any{"updates": []any{map[string]any{"id": hiring, "parent": nil}}})
	// Two updates fine alone close a cycle together (Work under Hiring, Hiring under Work): refused as a whole.
	refused("update_labels", map[string]any{"updates": []any{map[string]any{"id": work, "parent": hiring}, map[string]any{"id": hiring, "parent": work}}})
	resp, out = e.do("GET", "/api/v1/labels/"+work, nil)
	e.mustStatus(resp, 200, out)
	if out["parent_id"] != nil {
		t.Fatalf("a refused cycle wrote a parent: %v", out)
	}
	resp, out = e.do("GET", "/api/v1/labels/"+hiring, nil)
	e.mustStatus(resp, 200, out)
	if out["parent_id"] != nil {
		t.Fatalf("update_labels parent null: %v", out)
	}

	st, out := agentDo(t, c, secret, "PATCH", "/api/v1/labels/"+hiring, map[string]any{"parent_id": work})
	if st != 200 || out["parent_id"] != work {
		t.Fatalf("agent PATCH parent_id: %d %v", st, out)
	}
	st, out = agentDo(t, c, secret, "POST", "/api/v1/labels", map[string]any{"name": "Reviews", "parent_id": work})
	if st != 201 || out["parent_id"] != work {
		t.Fatalf("agent POST parent_id: %d %v", st, out)
	}
}
