package mcp

import (
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
)

func TestRollingNutritionSetup(t *testing.T) {
	f := newFixture(t)
	f.now = time.Now()
	f.srv = New(f.sync, Options{Tools: agenttools.New(f.sync, agenttools.Options{Now: func() time.Time { return f.now }})})
	c := agenttools.Caller{UserID: "u1", TokenID: "tk", TokenName: "Desk", Scope: "agent", OwnerAllowsWrites: true, UserAllowsWrites: true}
	type obj = map[string]any
	call := func(name string, a obj) obj {
		t.Helper()
		r := f.as(c, "tools/call", obj{"name": name, "arguments": a})
		res, _ := r["result"].(obj)
		if res == nil || res["isError"] == true {
			t.Fatalf("%s: %v", name, r)
		}
		return res["structuredContent"].(obj)
	}
	create := func(name string, a obj) string {
		t.Helper()
		return call(name, a)["results"].([]any)[0].(obj)["id"].(string)
	}
	habit := create("create_tasks", obj{"items": []obj{{"title": "Confirm", "habit": true, "recurrence": "every day"}}})
	f.put("u1", "tracker_section", "food", obj{"name": "Nutrition", "tab": "activities"})
	var members []obj
	for _, title := range []string{"Vegetables", "Protein", "Sugar", "Carbs", "Meat"} {
		id := create("create_activity", obj{"title": title, "section_id": "food"})
		call("log_activity", obj{"id": id, "amount": 1})
		stat := create("create_stat", obj{"title": title, "kind": "measured", "activity_id": id, "zero": 0, "hundred": 2, "confirmation_habit_id": habit})
		members = append(members, obj{"id": stat, "weight": 1})
	}
	score := create("create_stat", obj{"title": "Nutrition", "kind": "composite", "members": members})
	read := func(id string) obj { return call("stat_summary", obj{"id": id}) }
	if got := read(score); got["level"] != nil {
		t.Fatal(got)
	}
	call("log_habit", obj{"id": habit, "state": "done"})
	for range 2 {
		call("update_stat", obj{"id": score, "members": members})
		if got := read(score); got["level"] != 50.0 || len(got["members"].([]any)) != 5 {
			t.Fatal(got)
		}
	}
	f.put("u1", "stat", "old", obj{"title": "Old", "kind": "effort", "baseline": 20})
	f.put("u1", "stat", "other", obj{"title": "Other", "kind": "effort", "baseline": 80})
	links := func(id string) []obj { return []obj{{"id": id, "weight": 2}, {"id": "other", "weight": 1}} }
	health := create("create_stat", obj{"title": "Health", "kind": "composite", "members": links("old")})
	swap := call("update_stat", obj{"id": health, "members": links(score)})
	if got := read(health); got["level"] != 60.0 {
		t.Fatal(got)
	}
	call("undo_write", obj{"write_id": swap["write_id"], "confirm": true})
	if got := read(health); got["level"] != 40.0 {
		t.Fatal(got)
	}
}
