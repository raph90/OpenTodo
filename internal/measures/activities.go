package measures

import (
	"fmt"
	"slices"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// ActivityPart is one activity's part of a day's amount on a target
// (activities D4): its day total and what that adds.
type ActivityPart struct {
	ActivityID string
	Title      string
	Count      float64
	Amount     float64
}

// ActivityAmounts is the twin of web activityAmounts: per day, Σ the
// activity's day total × the effect's amount over the live effects on the
// target. Deleted effects, and effects of a deleted or trashed activity, count
// for nothing. Parts are in effect order.
func ActivityAmounts(targetKind, targetID string, effects, tasks, tallies []opsync.Entity) map[string][]ActivityPart {
	tallies = habits.EffectiveTallies(tasks, effects, tallies)
	byID := map[string]opsync.Entity{}
	for _, t := range tasks {
		byID[t.String("id")] = t
	}
	live := []opsync.Entity{}
	for _, e := range effects {
		src, ok := byID[e.String("source_id")]
		if e.Deleted() || e.String("target_kind") != targetKind || e.String("target_id") != targetID || e.Number("amount") == 0 ||
			e.String("source_kind") != "activity" || !ok || !habits.IsOpenActivity(src) {
			continue
		}
		live = append(live, e)
	}
	slices.SortStableFunc(live, func(a, b opsync.Entity) int {
		if c := compareFloat(a.Number("position"), b.Number("position")); c != 0 {
			return c
		}
		if c := compareFloat(a.Number("created_at"), b.Number("created_at")); c != 0 {
			return c
		}
		return compareString(a.String("id"), b.String("id"))
	})
	out := map[string][]ActivityPart{}
	for _, e := range live {
		src := byID[e.String("source_id")]
		id := src.String("id")
		for date, count := range habits.ActivityTotals(id, tallies) {
			parts := out[date]
			found := false
			for i := range parts {
				if parts[i].ActivityID == id {
					parts[i].Amount += count * e.Number("amount")
					found = true
				}
			}
			if !found {
				parts = append(parts, ActivityPart{ActivityID: id, Title: habits.Display(src, "title"), Count: count, Amount: count * e.Number("amount")})
			}
			out[date] = parts
		}
	}
	return out
}

// ActivityReadings are the readings activities add to a counted measure
// (activities D4): one add per day and activity, sorted before the day's own
// readings (CreatedAt -1) so a value set on a day includes them.
func ActivityReadings(measureID string, effects, tasks, tallies []opsync.Entity) []Reading {
	var out []Reading
	for date, parts := range ActivityAmounts("measure", measureID, effects, tasks, tallies) {
		for _, p := range parts {
			out = append(out, Reading{ID: fmt.Sprintf("activity:%s:%s:%s", p.ActivityID, measureID, date), Date: date, Value: p.Amount,
				CreatedAt: -1, Activity: p.Title, ActivityID: p.ActivityID, Count: p.Count})
		}
	}
	Sort(out)
	return out
}

func compareFloat(a, b float64) int {
	switch {
	case a < b:
		return -1
	case a > b:
		return 1
	}
	return 0
}

func compareString(a, b string) int {
	switch {
	case a < b:
		return -1
	case a > b:
		return 1
	}
	return 0
}
