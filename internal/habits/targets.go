package habits

import (
	"encoding/json"
	"errors"
	"math"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Targets and amounts (OpenSpec change habit-targets; web habits.ts, the same
// vectors): a target habit is measured over periods, an amount habit's days
// over the sum of their tallies.

// Target is a target habit's target and period ("week" or "month"); ok false
// for a habit without one (avoidance habits never use period targets).
func Target(t opsync.Entity) (target int, period string, ok bool) {
	if IsAvoid(t) {
		return 0, "", false
	}
	n := int(math.Floor(t.Number("habit_target")))
	p := t.String("habit_period")
	if n <= 0 || (p != "week" && p != "month") {
		return 0, "", false
	}
	return min(n, 31), p, true
}

// Goal is an amount habit's daily goal, 0 for none (avoidance habits never use daily amounts).
func Goal(t opsync.Entity) float64 {
	if IsAvoid(t) {
		return 0
	}
	return max(t.Number("habit_amount"), 0)
}

// Step is the check button's step: the habit's, else 1.
func Step(t opsync.Entity) float64 {
	if s := t.Number("habit_step"); s > 0 {
		return s
	}
	return 1
}

// ActivityCheckIn names one contribution to the shared daily fill (offline-actions D2).
const ActivityCheckIn = "check-in:activity:"

// AmountsOf sums manual tallies and counts the largest live activity fill once.
func AmountsOf(ids map[string]bool, tallies []opsync.Entity) map[string]float64 {
	out := map[string]float64{}
	fills := map[string]float64{}
	for _, x := range tallies {
		date := x.String("date")
		n := x.Number("count")
		if x.Deleted() || date == "" || !ids[x.String("series_id")] || n <= 0 {
			continue
		}
		if strings.HasPrefix(x.String("device"), ActivityCheckIn) {
			fills[date] = max(fills[date], n)
		} else {
			out[date] += n
		}
	}
	for date, n := range fills {
		out[date] += n
	}
	return out
}

// OwnForExact is the own tally a device writes for an exact amount: the
// amount minus the other devices' counts, never below zero.
func OwnForExact(others, exact float64) float64 { return max(0, exact-others) }

// PeriodStart is the first day of the period holding date: the week from
// weekStart (0 = Sunday), or the month.
func PeriodStart(date, period string, weekStart int) string {
	if period == "month" {
		return date[:8] + "01"
	}
	z := dayOf(date)
	wd := ((z%7)+7+3)%7 + 1 // ISO weekday, 1 = Monday
	return isoOf(z - ((wd%7)-weekStart+7)%7)
}

// PeriodEnd is the last day of the period holding date.
func PeriodEnd(date, period string, weekStart int) string {
	start := PeriodStart(date, period, weekStart)
	if period == "week" {
		return AddDays(start, 6)
	}
	return AddDays(AddDays(start, 31)[:8]+"01", -1)
}

// targetStats is a target habit's numbers (web targetStats).
func targetStats(m *measure, due, today string, target int, period string, ws int) *Stats {
	count, skips := map[string]int{}, map[string]bool{}
	for d, r := range m.records {
		if kept(r) {
			count[PeriodStart(d, period, ws)]++
		} else if r == Skipped {
			skips[PeriodStart(d, period, ws)] = true
		}
	}
	now := PeriodStart(today, period, ws)
	from := min(today, due)
	met := func(p string) bool { return count[p] >= target }
	// A past period with a skipped day (Away, GitHub issue 3603) whose target was
	// not met is left out: it neither breaks nor extends the streak, nor moves strength.
	var past []string
	for p := PeriodStart(m.firstDay(from, m.records), period, ws); p < now; p = AddDays(PeriodEnd(p, period, ws), 1) {
		if met(p) || !skips[p] {
			past = append(past, p)
		}
	}
	nowMet := count[now] >= target
	best, run := 0, 0
	for _, p := range past {
		if met(p) {
			run++
		} else {
			run = 0
		}
		best = max(best, run)
	}
	current := 0
	for i := len(past) - 1; i >= 0 && met(past[i]); i-- {
		current++
	}
	if nowMet {
		current++
	}
	best = max(best, current)
	f := 1.0 / 7
	if period == "month" {
		f = 12.0 / 365
	}
	a := StrengthAlpha(f)
	s := 0.0
	periods := past
	if nowMet {
		periods = append(append([]string{}, past...), now)
	}
	for _, p := range periods {
		s = s*(1-a) + a*math.Min(float64(count[p])/float64(target), 1)
	}
	n := len(past)
	missed := func(i int) bool { return i >= 0 && !met(past[i]) }
	gap := 0
	for i := n - 2; i >= 0 && missed(i); i-- {
		gap++
	}
	checked := kept(m.records[today])
	left := dayOf(PeriodEnd(today, period, ws)) - dayOf(today)
	if !checked {
		left++
	}
	return &Stats{
		Current: current, Best: best, Pending: !nowMet && !checked, Kept: count[now], KeptOf: target, Strength: round(s),
		AtRisk:      !nowMet && (target-count[now] > left || (n >= 2 && missed(n-1) && missed(n-2))),
		BackOnTrack: n > 0 && met(past[n-1]) && gap >= 2, Period: period, Target: target, Met: nowMet,
	}
}

// targetDayState is a target habit's day: its record; today pending until the
// period is met; any other day of its history up to today a rest day, never
// missed; later days and days before its history blank.
func targetDayState(records map[string]string, first, date, today string, target int, period string, ws int) string {
	if r, has := records[date]; has && r != markOpen {
		return r
	}
	from := min(first, today)
	if date > today || first == "" || date < from {
		return Blank
	}
	if date != today {
		return Rest
	}
	start, n := PeriodStart(today, period, ws), 0
	for d, r := range records {
		if kept(r) && PeriodStart(d, period, ws) == start {
			n++
		}
	}
	if n >= target {
		return Rest
	}
	return Pending
}

// ---- logging an amount (habit-targets D2, web habitAmounts.ts) ----

// ErrNoAmount refuses an amount for a habit without one.
var ErrNoAmount = errors.New("the habit has no amount")

// TallyID is the id of a device's tally of a day (web tallyId).
func TallyID(series, date, device string) string {
	return ids.NameID("habit-tally", series+":"+date+":"+device)
}

// WeekStart reads user_prefs.week_start: 0 for "sun", 6 for "sat", else
// Monday (the server cannot know a device's locale for "system").
func WeekStart(prefs opsync.Entity) int {
	switch prefs.String("week_start") {
	case "sun":
		return 0
	case "sat":
		return 6
	}
	return 1
}

// PlanClearTallies zeroes the tallies of date in the habit's lineage, as a
// Subtract does (web planPastDay): an amount habit's day reads from them, so
// clearing only its record leaves the day done. No writes for a habit without
// an amount or a day without tallies.
func PlanClearTallies(id string, row opsync.Entity, tasks, tallies []opsync.Entity, date string) []Write {
	if Goal(row) <= 0 {
		return nil
	}
	lineage := map[string]bool{}
	for _, p := range opsync.HabitLineage(id, row, tasks) {
		lineage[p.ID] = true
	}
	var out []Write
	for _, x := range tallies {
		if !x.Deleted() && x.String("date") == date && lineage[x.String("series_id")] && x.Number("count") > 0 {
			out = append(out, Write{Entity: "habit_tally", ID: x.String("id"), Patch: map[string]json.RawMessage{"count": opsync.JSONOf(0)}})
		}
	}
	return out
}

// PlanAmount plans adding add to (or, with exact set, setting) the amount of
// date from device, as the app does: the device's own tally (never below
// zero), and the check-in once the sum reaches the goal, or clearing it when
// the sum falls below; clearing today's makes the series due today again
// (planBackToToday). It answers the writes and the day's new sum.
func PlanAmount(id string, row opsync.Entity, tasks, tallies []opsync.Entity, date string, add float64, exact *float64, device string, now int64, today string) ([]Write, float64, error) {
	return planAmount(id, row, tasks, tallies, date, add, exact, device, now, today, false)
}

// PlanActivityCheckIn records the activity day, never an overdue occurrence.
func PlanActivityCheckIn(id string, row opsync.Entity, tasks, tallies []opsync.Entity, date, device string, now int64, today string) ([]Write, error) {
	if goal := Goal(row); goal > 0 {
		writes, _, err := planAmount(id, row, tasks, tallies, date, 0, &goal, device, now, today, true)
		return writes, err
	}
	return planLog(id, row, tasks, date, LogDone, "", now, today, true)
}

func planAmount(id string, row opsync.Entity, tasks, tallies []opsync.Entity, date string, add float64, exact *float64, device string, now int64, today string, linked bool) ([]Write, float64, error) {
	if !IsOpen(row) {
		return nil, 0, ErrNotAHabit
	}
	goal := Goal(row)
	if goal <= 0 {
		return nil, 0, ErrNoAmount
	}
	if date > today {
		return nil, 0, ErrFuture
	}
	pieces := opsync.HabitLineage(id, row, tasks)
	if date < today && historyStart(row, tasks) != "" {
		days := DaysWith(id, row, tasks, date, date, today, Options{Tallies: tallies})
		if len(days) != 1 || days[0].State == Blank {
			if linked {
				return nil, 0, nil
			}
			return nil, 0, ErrNotADay
		}
	}
	lineage := map[string]bool{}
	for _, p := range pieces {
		lineage[p.ID] = true
	}
	piece := PieceFor(id, row, tasks, date)
	tid := TallyID(piece, date, device)
	own, mine := 0.0, false
	var fills []opsync.Entity
	var fill float64
	for _, x := range tallies {
		if !x.Deleted() && x.String("series_id") == piece && x.String("date") == date && strings.HasPrefix(x.String("device"), ActivityCheckIn) {
			fills = append(fills, x)
			fill = max(fill, x.Number("count"))
		}
		if x.String("id") == tid && !x.Deleted() {
			own, mine = x.Number("count"), true
		}
	}
	others := AmountsOf(lineage, tallies)[date] - max(own, 0)
	next := max(0, own+add)
	if exact != nil {
		next = OwnForExact(others, *exact)
	}
	sum := others + next
	if strings.HasPrefix(device, ActivityCheckIn) {
		next += fill
	}
	w := Write{Entity: "habit_tally", ID: tid, Patch: map[string]json.RawMessage{"count": opsync.JSONOf(next)}}
	if !mine {
		w.Create = true
		for k, v := range map[string]any{"series_id": piece, "date": date, "device": device, "created_at": now, "deleted_at": nil} {
			w.Patch[k] = opsync.JSONOf(v)
		}
	}
	out := []Write{w}
	// As in planAmount, corrections may reduce task progress, not other devices' manual counts.
	if exact != nil && sum > *exact && !strings.HasPrefix(device, "check-in:") {
		takeFill := min(sum-*exact, fill)
		for _, x := range fills {
			if x.Number("count") > fill-takeFill {
				out = append(out, Write{Entity: "habit_tally", ID: x.String("id"), Patch: opsync.Entity{"count": opsync.JSONOf(fill - takeFill)}})
			}
		}
		sum -= takeFill
		for _, x := range tallies {
			if sum <= *exact {
				break
			}
			if x.Deleted() || x.String("date") != date || x.String("series_id") != piece || !strings.HasPrefix(x.String("device"), "check-in:") || strings.HasPrefix(x.String("device"), ActivityCheckIn) || x.Number("count") <= 0 {
				continue
			}
			take := min(sum-*exact, x.Number("count"))
			out = append(out, Write{Entity: "habit_tally", ID: x.String("id"), Patch: opsync.Entity{"count": opsync.JSONOf(x.Number("count") - take)}})
			sum -= take
		}
	}
	done := false
	rid := opsync.OccurrenceID(piece, date)
	var record opsync.Entity
	for _, t := range tasks {
		if t.String("id") == rid && !t.Deleted() {
			record = t
			done = !opsync.IsNull(t["completed_at"]) && !t.Bool("skipped")
			break
		}
	}
	state := ""
	switch {
	case done && fill == 0 && strings.HasPrefix(device, ActivityCheckIn):
		// A manually completed day does not belong to a later activity.
		return nil, others, nil
	case sum >= goal && !done:
		state = LogDone
	case sum < goal && done:
		state = LogClear
	}
	if state != "" {
		more, err := planLog(id, row, tasks, date, state, "", now, today, linked)
		if err != nil && !errors.Is(err, ErrNotADay) {
			return nil, 0, err
		}
		if state == LogDone && strings.HasPrefix(device, ActivityCheckIn) {
			var completed, advanced bool
			for _, change := range more {
				if change.ID == rid && !opsync.IsNull(change.Patch["completed_at"]) {
					completed = true
				}
				if change.ID == id && change.Patch["due"] != nil {
					advanced = true
				}
			}
			if completed {
				w.Patch["activity_restore"] = activityRestore(row, record, advanced)
			}
		}
		out = append(out, more...)
		if state == LogClear && date == today && len(more) > 0 {
			out = append(out, planBackToToday(id, row, tasks, lineage, today)...)
		}
	}
	return out, sum, nil
}

func activityRestore(row, record opsync.Entity, advanced bool) json.RawMessage {
	var state map[string]any
	if record != nil {
		state = map[string]any{"due": record["due"], "completed_at": record["completed_at"], "skipped": record.Bool("skipped"),
			"tiny": record.Bool("tiny"), "failed": record.Bool("failed")}
	}
	return opsync.JSONOf(map[string]any{"advanced": advanced, "due": row["due"], "start": row["start"], "deadline": row["deadline"], "record": state})
}

// planBackToToday moves the series id back to today once today's check-in is
// gone (web planBackToToday): nothing when it does not stand past today, or
// when a later day of the lineage has been recorded since.
func planBackToToday(id string, row opsync.Entity, tasks []opsync.Entity, lineage map[string]bool, today string) []Write {
	due := dueDate(row)
	if due <= today || PieceFor(id, row, tasks, today) != id {
		return nil
	}
	for _, t := range tasks {
		if !t.Deleted() && lineage[t.String("series_id")] && opsync.RecordDate(t) > today {
			return nil
		}
	}
	return []Write{{ID: id, Patch: opsync.MovedDates(row, due, today)}}
}
