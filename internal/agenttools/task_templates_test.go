package agenttools

import (
	"os"
	"testing"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func TestTaskTemplateTools(t *testing.T) {
	f := newFixture(t)
	owner, other := agent("u1"), agent("u2")
	f.task("u1", "source", "PBI", map[string]any{"deadline": "2026-10-14", "due": map[string]string{"date": "2026-10-13", "time": "09:00"}, "energy": "deep"})

	f.task("u1", "child", "Deploy", map[string]any{"parent_id": "source"})
	f.task("u1", "activity", "Ship", map[string]any{"habit": true, "habit_activity": true})
	f.put("u1", "effect", "link", map[string]any{"source_kind": "task", "source_id": "source", "target_kind": "activity", "target_id": "activity"})
	f.put("u1", "effect", "points", map[string]any{"source_kind": "task", "source_id": "child", "target_kind": "stat", "target_id": "skill", "amount": 2})
	saved := f.mustCall(owner, "save_task_template", map[string]any{"task_id": "source"})
	id := saved["id"].(string)
	a := map[string]any{"id": id}
	for _, name := range []string{"use_task_template", "remove_task_template"} {
		if _, err := f.call(other, name, a); toolCode(err) != "not_found" {
			t.Fatalf("foreign %s: %v", name, err)
		}
	}
	if got := f.mustCall(other, "list_task_templates", map[string]any{}); len(got["task_templates"].([]map[string]any)) != 0 {
		t.Fatal(got)
	}
	f.clock = f.clock.AddDate(0, 0, 4)
	made := f.mustCall(owner, "use_task_template", a)
	copyID := made["id"].(string)
	copy := f.get("u1", copyID)
	if copyID == "source" || copy.String("deadline") != "2026-10-18" || copy.String("energy") != "deep" || made["changed"] != 4 {
		t.Fatal(copy, made)
	}
	f.clock = f.clock.Add(time.Second)
	f.mustCall(owner, "remove_task_template", a)
	if _, err := f.call(owner, "use_task_template", a); toolCode(err) != "not_found" {
		t.Fatal(err)
	}
}

func TestTemplateSharedTree(t *testing.T) {
	data, err := os.ReadFile("testdata/task_template.json")
	if err != nil {
		t.Fatal(err)
	}
	tree, err := readTemplate(opsync.Entity{"tree": raw(string(data))})
	if err != nil {
		t.Fatal(err)
	}
	zone, err := time.LoadLocation("Europe/London")
	if err != nil {
		t.Fatal(err)
	}
	use := func(s *snapshot) (ChangeSet, error) { return tree.instantiate(s, "ada", "2026-03-30", zone, 1) }
	if changes, err := use(&snapshot{}); err == nil || len(changes) != 0 {
		t.Fatal("missing activity should reject the entire tree")
	}
	changes, err := use(&snapshot{tasks: []opsync.Entity{{"id": raw("monitor"), "habit_activity": raw(true)}}})
	if err != nil {
		t.Fatal(err)
	}
	if len(changes) != 6 || opsync.Entity(changes[5].Patch).String("source_id") != changes[3].EntityID || opsync.Entity(changes[5].Patch).Number("amount") != -3 || opsync.Entity(changes[5].Patch).Number("cap") != 8 || opsync.Entity(changes[0].Patch).String("deadline") != "2026-03-31" ||
		opsync.Entity(changes[1].Patch).Number("fire_at") != 1774857600000 ||
		opsync.Entity(changes[2].Patch).String("parent_id") != changes[0].EntityID ||
		opsync.Entity(changes[3].Patch).String("parent_id") != changes[2].EntityID ||
		opsync.Entity(changes[4].Patch).String("source_id") != changes[3].EntityID {
		t.Fatal(changes)
	}
}
