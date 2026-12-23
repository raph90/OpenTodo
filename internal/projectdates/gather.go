package projectdates

import (
	"context"
	"encoding/json"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Store reads projects whoever can see them: the rule holds across accounts,
// so a private sub-project of a shared parent, or one kept away from
// assistants, still bounds its parent (opsync.Service).
type Store interface {
	ProjectDates(ctx context.Context, id string) (opsync.Entity, error)
	ProjectChildren(ctx context.Context, userID, parentID string) ([]opsync.ProjectRow, error)
}

// Seen is a project as the caller sees it, with any changes planned in the
// same request, or false when the caller cannot see it.
type Seen func(id string) (opsync.Entity, bool)

// Gather finds a project's parent and, with children, its live sub-projects for
// Check. Each comes from the caller's view when it is there (so planned changes
// count), else from the store, unnamed. extra lists sub-projects the caller's
// view holds that the store does not yet (made in the same request).
func Gather(ctx context.Context, st Store, userID string, seen Seen, id, parentID string, children bool, extra []opsync.Entity) (*Child, []Child, error) {
	var parent *Child
	if parentID != "" {
		if p, ok := seen(parentID); ok {
			if !p.Deleted() {
				parent = &Child{Name: nameOf(p), Dates: Of(p)}
			}
		} else if p, err := st.ProjectDates(ctx, parentID); err != nil {
			return nil, nil, err
		} else if p != nil {
			parent = &Child{Hidden: true, Dates: Of(p)}
		}
	}
	if !children || id == "" {
		return parent, nil, nil
	}
	rows, err := st.ProjectChildren(ctx, userID, id)
	if err != nil {
		return nil, nil, err
	}
	var out []Child
	done := map[string]bool{}
	add := func(c opsync.Entity, hidden bool) {
		if hidden {
			// Each scope's copy counts (legacy ids can repeat across accounts).
			out = append(out, Child{Hidden: true, Dates: Of(c)})
			return
		}
		cid := idOf(c)
		if done[cid] {
			return
		}
		done[cid] = true
		if !c.Deleted() && idOf(map[string]json.RawMessage{"id": c["parent_id"]}) == id {
			out = append(out, Child{Name: nameOf(c), Dates: Of(c)})
		}
	}
	for _, r := range rows {
		// Only the caller's own copy takes the caller's view; another scope's copy of the
		// same legacy id keeps its own dates and counts unnamed.
		if c, ok := seen(idOf(r.Entity)); ok && r.Mine {
			add(c, false)
		} else {
			add(r.Entity, true)
		}
	}
	for _, c := range extra {
		// extra may hold a row as it was read; the caller's view has its planned changes.
		if now, ok := seen(idOf(c)); ok {
			c = now
		}
		add(c, false)
	}
	return parent, out, nil
}

func idOf(e map[string]json.RawMessage) string {
	var s string
	_ = json.Unmarshal(e["id"], &s)
	return s
}

func nameOf(e map[string]json.RawMessage) string {
	var s string
	_ = json.Unmarshal(e["name"], &s)
	return s
}
