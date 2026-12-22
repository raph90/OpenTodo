package agenttools

import (
	"encoding/json"

	"github.com/OpenTodoApp/opentodo/internal/projectdates"
)

// projectDateArgs reads start_date and deadline (YYYY-MM-DD, or null to clear)
// into the patch (OpenSpec change project-dates).
func (a args) projectDateArgs(patch map[string]json.RawMessage) error {
	for _, f := range []string{"start_date", "deadline"} {
		v, ok := a[f]
		if !ok {
			continue
		}
		if string(v) == "null" {
			patch[f] = nullRaw
			continue
		}
		d, err := a.date(f)
		if err != nil {
			return err
		}
		if d == "" {
			return argErr(f + ": must be a date in YYYY-MM-DD form, or null to clear")
		}
		patch[f] = raw(d)
	}
	return nil
}

// checkProjectDates applies the project-dates rule to a project about to be
// written (id "" for a new one): its dates and parent after the patch, and its
// live sub-projects.
func (s *snapshot) checkProjectDates(id string, existing, patch map[string]json.RawMessage) error {
	_, hasStart := patch["start_date"]
	_, hasDeadline := patch["deadline"]
	_, hasParent := patch["parent_id"]
	if !hasStart && !hasDeadline && !hasParent {
		return nil
	}
	own := projectdates.Of(existing)
	if hasStart {
		own.Start = projectdates.Of(patch).Start
	}
	if hasDeadline {
		own.Deadline = projectdates.Of(patch).Deadline
	}
	parentRaw := existing["parent_id"]
	if hasParent {
		parentRaw = patch["parent_id"]
	}
	var parent *projectdates.Dates
	var pid string
	_ = json.Unmarshal(parentRaw, &pid)
	if p, ok := s.projects[pid]; ok && pid != "" && !p.Deleted() {
		d := projectdates.Of(p)
		parent = &d
	}
	var children []projectdates.Child
	if id != "" && (hasStart || hasDeadline) {
		for _, c := range s.projects {
			var cp string
			_ = json.Unmarshal(c["parent_id"], &cp)
			if cp == id && !c.Deleted() {
				var name string
				_ = json.Unmarshal(c["name"], &name)
				children = append(children, projectdates.Child{Name: name, Dates: projectdates.Of(c)})
			}
		}
	}
	if msg := projectdates.Check(own, parent, children); msg != "" {
		return argErr("start_date, deadline: " + msg)
	}
	return nil
}

// projectDateProp is the schema of start_date and deadline on create_project and update_project.
func projectDateProp(what string) map[string]any {
	return map[string]any{"type": []string{"string", "null"}, "format": "date",
		"description": "The project's " + what + " as YYYY-MM-DD, null to clear. A sub-project's dates must sit inside its parent's, and a parent's must hold its sub-projects'; an undated parent, or side, sets no bound."}
}
