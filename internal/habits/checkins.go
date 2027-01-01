package habits

import (
	"slices"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Activities inside a habit check-in (fork change checkin-activities): an activity log
// carries the check-in record's id in checkin_id. It is an ordinary log; this is the tie.

// KeptRecord is the id of habit id's kept check-in record on date (done or tiny), or "".
func KeptRecord(id string, row opsync.Entity, tasks []opsync.Entity, date string) string {
	avoid := IsAvoid(row)
	for _, p := range opsync.HabitLineage(id, row, tasks) {
		for _, t := range tasks {
			if !t.Deleted() && opsync.IsRecordOf(p.ID, t) && opsync.RecordDate(t) == date && kept(markOf(t, avoid)) {
				return t.String("id")
			}
		}
	}
	return ""
}

// DayRecords is every check-in record id habit id can have on date across its
// lineage, whatever the check-in's state and whether it was taken back: a log
// keeps its checkin_id when its check-in is skipped, failed or cleared.
func DayRecords(id string, row opsync.Entity, tasks []opsync.Entity, date string) map[string]bool {
	out := map[string]bool{}
	for _, p := range opsync.HabitLineage(id, row, tasks) {
		out[opsync.OccurrenceID(p.ID, date)] = true
		for _, t := range tasks {
			if opsync.IsRecordOf(p.ID, t) && opsync.RecordDate(t) == date {
				out[t.String("id")] = true
			}
		}
	}
	return out
}

// DayActivity is one activity log inside a day's check-in.
type DayActivity struct {
	ID        string        `json:"id"`
	LogID     string        `json:"log_id"`
	Amount    float64       `json:"amount"`
	Untrusted *ActivityText `json:"untrusted_text,omitempty"`
}

// ActivityText is a check-in activity's user-written text.
type ActivityText struct {
	Title string `json:"title,omitempty"`
	Unit  string `json:"unit,omitempty"`
	Note  string `json:"note,omitempty"`
}

// CheckInActivities is the live logs inside the check-in records records, oldest first.
func CheckInActivities(records map[string]bool, tallies, tasks []opsync.Entity, text TextOf) []DayActivity {
	if len(records) == 0 {
		return nil
	}
	if text == nil {
		text = display
	}
	var rows []opsync.Entity
	for _, x := range tallies {
		if c := x.String("checkin_id"); c != "" && !x.Deleted() && records[c] && x.String("date") != "" && x.Number("count") > 0 {
			rows = append(rows, x)
		}
	}
	slices.SortStableFunc(rows, func(a, b opsync.Entity) int {
		if d := a.Number("created_at") - b.Number("created_at"); d != 0 {
			if d < 0 {
				return -1
			}
			return 1
		}
		return compareStrings(a.String("id"), b.String("id"))
	})
	out := make([]DayActivity, 0, len(rows))
	for _, x := range rows {
		aid := x.String("series_id")
		o := DayActivity{ID: aid, LogID: x.String("id"), Amount: x.Number("count")}
		// Only logs of an activity the caller can see (PR 218 review): one kept away from assistants is left out.
		i := slices.IndexFunc(tasks, func(t opsync.Entity) bool { return t.String("id") == aid })
		if i < 0 {
			continue
		}
		var at ActivityText
		at.Title, at.Unit = text(tasks[i], "title"), text(tasks[i], "habit_unit")
		at.Note = text(x, "note")
		if at != (ActivityText{}) {
			o.Untrusted = &at
		}
		out = append(out, o)
	}
	return out
}

func compareStrings(a, b string) int {
	switch {
	case a < b:
		return -1
	case a > b:
		return 1
	}
	return 0
}
