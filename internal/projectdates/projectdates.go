// Package projectdates holds the rule for a project's start date and deadline
// (OpenSpec change project-dates, project-organization "Project dates"): the
// start is on or before the deadline, and a sub-project's dates sit inside its
// parent's. REST and the agent tools refuse a write that breaks it; sync keeps
// what arrives, and the app flags it. web/src/lib/projectDates.ts is its twin.
package projectdates

import (
	"encoding/json"
	"fmt"
)

// Dates is a project's start date and deadline, "" when unset.
type Dates struct{ Start, Deadline string }

// Of reads a project's dates from its stored fields.
func Of(e map[string]json.RawMessage) Dates {
	return Dates{str(e["start_date"]), str(e["deadline"])}
}

func str(raw json.RawMessage) string {
	var v string
	_ = json.Unmarshal(raw, &v)
	return v
}

// span is the earliest and latest of the dates: a project with only one
// occupies that one day.
func (d Dates) span() (string, string) {
	from, to := d.Start, d.Deadline
	if from == "" {
		from = to
	}
	if to == "" {
		to = from
	}
	return from, to
}

// Inside reports whether d sits within parent. An undated parent, or an unset
// side of it, sets no bound; an undated project always fits.
func (d Dates) Inside(parent Dates) bool {
	from, to := d.span()
	if from == "" {
		return true
	}
	return (parent.Start == "" || from >= parent.Start) && (parent.Deadline == "" || to <= parent.Deadline)
}

// String names the dates as a bound: "2027-01-01 to 2027-03-31", "from …", "until …".
func (d Dates) String() string {
	switch {
	case d.Start == "" && d.Deadline == "":
		return "no dates"
	case d.Deadline == "":
		return "from " + d.Start
	case d.Start == "":
		return "until " + d.Deadline
	}
	return d.Start + " to " + d.Deadline
}

// Child is a sub-project as the rule sees it.
type Child struct {
	Name string
	// Hidden: the caller cannot see this sub-project, so a refusal does not name it.
	Hidden bool
	Dates
}

// Check returns why own cannot be written ("" when it can): its start after its
// deadline, its dates outside parent's (nil for a top-level or unknown parent),
// or a child's dates outside its own.
func Check(own Dates, parent *Child, children []Child) string {
	if own.Start != "" && own.Deadline != "" && own.Start > own.Deadline {
		return "start_date must be on or before deadline"
	}
	if parent != nil && !own.Inside(parent.Dates) {
		if parent.Hidden {
			return "the dates must sit inside the parent project's"
		}
		return fmt.Sprintf("the dates must sit inside the parent project's (%s)", parent.Dates)
	}
	for _, c := range children {
		if !c.Inside(own) {
			if c.Hidden {
				return "the dates must hold a sub-project you cannot see"
			}
			return fmt.Sprintf("the dates must hold the sub-project %q (%s)", c.Name, c.Dates)
		}
	}
	return ""
}
