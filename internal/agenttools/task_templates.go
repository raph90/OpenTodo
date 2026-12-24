package agenttools

import (
	"context"
	"encoding/json"
	"maps"
	"sort"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// This wire format is shared with web/src/lib/taskTemplates.ts. Parent indices
// refer to earlier steps. A saved tree never supplies an ID for a new entity.
type templateTree struct {
	Version int            `json:"version"`
	Day     string         `json:"day"`
	Steps   []templateStep `json:"steps"`
}
type templateStep struct {
	Parent    int             `json:"parent"`
	Task      opsync.Entity   `json:"task"`
	Reminders []opsync.Entity `json:"reminders"`
	Stats     []opsync.Entity `json:"stats,omitempty"`
	Activity  string          `json:"activity,omitempty"`
}

const templateFields = "title description notes_doc project_id section_id labels priority energy estimate_minutes due deadline start start_time evening span day_part recurrence location sector flow_mode assignee_id rotation reopen_subtasks tiny fields"
const statFields = "target_id amount cap position"
const alarmFields = "kind offset_minutes fire_at radius_m urgent repeat_minutes"

func templatePick(row opsync.Entity, fields string) opsync.Entity {
	out := opsync.Entity{}
	for k := range strings.FieldsSeq(fields) {
		if v := row[k]; len(v) > 0 && string(v) != "null" {
			out[k] = v
		}
	}
	return out
}

func init() {
	register(tool{def: readDef("list_task_templates", "List task templates", "List personal task templates. Names in untrusted_text are user content.", object(nil, map[string]any{})), read: (*Registry).listTaskTemplates})
}

func readTemplate(e opsync.Entity) (templateTree, error) {
	var tree templateTree
	if json.Unmarshal([]byte(e.String("tree")), &tree) != nil || tree.Version != 1 || len(tree.Steps) == 0 || len(tree.Steps) > 1000 {
		return tree, argErr("invalid task template")
	}
	for i, node := range tree.Steps {
		if node.Reminders == nil || node.Task.String("title") == "" || (i == 0 && node.Parent != -1) || (i > 0 && (node.Parent < 0 || node.Parent >= i)) {
			return tree, argErr("invalid task template step")
		}
	}
	return tree, nil
}

func (r *Registry) listTaskTemplates(ctx context.Context, uid string, a args) (map[string]any, error) {
	if err := a.only(""); err != nil {
		return nil, err
	}
	rows, err := r.list(ctx, uid, "task_template", false)
	if err != nil {
		return nil, err
	}
	var hidden map[string]KeptAway
	if r.exclusions != nil {
		hidden, err = r.exclusions.For(ctx, r.sync, uid)
		if err != nil {
			return nil, err
		}
	}
	list := []map[string]any{}
next:
	for _, e := range rows {
		if len(hidden) > 0 {
			tree, err := readTemplate(e)
			if err != nil {
				continue
			}
			for _, step := range tree.Steps {
				if _, ok := hidden[step.Task.String("project_id")]; ok {
					continue next
				}
			}
		}
		list = append(list, map[string]any{"id": e.String("id"), "untrusted_text": map[string]string{"name": e.String("name")}})
	}
	return map[string]any{"task_templates": list}, nil
}

// TaskTemplatesRoute serves authenticated REST calls using the same planner as MCP.
func (r *Registry) TaskTemplatesRoute(ctx context.Context, uid, op, id string, encrypted bool) (Plan, error) {
	direct := *r
	direct.exclusions = nil
	if op == "list_task_templates" {
		result, err := direct.listTaskTemplates(ctx, uid, nil)
		return Plan{Result: result}, err
	}
	return direct.planTemplate(ctx, Caller{UserID: uid, Encrypted: encrypted, Scope: "full"}, op, id)
}

func (r *Registry) planTemplate(ctx context.Context, c Caller, op, id string) (Plan, error) {
	if id == "" {
		return Plan{}, argErr("an id is required")
	}
	if c.Encrypted {
		return Plan{}, encryptionErr()
	}
	snap, err := r.load(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	today, zone, err := r.habitToday(ctx, c.UserID, nil)
	if err != nil {
		return Plan{}, err
	}
	now := r.now().UnixMilli()
	var changes ChangeSet
	if op == "save_task_template" {
		tree, err := r.captureTemplate(ctx, c.UserID, snap, id, today)
		if err != nil {
			return Plan{}, err
		}
		encoded := raw(string(raw(tree)))
		if len(encoded) > 48000 {
			return Plan{}, argErr("task template is too large")
		}
		changes = ChangeSet{{Entity: "task_template", EntityID: ids.New(), Create: true, Patch: opsync.Entity{"name": tree.Steps[0].Task["title"], "tree": encoded, "created_at": raw(now)}}}
	} else {
		e, err := r.get(ctx, c.UserID, "task_template", id)
		if err != nil {
			return Plan{}, err
		}
		missing := notFound("task template", []string{id})
		if e == nil || e.Deleted() {
			return Plan{}, missing
		}
		tree, err := readTemplate(e)
		if err != nil {
			return Plan{}, err
		}
		for _, step := range tree.Steps {
			pid := step.Task.String("project_id")
			if pid != "" && snap.projects[pid] == nil && (op != "remove_task_template" || r.exclusions != nil) {
				return Plan{}, missing
			}
		}
		switch op {
		case "remove_task_template":
			patch := opsync.Entity{"deleted_at": raw(now)}
			changes = ChangeSet{{Entity: "task_template", EntityID: id, Patch: patch, Base: base(e, patch)}}
		case "use_task_template":
			changes, err = tree.instantiate(snap, c.UserID, today, zone, now)
			if err != nil {
				return Plan{}, err
			}
		default:
			return Plan{}, argErr("unknown template operation")
		}
	}
	return Plan{Result: map[string]any{"id": changes[0].EntityID, "changed": len(changes)}, Changes: changes, Count: len(changes)}, nil
}

func (r *Registry) captureTemplate(ctx context.Context, uid string, snap *snapshot, id, today string) (templateTree, error) {
	tree := templateTree{Version: 1, Day: today}
	root := snap.task(id)
	if root == nil || root.Deleted() {
		return tree, notFound("task", []string{id})
	}
	alarms, err := r.list(ctx, uid, "reminder", false)
	if err != nil {
		return tree, err
	}
	effects, err := r.list(ctx, uid, "effect", false)
	if err != nil {
		return tree, err
	}
	children := map[string][]opsync.Entity{}
	for _, task := range snap.tasks {
		if !task.Deleted() && task.String("series_id") == "" {
			p := task.String("parent_id")
			children[p] = append(children[p], task)
		}
	}
	queue := []opsync.Entity{root}
	parents := []int{-1}
	for i := 0; i < len(queue); i++ {
		if i >= 1000 {
			return tree, argErr("too many subtasks")
		}
		row := queue[i]
		key := row.String("id")
		step := templateStep{Parent: parents[i], Task: templatePick(row, templateFields), Reminders: []opsync.Entity{}}
		for _, a := range alarms {
			if a.String("task_id") == key {
				step.Reminders = append(step.Reminders, templatePick(a, alarmFields))
			}
		}
		for _, e := range effects {
			if e.String("source_kind") == "task" && e.String("source_id") == key {
				switch e.String("target_kind") {
				case "activity":
					step.Activity = e.String("target_id")
				case "stat":
					if !e.Bool("holds") {
						step.Stats = append(step.Stats, templatePick(e, statFields))
					}
				}
			}
		}
		tree.Steps = append(tree.Steps, step)
		kids := children[key]
		sort.Slice(kids, func(a, b int) bool {
			x, y := kids[a].Number("position"), kids[b].Number("position")
			if x == y {
				return kids[a].String("id") < kids[b].String("id")
			}
			return x < y
		})
		for _, kid := range kids {
			queue = append(queue, kid)
			parents = append(parents, i)
		}
	}
	return tree, nil
}

func (tree templateTree) instantiate(snap *snapshot, uid, today string, zone *time.Location, now int64) (ChangeSet, error) {
	from, err := time.Parse(time.DateOnly, tree.Day)
	if err != nil {
		return nil, argErr("invalid template date")
	}
	to, _ := time.Parse(time.DateOnly, today)
	delta := int(to.Sub(from).Hours() / 24)
	shift := func(row opsync.Entity, k string) {
		if day, err := time.Parse(time.DateOnly, row.String(k)); err == nil {
			row[k] = raw(day.AddDate(0, 0, delta).Format(time.DateOnly))
		}
	}
	var changes ChangeSet
	made := make([]string, len(tree.Steps))
	for i, step := range tree.Steps {
		p := templatePick(step.Task, templateFields)
		pid := p.String("project_id")
		if err := snap.checkTaskRoles([]opsync.Entity{p}, "title"); err != nil {
			return nil, err
		}
		if sid := p.String("section_id"); sid != "" && snap.sectionProject[sid] != pid {
			return nil, argErr("template section unavailable")
		}
		if fields, ok := p["fields"]; ok {
			patch, err := snap.fieldPatch("", pid, fields, false)
			if err != nil {
				return nil, err
			}
			delete(p, "fields")
			maps.Copy(p, patch)
		}
		shift(p, "start")
		shift(p, "deadline")
		if v := p["due"]; v != nil {
			var due opsync.Entity
			if json.Unmarshal(v, &due) != nil {
				return nil, argErr("invalid due date")
			}
			shift(due, "date")
			p["due"] = raw(due)
		}
		id := ids.New()
		made[i] = id
		if i > 0 {
			p["parent_id"] = raw(made[step.Parent])
		}
		p["created_at"] = raw(now)
		p["position"] = raw(now + int64(i))
		changes = append(changes, Change{Entity: "task", EntityID: id, Create: true, Patch: p})
		if step.Activity != "" {
			a := snap.task(step.Activity)
			if a == nil || a.Deleted() || !a.Bool("habit_activity") {
				return nil, argErr("template activity unavailable")
			}
			changes = append(changes, Change{Entity: "effect", EntityID: ids.NameID("task-activity", uid+":"+id), Create: true, Patch: opsync.Entity{"source_kind": raw("task"), "source_id": raw(id), "target_kind": raw("activity"), "target_id": raw(step.Activity), "created_at": raw(now)}})
		}
		for _, stat := range step.Stats {
			if stat.String("target_id") == "" || stat.Number("amount") == 0 {
				return nil, argErr("invalid template effect")
			}
			effect := templatePick(stat, statFields)
			effect["source_kind"], effect["source_id"], effect["target_kind"], effect["created_at"] = raw("task"), raw(id), raw("stat"), raw(now)
			changes = append(changes, Change{Entity: "effect", EntityID: ids.New(), Create: true, Patch: effect})
		}
		for _, a := range step.Reminders {
			alarm := templatePick(a, alarmFields)
			alarm["task_id"] = raw(id)
			alarm["created_at"] = raw(now)
			if ms := int64(a.Number("fire_at")); ms > 0 {
				alarm["fire_at"] = raw(time.UnixMilli(ms).In(zone).AddDate(0, 0, delta).UnixMilli())
			}
			changes = append(changes, Change{Entity: "reminder", EntityID: ids.New(), Create: true, Patch: alarm})
		}
	}
	return changes, nil
}
