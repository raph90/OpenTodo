package agenttools

import "context"

func init() {
	for _, op := range []struct{ name, title, key string }{
		{"save_task_template", "Save a task and its subtasks as a personal template", "task_id"},
		{"use_task_template", "Create tasks from a template with dates relative to today", "id"},
		{"remove_task_template", "Delete a template and keep all created tasks", "id"},
	} {
		register(tool{def: func(Caller) Definition {
			return writeDef(op.name, op.title, op.title+".", object([]string{op.key}, map[string]any{op.key: map[string]any{"type": "string"}}), op.name == "remove_task_template", false, nil, true)
		},
			plan: func(r *Registry, ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
				if err := a.only("", op.key); err != nil {
					return Plan{}, err
				}
				id, err := a.str(op.key)
				if err != nil {
					return Plan{}, err
				}
				return r.planTemplate(ctx, c, op.name, id)
			}})
	}
}
