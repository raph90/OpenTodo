package agenttools

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// update_labels (OpenSpec change agent-tools-complete, design D5): rename,
// recolour, reorder and nest (nested-labels D6) the caller's labels. Labels are
// personal; a rename is one op on the label and none on tasks, which hold label
// ids. No tool deletes or merges labels.

func init() {
	register(tool{def: func(Caller) Definition {
		return writeDef("update_labels", "Update labels",
			fmt.Sprintf("Rename, recolour, give an icon to, move or nest up to %d of the user's labels. A rename changes the label everywhere it is used; a name already taken by another label of the same workspace is refused. parent makes a label a sublabel of another label of its workspace (null: top level); a label never goes under itself or one of its sublabels.", PerCall),
			object([]string{"updates"}, map[string]any{
				"updates": map[string]any{"type": "array", "minItems": 1, "maxItems": PerCall, "items": object([]string{"id"}, map[string]any{
					"id":       map[string]any{"type": "string", "description": "Label id (see list_projects or a task's labels)."},
					"name":     map[string]any{"type": "string", "minLength": 1, "maxLength": 100, "description": "New name."},
					"color":    colorProp,
					"icon":     iconProp,
					"position": positionProp,
					"parent":   labelParentProp,
				})},
			}), false, true, []string{"name"}, false)
	}, plan: (*Registry).planUpdateLabels})
}

func (r *Registry) planUpdateLabels(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "updates"); err != nil {
		return Plan{}, err
	}
	list, err := a.items("updates")
	if err != nil {
		return Plan{}, err
	}
	snap, err := r.loadFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	byID := map[string]opsync.Entity{}
	for _, l := range snap.labelList {
		if !deleted(l) {
			byID[l.String("id")] = l
		}
	}
	// Names after this call, so two renames in one call are checked together.
	names := map[string]string{}
	for id, l := range byID {
		names[id] = plainOrEmpty(l, "name")
	}
	var cs ChangeSet
	var out []map[string]any
	var missing []string
	seen := map[string]bool{}
	for i, it := range list {
		p := fmt.Sprintf("updates[%d].", i)
		if err := it.only(p, "id", "name", "color", "icon", "position", "parent"); err != nil {
			return Plan{}, err
		}
		id, err := it.str("id")
		if err != nil || id == "" {
			return Plan{}, argErr(p + "id: the label id is required")
		}
		if seen[id] {
			return Plan{}, argErr(p + "id: each label may appear only once per call")
		}
		seen[id] = true
		cur, ok := byID[id]
		if !ok {
			missing = append(missing, id)
			continue
		}
		patch := map[string]json.RawMessage{}
		if v, has, err := it.contentText(c, "name", false, 100); err != nil {
			return Plan{}, argErr(p + err.Error())
		} else if has {
			v = strings.TrimSpace(v)
			if v == "" {
				return Plan{}, argErr(p + "name: must not be empty")
			}
			patch["name"] = raw(v)
			names[id] = plainOrEmpty(opsync.Entity{"name": raw(v)}, "name")
		}
		if it.present("color") {
			col, err := it.color("")
			if err != nil {
				return Plan{}, argErr(p + err.Error())
			}
			patch["color"] = col
		}
		if v, has, err := it.icon(p); err != nil {
			return Plan{}, err
		} else if has {
			patch["icon"] = v
		}
		if v, has, err := it.position(p); err != nil {
			return Plan{}, err
		} else if has {
			patch["position"] = v
		}
		if v, has, err := snap.labelParentArg(it, p, snap.labelWorkspace(cur), id); err != nil {
			return Plan{}, err
		} else if has {
			patch["parent_id"] = v
		}
		if len(patch) == 0 {
			return Plan{}, argErr(p + "nothing to change: give name, color, icon, position or parent")
		}
		if err := checkPatch(p, "label", id, patch); err != nil {
			return Plan{}, err
		}
		for f, v := range patch {
			if opsync.SameJSON(cur[f], v) {
				delete(patch, f)
			}
		}
		if len(patch) == 0 {
			out = append(out, map[string]any{"id": id, "status": "unchanged"})
			continue
		}
		cs = append(cs, Change{Entity: "label", EntityID: id, Patch: patch, Base: base(cur, patch)})
		out = append(out, map[string]any{"id": id, "status": "updated"})
	}
	if len(missing) > 0 {
		return Plan{}, notFound("label", missing)
	}
	if err := labelParentsAcyclic(byID, cs); err != nil {
		return Plan{}, err
	}
	// The creating-device rule of labels "Label entity": one live label per name
	// (ignoring case) in a workspace. Ciphertext names are never compared.
	for _, ch := range cs {
		if _, renamed := ch.Patch["name"]; !renamed || names[ch.EntityID] == "" {
			continue
		}
		ws := byID[ch.EntityID].String("workspace_id")
		for other, name := range names {
			if other != ch.EntityID && strings.EqualFold(name, names[ch.EntityID]) && byID[other].String("workspace_id") == ws {
				return Plan{}, &ToolError{Code: "invalid", Message: "another label of this workspace (existing_id) already has that name; nothing was changed",
					Data: map[string]any{"id": ch.EntityID, "existing_id": other}}
			}
		}
	}
	return Plan{Result: result("update_labels", out, len(cs)), Changes: cs, Count: len(cs)}, nil
}

