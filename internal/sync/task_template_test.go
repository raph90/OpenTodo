package sync

import "testing"

func TestTaskTemplateScopeReplayAndExport(t *testing.T) {
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	name := f.op("task_template", "release", "name", `"Release"`)
	f.apply("alice", "A", name)
	f.apply("alice", "A", name)
	for _, user := range []string{"alice", "bob"} {
		count := 0
		ops, _ := f.pullAll(user, "Other", 0)
		for _, op := range ops {
			if op.Entity == "task_template" {
				count++
			}
		}
		want := 0
		if user == "alice" {
			want = 1
		}
		if count != want {
			t.Fatalf("%s pulled %d template ops", user, count)
		}
		exported := 0
		if err := f.s.EachExportPage(f.ctx, user, "task_template", func(page []Entity) error { exported += len(page); return nil }); err != nil {
			t.Fatal(err)
		}
		if exported != want {
			t.Fatalf("%s exported %d templates", user, exported)
		}
	}
	f.apply("alice", "B", f.op("task_template", "release", "deleted_at", `1000`))
	f.apply("alice", "A", name)
	if got := f.field("alice", "task_template", "release", "deleted_at"); got != "1000" {
		t.Fatalf("deleted_at = %s", got)
	}
}
