// Package projectdates holds the rule for a project's start date and deadline
// (OpenSpec change project-dates, project-organization "Project dates"): the
// start is on or before the deadline, and a sub-project's dates sit inside its
// parent's. REST and the agent tools refuse a write that breaks it; sync keeps
// what arrives, and the app flags it. web/src/lib/projectDates.ts is its twin.
package projectdates

import (
	"encoding/json"
	"fmt"

	"github.com/OpenTodoApp/opentodo/internal/sector"
)

// Dates is a project's start date, deadline and time sector (project-sectors),
// "" when unset. With no dates the sector's period is the project's span.
type Dates struct{ Start, Deadline, Sector string }

// Of reads a project's dates and sector from its stored fields.
func Of(e map[string]json.RawMessage) Dates {
	return Dates{str(e["start_date"]), str(e["deadline"]), str(e["sector"])}
}

func str(raw json.RawMessage) string {
	var v string
	_ = json.Unmarshal(raw, &v)
	return v
}

// span is the earliest and latest of the dates: a project with only one
// occupies that one day; one with no dates, its sector's period (D3).
func (d Dates) span() (string, string) {
	from, to := d.Start, d.Deadline
	if from == "" && to == "" {
		return d.period()
	}
	if from == "" {
		from = to
	}
	if to == "" {
		to = from
	}
	return from, to
}

// period is the sector's first and last day, "" when there is none.
func (d Dates) period() (string, string) {
	p, ok := sector.Parse(d.Sector)
	if !ok {
		return "", ""
	}
	return sector.Range(p)
}

// bounds is what d sets as a parent: its dates side by side, or with no dates
// its sector's period on both sides.
func (d Dates) bounds() (string, string) {
	if d.Start == "" && d.Deadline == "" {
		return d.period()
	}
	return d.Start, d.Deadline
}

// Inside reports whether d sits within parent. An undated, unplanned parent, or
// an unset side of it, sets no bound; an undated, unplanned project always fits.
func (d Dates) Inside(parent Dates) bool {
	from, to := d.span()
	if from == "" {
		return true
	}
	lo, hi := parent.bounds()
	return (lo == "" || from >= lo) && (hi == "" || to <= hi)
}

// String names the dates as a bound: "2027-01-01 to 2027-03-31", "from …",
// "until …", or with no dates the period: "2027-Q1 (2027-01-01 to 2027-03-31)".
func (d Dates) String() string {
	if d.Start == "" && d.Deadline == "" {
		if from, to := d.period(); from != "" {
			return fmt.Sprintf("%s (%s to %s)", d.Sector, from, to)
		}
	}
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