// labelParentProp is the parent argument of create_label and update_labels.
var labelParentProp = map[string]any{"type": []string{"string", "null"}, "description": "Parent label id or name, of the same workspace, to make this a sublabel; null for the top level."}

// labelParentArg reads a parent argument (nested-labels D6): a live label of
// workspace ws by id, else by name ignoring case, or null for the top level.
// self is the label being moved ("" when creating): it may not go under itself
// or one of its sublabels. has is false when the argument is absent.
func (snap *snapshot) labelParentArg(a args, prefix, ws, self string) (json.RawMessage, bool, error) {
	v, ok := a["parent"]
	if !ok {
		return nil, false, nil
	}
	if string(v) == "null" {
		return nullRaw, true, nil
	}
	var ref string
	if json.Unmarshal(v, &ref) != nil || strings.TrimSpace(ref) == "" {
		return nil, false, argErr(prefix + "parent: a label id or name, or null for the top level")
	}
	ref = strings.TrimSpace(ref)
	found := ""
	for _, byName := range []bool{false, true} {
		for _, l := range snap.labelList {
			if deleted(l) || snap.labelWorkspace(l) != ws {
				continue
			}
			if (!byName && str(l, "id") == ref) || (byName && strings.EqualFold(plainOrEmpty(l, "name"), ref)) {
				found = str(l, "id")
				break
			}
		}
		if found != "" {
			break
		}
	}
	if found == "" {
		return nil, false, argErr(prefix + "parent: no label of this workspace has that id or name")
	}
	if self != "" && snap.labelUnder(found, self) {
		return nil, false, argErr(prefix + "parent: a label cannot go under itself or one of its sublabels")
	}
	return raw(found), true, nil
}

// labelUnder reports whether id is ancestor or sits below it, following the
// parent pointers of live labels; the visited set bounds a synced cycle.
func (snap *snapshot) labelUnder(id, ancestor string) bool {
	parent := map[string]string{}
	for _, l := range snap.labelList {
		if !deleted(l) {
			parent[str(l, "id")] = str(l, "parent_id")
		}
	}
	seen := map[string]bool{}
	for cur := id; cur != "" && !seen[cur]; cur = parent[cur] {
		if cur == ancestor {
			return true
		}
		seen[cur] = true
	}
	return false
}

// labelParentsAcyclic checks the parents a call proposes together: each update may be
// fine alone while two of them (A under B, B under A) close a cycle.
func labelParentsAcyclic(byID map[string]opsync.Entity, cs ChangeSet) error {
	parent := map[string]string{}
	for id, l := range byID {
		parent[id] = str(l, "parent_id")
	}
	for _, ch := range cs {
		if v, ok := ch.Patch["parent_id"]; ok {
			var p *string
			_ = json.Unmarshal(v, &p)
			parent[ch.EntityID] = ""
			if p != nil {
				parent[ch.EntityID] = *p
			}
		}
	}
	for _, ch := range cs {
		if _, ok := ch.Patch["parent_id"]; !ok {
			continue
		}
		seen := map[string]bool{}
		for cur := parent[ch.EntityID]; cur != "" && !seen[cur]; cur = parent[cur] {
			if cur == ch.EntityID {
				return argErr("updates: these parents would put " + ch.EntityID + " under one of its own sublabels")
			}
			seen[cur] = true
		}
	}
	return nil
}
