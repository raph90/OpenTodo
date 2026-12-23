package projectdates

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

type fakeStore map[string]opsync.Entity

func (f fakeStore) ProjectDates(_ context.Context, id string) (opsync.Entity, error) {
	return f[id], nil
}

func (f fakeStore) ProjectChildren(_ context.Context, _, parentID string) ([]opsync.ProjectRow, error) {
	var out []opsync.ProjectRow
	for _, e := range f {
		if string(e["parent_id"]) == `"`+parentID+`"` {
			out = append(out, opsync.ProjectRow{Entity: e, Mine: true})
		}
	}
	return out, nil
}

func proj(id, parent, start, deadline string) opsync.Entity {
	e := opsync.Entity{"id": json.RawMessage(`"` + id + `"`), "name": json.RawMessage(`"` + strings.ToUpper(id) + `"`)}
	if parent != "" {
		e["parent_id"] = json.RawMessage(`"` + parent + `"`)
	}
	if start != "" {
		e["start_date"] = json.RawMessage(`"` + start + `"`)
	}
	if deadline != "" {
		e["deadline"] = json.RawMessage(`"` + deadline + `"`)
	}
	return e
}

// A sub-project the caller cannot see (private to someone else, or kept away
// from assistants) still bounds its parent, and the refusal does not name it.
func TestGatherCountsHiddenChildrenUnnamed(t *testing.T) {
	st := fakeStore{
		"p":      proj("p", "", "2027-01-01", "2027-06-30"),
		"mine":   proj("mine", "p", "", "2027-02-01"),
		"secret": proj("secret", "p", "", "2027-05-01"),
	}
	seen := func(id string) (opsync.Entity, bool) {
		if id == "secret" {
			return nil, false
		}
		e, ok := st[id]
		return e, ok
	}
	_, kids, err := Gather(context.Background(), st, "u", seen, "p", "", true, nil)
	if err != nil || len(kids) != 2 {
		t.Fatalf("children: %v %v", kids, err)
	}
	msg := Check(Dates{Start: "2027-01-01", Deadline: "2027-03-31"}, nil, kids)
	if msg == "" || strings.Contains(msg, "SECRET") || strings.Contains(msg, "2027-05-01") {
		t.Fatalf("a hidden sub-project past the new deadline: %q", msg)
	}
	// The caller's planned change to a child it sees wins over the store.
	moved := proj("secret", "p", "", "2027-03-01")
	_, kids, _ = Gather(context.Background(), st, "u", func(id string) (opsync.Entity, bool) {
		if id == "secret" {
			return moved, true
		}
		return st[id], true
	}, "p", "", true, nil)
	if msg := Check(Dates{Start: "2027-01-01", Deadline: "2027-03-31"}, nil, kids); msg != "" {
		t.Fatalf("planned change ignored: %q", msg)
	}
}

// A parent the caller cannot see still bounds the child, unnamed and undated in the refusal.
func TestGatherHiddenParent(t *testing.T) {
	st := fakeStore{"p": proj("p", "", "", "2027-03-31")}
	parent, _, err := Gather(context.Background(), st, "u", func(string) (opsync.Entity, bool) { return nil, false }, "", "p", false, nil)
	if err != nil || parent == nil || !parent.Hidden {
		t.Fatalf("parent: %v %v", parent, err)
	}
	if msg := Check(Dates{Deadline: "2027-04-30"}, parent, nil); msg == "" || strings.Contains(msg, "2027-03-31") {
		t.Fatalf("hidden parent: %q", msg)
	}
}

// extra rows read before this request's planned changes: the caller's view wins,
// so a child planned into the project counts with its planned parent.
func TestGatherExtraUsesPlannedChanges(t *testing.T) {
	stale := proj("kid", "elsewhere", "", "2027-05-01")
	planned := proj("kid", "p", "", "2027-05-01")
	st := fakeStore{"p": proj("p", "", "", "2027-06-30")}
	seen := func(id string) (opsync.Entity, bool) {
		if id == "kid" {
			return planned, true
		}
		e, ok := st[id]
		return e, ok
	}
	_, kids, err := Gather(context.Background(), st, "u", seen, "p", "", true, []opsync.Entity{stale})
	if err != nil || len(kids) != 1 {
		t.Fatalf("children: %v %v", kids, err)
	}
	if msg := Check(Dates{Deadline: "2027-03-31"}, nil, kids); msg == "" {
		t.Fatal("a deadline before a child planned into the project was accepted")
	}
}

// Two live copies of one legacy id in two scopes: the caller's view replaces
// only its own copy, and the other's later deadline still bounds the parent.
type copies []opsync.ProjectRow

func (c copies) ProjectDates(context.Context, string) (opsync.Entity, error) { return nil, nil }
func (c copies) ProjectChildren(context.Context, string, string) ([]opsync.ProjectRow, error) {
	return c, nil
}

func TestGatherKeepsAnotherScopesCopy(t *testing.T) {
	mine := proj("kid", "p", "", "2027-02-01")
	theirs := proj("kid", "p", "", "2027-05-01")
	st := copies{{Entity: mine, Mine: true}, {Entity: theirs}}
	_, kids, err := Gather(context.Background(), st, "u", func(id string) (opsync.Entity, bool) { return mine, id == "kid" }, "p", "", true, nil)
	if err != nil || len(kids) != 2 {
		t.Fatalf("children: %v %v", kids, err)
	}
	if msg := Check(Dates{Deadline: "2027-03-31"}, nil, kids); msg == "" {
		t.Fatal("the other scope's copy, due in May, was dropped")
	}
}
