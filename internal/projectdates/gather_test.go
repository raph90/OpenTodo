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

func (f fakeStore) ProjectChildren(_ context.Context, parentID string) ([]opsync.Entity, error) {
	var out []opsync.Entity
	for _, e := range f {
		if string(e["parent_id"]) == `"`+parentID+`"` {
			out = append(out, e)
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
	_, kids, err := Gather(context.Background(), st, seen, "p", "", true, nil)
	if err != nil || len(kids) != 2 {
		t.Fatalf("children: %v %v", kids, err)
	}
	msg := Check(Dates{Start: "2027-01-01", Deadline: "2027-03-31"}, nil, kids)
	if msg == "" || strings.Contains(msg, "SECRET") || strings.Contains(msg, "2027-05-01") {
		t.Fatalf("a hidden sub-project past the new deadline: %q", msg)
	}
	// The caller's planned change to a child it sees wins over the store.
	moved := proj("secret", "p", "", "2027-03-01")
	_, kids, _ = Gather(context.Background(), st, func(id string) (opsync.Entity, bool) {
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
	parent, _, err := Gather(context.Background(), st, func(string) (opsync.Entity, bool) { return nil, false }, "", "p", false, nil)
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
	_, kids, err := Gather(context.Background(), st, seen, "p", "", true, []opsync.Entity{stale})
	if err != nil || len(kids) != 1 {
		t.Fatalf("children: %v %v", kids, err)
	}
	if msg := Check(Dates{Deadline: "2027-03-31"}, nil, kids); msg == "" {
		t.Fatal("a deadline before a child planned into the project was accepted")
	}
}
