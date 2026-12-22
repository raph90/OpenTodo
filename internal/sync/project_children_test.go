package sync

import "testing"

// A deleted legacy copy of a sub-project in another account (the same id in two
// scopes, written before entity-id-ownership) never hides a live copy: each
// scope's record stands alone (OpenSpec change project-dates).
func TestProjectChildrenKeepsScopesApart(t *testing.T) {
	t.Parallel()
	f := newSharing(t)
	f.apply("alice", "A", f.op("project", "parent", "name", `"Launch"`))
	f.legacyWrite("alice", PersonalScope("alice"), f.op("project", "kid", "parent_id", `"parent"`), f.op("project", "kid", "deadline", `"2027-05-01"`))
	f.legacyWrite("bob", PersonalScope("bob"), f.op("project", "kid", "parent_id", `"parent"`), f.op("project", "kid", "deleted_at", `1`))
	kids, err := f.s.ProjectChildren(f.ctx, "parent")
	if err != nil || len(kids) != 1 || string(kids[0]["deadline"]) != `"2027-05-01"` {
		t.Fatalf("children = %v (%v)", kids, err)
	}
}
