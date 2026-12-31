package habits

import (
	"encoding/json"
	"errors"
	"math"
	"sort"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// ErrNotAnActivity is answered for logging a task that is not an open activity.
var ErrNotAnActivity = errors.New("not an activity")

// ErrBadAmount is answered for an amount that is not above zero (a log) or is
// below zero (a day's total).
var ErrBadAmount = errors.New("the amount must be greater than zero")

// Serving is an activity's usual serving (habit_step), 1 when unset.
func Serving(t opsync.Entity) float64 {
	if s := t.Number("habit_step"); s > 0 {
		return s
	}
	return 1
}

// ActivityTotals sums an activity's tallies per day across devices.
func ActivityTotals(id string, tallies []opsync.Entity) map[string]float64 {
	return AmountsOf(map[string]bool{id: true}, tallies)
}

// PlanActivityLog is the twin of web planActivityLog (activities D2): the
// device's own tally of date, never below zero, and no check-in. With exact
// nil it adds add (above zero); otherwise it sets the day's total. It answers
// the writes and the day's new total.
func PlanActivityLog(id string, row opsync.Entity, tallies []opsync.Entity, date string, add float64, exact *float64, device string, now int64, today string) ([]Write, float64, error) {
	if !IsOpenActivity(row) {
		return nil, 0, ErrNotAnActivity
	}
	if date > today {
		return nil, 0, ErrFuture
	}
	if exact == nil && (!(add > 0) || math.IsInf(add, 0)) || exact != nil && (!(*exact >= 0) || math.IsInf(*exact, 0)) {
		return nil, 0, ErrBadAmount
	}
	sum := ActivityTotals(id, tallies)[date]
	if exact != nil {
		add = *exact - sum
	}
	if add > 0 {
		key := device + ":log:" + ids.New()
		w := Write{Entity: "habit_tally", ID: TallyID(id, date, key), Create: true, Patch: map[string]json.RawMessage{"count": opsync.JSONOf(add)}}
		for k, v := range map[string]any{"series_id": id, "date": date, "device": key, "created_at": now, "deleted_at": nil} {
			w.Patch[k] = opsync.JSONOf(v)
		}
		return []Write{w}, sum + add, nil
	}
	var mine []opsync.Entity
	total := 0.0
	for _, x := range tallies {
		if x.String("series_id") != id || x.String("date") != date || x.Deleted() || x.Number("count") <= 0 {
			continue
		}
		if key := x.String("device"); key == device || strings.HasPrefix(key, device+":log:") {
			mine = append(mine, x)
		} else {
			total += x.Number("count")
		}
	}
	sort.Slice(mine, func(i, j int) bool {
		if a, b := mine[i].Number("created_at"), mine[j].Number("created_at"); a != b {
			return a < b
		}
		return mine[i].String("id") < mine[j].String("id")
	})
	var writes []Write
	for _, row := range mine {
		count := min(row.Number("count"), max(0, *exact-total))
		if count != row.Number("count") {
			revision := max(float64(now), row.Number("log_revision")+1)
			writes = append(writes, Write{Entity: "habit_tally", ID: row.String("id"), Patch: map[string]json.RawMessage{
				"count": opsync.JSONOf(count), "log_revision": opsync.JSONOf(revision),
			}})
		}
		total += count
	}
	return writes, total, nil
}

// MatchActivity is the twin of web matchActivity: an activity whose name,
// ignoring case, equals name wins; otherwise the one whose name, or a word of
// it, starts with name. ok is false for none; more than one answers their
// names, sorted, and no match.
func MatchActivity(name string, tasks []opsync.Entity) (match opsync.Entity, ambiguous []string, ok bool) {
	q := strings.ToLower(strings.TrimSpace(name))
	if q == "" {
		return nil, nil, false
	}
	var exact, found []opsync.Entity
	for _, t := range tasks {
		if !IsListedActivity(t) {
			continue
		}
		title := strings.ToLower(strings.TrimSpace(t.String("title")))
		if title == q {
			exact = append(exact, t)
		}
		hit := strings.HasPrefix(title, q)
		for w := range strings.FieldsSeq(title) {
			hit = hit || strings.HasPrefix(w, q)
		}
		if hit {
			found = append(found, t)
		}
	}
	if len(exact) == 1 {
		return exact[0], nil, true
	}
	if len(exact) > 1 {
		found = exact
	}
	if len(found) == 1 {
		return found[0], nil, true
	}
	for _, t := range found {
		ambiguous = append(ambiguous, t.String("title"))
	}
	sort.Strings(ambiguous)
	return nil, ambiguous, false
}
