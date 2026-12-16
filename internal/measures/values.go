// Package measures is the server's side of OpenSpec change measures: a
// measure's value from its readings (D2, the port of web/src/lib/measures.ts
// pinned by web/src/lib/measures.vectors.json), its formats, habit numbers
// (D5) and the daily job that records automatic measures (D4).
package measures

import (
	"cmp"
	"encoding/json"
	"slices"
)

// Kinds and formats of a measure (D2).
const (
	KindRead      = "read"
	KindCounted   = "counted"
	KindAutomatic = "automatic"

	FormatNumber   = "number"
	FormatDuration = "duration"
	FormatPercent  = "percent"

	// ModeSet marks a reading that sets a counted measure's value outright; a
	// reading with no mode is a value, or an amount on a counted measure.
	ModeSet = "set"
)

// Reading is one dated reading of a measure.
type Reading struct {
	ID        string  `json:"id"`
	Date      string  `json:"date"`
	Value     float64 `json:"value"`
	Mode      string  `json:"mode,omitempty"`
	Note      string  `json:"note,omitempty"`
	CreatedAt int64   `json:"created_at"`
	// Activity, ActivityID and Count mark a reading worked out from an
	// activity's logs (activities D4): its title, id and day total. Such a
	// reading is never stored and never edited.
	Activity   string  `json:"activity,omitempty"`
	ActivityID string  `json:"activity_id,omitempty"`
	Count      float64 `json:"count,omitempty"`
}

// Sort orders readings oldest first: by date, then when they were recorded.
func Sort(rs []Reading) {
	slices.SortStableFunc(rs, func(a, b Reading) int {
		return cmp.Or(cmp.Compare(a.Date, b.Date), cmp.Compare(a.CreatedAt, b.CreatedAt))
	})
}

// ValueAt is a measure's value on a day ("" for its latest) from its readings,
// oldest first: the latest reading, or for a counted measure the latest set
// (or 0) plus every amount after it. ok is false when nothing is recorded by then.
func ValueAt(kind string, rs []Reading, date string) (value float64, ok bool) {
	for _, r := range rs {
		if date != "" && r.Date > date {
			break
		}
		if kind == KindCounted && r.Mode != ModeSet {
			value += r.Value
		} else {
			value = r.Value
		}
		ok = true
	}
	return value, ok
}

func jsonInto(raw []byte, v any) error { return json.Unmarshal(raw, v) }
