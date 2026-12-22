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
	kids, err := f.s.ProjectChildren(f.ctx, "alice", "parent")
	if err != nil || len(kids) != 1 || string(kids[0].Entity["deadline"]) != `"2027-05-01"` || !kids[0].Mine {
		t.Fatalf("children = %v (%v)", kids, err)
	}
}

// A parent_id stored escaped ("\u0070arent") names the same project: it is a child.
func TestProjectChildrenDecodesParentIDs(t *testing.T) {
	t.Parallel()
	f := newSharing(t)
	f.apply("alice", "A", f.op("project", "parent", "name", `"Launch"`))
	f.legacyWrite("alice", PersonalScope("alice"), f.op("project", "kid", "parent_id", `"\u0070arent"`), f.op("project", "kid", "deadline", `"2027-05-01"`))
	kids, err := f.s.ProjectChildren(f.ctx, "alice", "parent")
	if err != nil || len(kids) != 1 {
		t.Fatalf("children = %v (%v)", kids, err)
	}
}
