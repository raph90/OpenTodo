package sync

import (
	"strings"
	"testing"
)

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

// The sub-project lookup seeks the decoded-parent index (#159 review): it never
// parses every project's parent_id in the instance.
func TestProjectChildrenUsesDecodedParentIndex(t *testing.T) {
	t.Parallel()
	f := newSharing(t)
	rows, err := f.s.DB().QueryContext(f.ctx, `EXPLAIN QUERY PLAN SELECT entity_id FROM scope_fields WHERE entity = 'project' AND field = 'parent_id' AND json_valid(value) AND json_extract(value, '$') = ?`, "parent")
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var plan string
	for rows.Next() {
		var id, parent, unused int
		var detail string
		if err := rows.Scan(&id, &parent, &unused, &detail); err != nil {
			t.Fatal(err)
		}
		plan += detail + "\n"
	}
	if !strings.Contains(plan, "scope_fields_project_parent_decoded") {
		t.Fatalf("plan:\n%s", plan)
	}
}

// A removed member's private sub-project no longer bounds the project they left
// (PR #159 review): its stale parent_id is not followed, as the hierarchy walk
// does not (ownerSeesParent).
func TestProjectChildrenDropsARemovedMembersChild(t *testing.T) {
	t.Parallel()
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	f.apply("bob", "B", f.op("project", "kid", "name", `"Bob's part"`), f.op("project", "kid", "parent_id", `"p"`), f.op("project", "kid", "deadline", `"2027-05-01"`))
	kids, err := f.s.ProjectChildren(f.ctx, "alice", "p")
	if err != nil || len(kids) != 1 {
		t.Fatalf("while bob is a member: %v (%v)", kids, err)
	}
	if _, err := f.s.RemoveMember(f.ctx, "alice", "p", "bob"); err != nil {
		t.Fatal(err)
	}
	if kids, err = f.s.ProjectChildren(f.ctx, "alice", "p"); err != nil || len(kids) != 0 {
		t.Fatalf("after bob left: %v (%v)", kids, err)
	}
}
