package habits

import (
	"slices"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Activities inside a habit check-in (fork change checkin-activities): an activity log
// carries the check-in record's id in checkin_id. It is an ordinary log; this is the tie.

// KeptRecord is the id of habit id's kept check-in record on date (done or tiny), or "".
func KeptRecord(id string, row opsync.Entity, tasks []opsync.Entity, date string) string {
	avoid := IsAvoid(row)
	pieces := opsync.HabitLineage(id, row, tasks)
	for _, p := range pieces {
		for _, t := range tasks {
			if !t.Deleted() && opsync.IsRecordOf(p.ID, t) && opsync.RecordDate(t) == date && kept(markOf(t, avoid)) {
				return t.String("id")
			}
		}
	}
	for _, p := range pieces {
		if t := endedOn(p.ID, row, tasks, date); t != nil && kept(markOf(t, avoid)) {
			return p.ID
		}
	}
	return ""
}

func taskByID(id string, row opsync.Entity, tasks []opsync.Entity) opsync.Entity {
	if row != nil && row.String("id") == id {
		return row
	}
	for _, x := range tasks {
		if x.String("id") == id {
			return x
		}
	}
	return nil
}

// endedOn is the series piece id when its last check-in (the one that ended it, with no
// record of its own: EndSeries) fell on date, or nil (PR 218 review).
func endedOn(id string, row opsync.Entity, tasks []opsync.Entity, date string) opsync.Entity {
	t := taskByID(id, row, tasks)
	if t == nil || t.Deleted() || t.Number("completed_at") == 0 || dueDate(t) != date {
		return nil
	}
	return t
}

// DayActivity is one activity log inside a day's check-in.
type DayActivity struct {
	ID        string        `json:"id"`
	LogID     string        `json:"log_id"`
	Amount    float64       `json:"amount"`
	Untrusted *ActivityText `json:"untrusted_text,omitempty"`
	// EncryptedNote is the log's note as sealed, for `ot mcp --decrypt` to open by LogID (PR 218 review).
	EncryptedNote string `json:"encrypted_note,omitempty"`
}

// ActivityText is a check-in activity's user-written text.
type ActivityText struct {
	Title string `json:"title,omitempty"`
	Unit  string `json:"unit,omitempty"`
	Note  string `json:"note,omitempty"`
}

// CheckInIndex reads a habit's check-in activities for DaysView (PR 218 review:
// built once, not per day). Its func gives the live logs inside any check-in
// record date can have across the lineage, oldest first, whatever the
// check-in's state and whether it was taken back: a log keeps its checkin_id
// when its check-in is skipped, failed or cleared. A log of an activity not in
// tasks (kept away from the caller) is left out.
func CheckInIndex(id string, row opsync.Entity, tasks, tallies []opsync.Entity, text TextOf) func(date string) []DayActivity {
	tied := map[string][]opsync.Entity{}
	for _, x := range tallies {
		if c := x.String("checkin_id"); c != "" && !x.Deleted() && x.String("date") != "" && x.Number("count") > 0 {
			tied[c] = append(tied[c], x)
		}
	}
	if len(tied) == 0 {
		return func(string) []DayActivity { return nil }
	}
	if text == nil {
		text = display
	}
	pieces := opsync.HabitLineage(id, row, tasks)
	byDate := map[string][]string{}
	// A piece's last check-in, when it ended the series, is the piece itself.
	for _, p := range pieces {
		if t := endedOn(p.ID, row, tasks, dueDate(taskByID(p.ID, row, tasks))); t != nil {
			byDate[dueDate(t)] = append(byDate[dueDate(t)], p.ID)
		}
	}
	byID := make(map[string]opsync.Entity, len(tasks))
	for _, t := range tasks {
		byID[t.String("id")] = t
		for _, p := range pieces {
			if opsync.IsRecordOf(p.ID, t) {
				d := opsync.RecordDate(t)
				byDate[d] = append(byDate[d], t.String("id"))
				break
			}
		}
	}
	return func(date string) []DayActivity {
		seen := map[string]bool{}
		var rows []opsync.Entity
		add := func(record string) {
			if !seen[record] {
				seen[record] = true
				rows = append(rows, tied[record]...)
			}
		}
		for _, p := range pieces {
			add(opsync.OccurrenceID(p.ID, date))
		}
		for _, r := range byDate[date] {
			add(r)
		}
		return dayActivities(rows, byID, text)
	}
}

func dayActivities(rows []opsync.Entity, byID map[string]opsync.Entity, text TextOf) []DayActivity {
	if len(rows) == 0 {
		return nil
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
		t, ok := byID[aid]
		if !ok {
			continue
		}
		at := ActivityText{Title: text(t, "title"), Unit: text(t, "habit_unit"), Note: text(x, "note")}
		o := DayActivity{ID: aid, LogID: x.String("id"), Amount: x.Number("count")}
		if n := x.String("note"); e2ee.IsCiphertext(n) {
			o.EncryptedNote = n
		}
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
