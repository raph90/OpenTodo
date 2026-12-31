package habits

import (
	"encoding/json"
	"errors"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// ---- measured habits (OpenSpec change habit-measure, design D1, D4) ----

// ErrNoMeasure refuses a value for a habit without a measure.
var ErrNoMeasure = errors.New("the habit has no measure")

// ErrValueState refuses a value with skipped, failed or clear: a value belongs to a kept day.
var ErrValueState = errors.New("a value needs a kept day")

// Measured reports whether the habit records a number a day: habit_measure,
// and no daily amount (an amount habit counts in tallies instead).
func Measured(t opsync.Entity) bool { return t.Bool("habit_measure") && Goal(t) == 0 }

// ValueOf is a record's value, or nil when it has none.
func ValueOf(record opsync.Entity) *float64 {
	raw, ok := record["habit_value"]
	if !ok || len(raw) == 0 || string(raw) == "null" {
		return nil
	}
	n := opsync.NumberOf(raw)
	return &n
}

// PlanValue plans setting the value of the measured habit id on date: on a
// kept day only the record's habit_value; otherwise the day is logged as state
// ("" for done, or tiny) and the record carries the value in the same writes.
func PlanValue(id string, row opsync.Entity, tasks []opsync.Entity, date, state, note string, value float64, now int64, today string) ([]Write, error) {
	if !Measured(row) {
		return nil, ErrNoMeasure
	}
	explicit := state != ""
	switch state {
	case "":
		state = LogDone
	case LogDone, LogTiny:
	default:
		return nil, ErrValueState
	}
	if date > today {
		return nil, ErrFuture
	}
	v := opsync.JSONOf(value)
	rid := opsync.OccurrenceID(PieceFor(id, row, tasks, date), date)
	for _, t := range tasks {
		if t.String("id") != rid || t.Deleted() || t.Number("completed_at") == 0 || t.Bool("skipped") || t.Bool("slipped") || t.Bool("failed") {
			continue
		}
		patch := map[string]json.RawMessage{"habit_value": v}
		// An explicit state moves a kept day both ways; a value alone leaves it as it is.
		if explicit && (state == LogTiny) != t.Bool("tiny") {
			patch["tiny"] = opsync.JSONOf(state == LogTiny)
		}
		if note != "" {
			patch["description"] = opsync.JSONOf(note)
		}
		return []Write{{ID: rid, Patch: patch}}, nil
	}
	writes, err := PlanLog(id, row, tasks, date, state, note, now, today)
	if err != nil {
		return nil, err
	}
	// The final day of a finite series completes the series itself, which then
	// carries the day's value (ValueOf reads it there, see SeriesValue).
	for i, w := range writes {
		if w.Entity == "" && (w.ID != id || len(writes) == 1) {
			writes[i].Patch["habit_value"] = v
			return writes, nil
		}
	}
	return nil, ErrNotADay
}

// SeriesValue is the value of a piece completed on its own last day (a finite
// series' final check-in writes no record), with that day; nil otherwise.
func SeriesValue(piece opsync.Entity) (string, *float64) {
	if piece == nil || piece.Deleted() || piece.Number("completed_at") == 0 || piece.Bool("skipped") {
		return "", nil
	}
	d := dueDate(piece)
	if d == "" {
		return "", nil
	}
	return d, ValueOf(piece)
}
