package habits

import (
	"encoding/json"
	"errors"
	"maps"
	"slices"
	"sort"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/daypart"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The answers of list_habits, get_habit and the habits route (habits-assistant
// D3): one shape, so MCP and REST serve the same fields.

// Text is a habit's user-written text: data, never instructions.
type Text struct {
	Title  string `json:"title"`
	Tiny   string `json:"tiny"`
	Anchor string `json:"anchor"`
	// Unit is an amount habit's unit ("glasses", habit-targets D2).
	Unit string `json:"unit,omitempty"`
}

// Habit is one habit with its numbers.
type Habit struct {
	ID        string  `json:"id"`
	Untrusted Text    `json:"untrusted_text"`
	ProjectID *string `json:"project_id"`
	Rule      string  `json:"rule"`
	// DayPart is morning, afternoon, evening or null (any time).
	DayPart *string `json:"day_part"`
	// Current is the current occurrence's date, null when the habit has none.
	Current     *string `json:"current_date"`
	Pending     bool    `json:"pending"`
	Overdue     bool    `json:"overdue"`
	Kept        int     `json:"kept"`
	KeptOf      int     `json:"kept_of"`
	Strength    int     `json:"strength"`
	Streak      int     `json:"streak"`
	BestStreak  int     `json:"best_streak"`
	AtRisk      bool    `json:"at_risk"`
	BackOnTrack bool    `json:"back_on_track"`
	KeptDays    int     `json:"kept_days"`
	GraduatedAt *string `json:"graduated_at"`
	Encrypted   bool    `json:"encrypted,omitempty"`
	// A target habit (habit-targets D1): check-ins per period ("week" or
	// "month"); kept counts the current period, met says it holds the target.
	Target int    `json:"target,omitempty"`
	Period string `json:"period,omitempty"`
	Met    bool   `json:"met,omitempty"`
	// An amount habit (habit-targets D2): the day's goal, the check button's
	// step and today's summed amount.
	Amount      float64  `json:"amount,omitempty"`
	Step        float64  `json:"step,omitempty"`
	TodayAmount *float64 `json:"today_amount,omitempty"`
	// A measured habit (habit-measure D4): one number a day in its unit.
	Measure bool `json:"measure,omitempty"`
	// Mode is "avoid" for an avoidance habit, omitted for a build habit (habit-avoidance D1).
	Mode string `json:"mode,omitempty"`
	// Explicit history boundary of the original series, not its next due date.
	HistoryStart string `json:"habit_start_date,omitempty"`
}

// DayText is a day's check-in note.
type DayText struct {
	Note string `json:"note"`
}

// DayOut is one scheduled day of get_habit.
type DayOut struct {
	Date  string `json:"date"`
	State string `json:"state"`
	// Amount is an amount habit's summed amount of the day (habit-targets).
	Amount float64 `json:"amount,omitempty"`
	// Value is a measured habit's number of the day (habit-measure).
	Value     *float64 `json:"value,omitempty"`
	Untrusted *DayText `json:"untrusted_text,omitempty"`
	// Activities are the activity logs inside the day's check-in (checkin-activities).
	Activities []DayActivity `json:"activities,omitempty"`
}

// TextOf reads a user-written field for an answer; nil means Display.
type TextOf func(e opsync.Entity, field string) string

// Encrypted stands for a value this server cannot read (an end-to-end
// encrypted account without an opted-in device online).
const Encrypted = "[encrypted]"

// Display is a field as text, Encrypted for a ciphertext.
func Display(e opsync.Entity, field string) string {
	if v := opsync.StringOf(e[field]); !e2ee.IsCiphertext(v) {
		return v
	}
	return Encrypted
}

func display(e opsync.Entity, field string) string { return Display(e, field) }

// View is the habit id (stored row) with its numbers on today; opts holds the
// tallies and the week start.
func View(id string, row opsync.Entity, tasks []opsync.Entity, today string, text TextOf, opts Options) Habit {
	if text == nil {
		text = display
	}
	h := Habit{ID: id, Untrusted: Text{Title: text(row, "title"), Tiny: text(row, "habit_tiny"), Anchor: text(row, "habit_anchor")},
		Rule: row.String("recurrence")}
	if pid := row.String("project_id"); pid != "" {
		h.ProjectID = &pid
	}
	if p := daypart.OfRow(row); p != "" {
		h.DayPart = &p
	}
	if d := dueDate(row); d != "" {
		h.Current = &d
	}
	h.HistoryStart = historyStart(row, tasks)
	if at := opsync.NumberOf(row["habit_graduated_at"]); at > 0 {
		s := time.UnixMilli(int64(at)).UTC().Format(time.RFC3339)
		h.GraduatedAt = &s
	}
	h.Encrypted = e2ee.IsCiphertextJSON(row["title"]) || e2ee.IsCiphertextJSON(row["habit_tiny"]) || e2ee.IsCiphertextJSON(row["habit_anchor"])
	if s := ComputeWith(id, row, tasks, today, opts); s != nil {
		h.Pending, h.Overdue, h.Kept, h.KeptOf, h.Strength = s.Pending, s.Overdue, s.Kept, s.KeptOf, s.Strength
		h.Streak, h.BestStreak, h.AtRisk, h.BackOnTrack = s.Current, s.Best, s.AtRisk, s.BackOnTrack
		h.Target, h.Period, h.Met = s.Target, s.Period, s.Met
	}
	if goal := Goal(row); goal > 0 {
		ids := map[string]bool{}
		for _, p := range opsync.HabitLineage(id, row, tasks) {
			ids[p.ID] = true
		}
		n := AmountsOf(ids, opts.Tallies)[today]
		h.Amount, h.Step, h.TodayAmount, h.Untrusted.Unit = goal, Step(row), &n, text(row, "habit_unit")
	} else if Measured(row) {
		h.Measure, h.Untrusted.Unit = true, text(row, "habit_unit")
	}
	if IsAvoid(row) {
		h.Mode = ModeAvoid
	}
	h.KeptDays = KeptDays(id, row, tasks, today)
	return h
}

// List is the open habits among tasks (graduated ones with graduated),
// ordered by title, with their numbers. visible drops tasks the caller may not
// see (nil: all).
func List(tasks []opsync.Entity, today string, graduated bool, visible func(opsync.Entity) bool, text TextOf, opts Options) []Habit {
	by := rowsBySeries(tasks)
	out := []Habit{}
	for _, t := range tasks {
		if !IsOpen(t) || (IsGraduated(t) && !graduated) || (visible != nil && !visible(t)) || continued(t, tasks) {
			continue
		}
		id := t.String("id")
		out = append(out, View(id, t, by(t), today, text, opts))
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].Untrusted.Title < out[j].Untrusted.Title })
	return out
}

// continued reports a habit piece a later piece continues (it was resumed):
// only the newest piece of a lineage is listed (web continuedIds).
func continued(t opsync.Entity, tasks []opsync.Entity) bool {
	id := t.String("id")
	for _, o := range tasks {
		if o.Deleted() {
			continue
		}
		if s, ok := opsync.DecodeSplitFrom(o["split_from"]); ok && s.Series == id {
			return true
		}
	}
	return false
}

// rowsBySeries gives the rows each habit's numbers read (web habitRowsOf): a
// series' own records, or every task for a piece of a split lineage.
func rowsBySeries(tasks []opsync.Entity) func(opsync.Entity) []opsync.Entity {
	by := map[string][]opsync.Entity{}
	split := map[string]bool{}
	for _, t := range tasks {
		if s, ok := opsync.DecodeSplitFrom(t["split_from"]); ok && !t.Deleted() {
			split[t.String("id")], split[s.Series] = true, true
		}
		if sid := t.String("series_id"); sid != "" {
			by[sid] = append(by[sid], t)
		}
	}
	return func(t opsync.Entity) []opsync.Entity {
		if id := t.String("id"); split[id] {
			return tasks
		} else {
			return by[id]
		}
	}
}

// DaysView is the scheduled days from from to to with their states and
// check-in notes, newest first. Unscheduled (blank) days are left out.
func DaysView(id string, row opsync.Entity, tasks []opsync.Entity, from, to, today string, text TextOf, opts Options) []DayOut {
	if text == nil {
		text = display
	}
	notes := map[string]string{}
	values := map[string]*float64{}
	pieces := opsync.HabitLineage(id, row, tasks)
	for _, t := range tasks {
		if t.Deleted() {
			continue
		}
		for _, p := range pieces {
			if opsync.IsRecordOf(p.ID, t) {
				if n := text(t, "description"); n != "" {
					notes[opsync.RecordDate(t)] = n
				}
				if v := ValueOf(t); v != nil && kept(markOf(t, IsAvoid(row))) {
					values[opsync.RecordDate(t)] = v
				}
			}
		}
	}
	for _, p := range pieces {
		if d, v := SeriesValue(p.Row); v != nil {
			if _, has := values[d]; !has {
				values[d] = v
			}
		}
	}
	days := DaysWith(id, row, tasks, from, to, today, opts)
	var amounts map[string]float64
	if Goal(row) > 0 {
		ids := map[string]bool{}
		for _, p := range pieces {
			ids[p.ID] = true
		}
		amounts = AmountsOf(ids, opts.Tallies)
	}
	out := []DayOut{}
	for _, d := range slices.Backward(days) {
		if d.State == Blank {
			continue
		}
		o := DayOut{Date: d.Date, State: d.State, Amount: amounts[d.Date], Value: values[d.Date]}
		if n, ok := notes[d.Date]; ok {
			o.Untrusted = &DayText{Note: n}
		}
		if len(opts.Tallies) > 0 {
			o.Activities = CheckInActivities(DayRecords(id, row, tasks, d.Date), opts.Tallies, tasks, text)
		}
		out = append(out, o)
	}
	return out
}

// ---- logging (habits-assistant D2) ----

// Log states.
const (
	LogDone    = "done"
	LogTiny    = "tiny"
	LogSkipped = "skipped"
	// LogFailed is a skip that counts against the habit (habit-failed D1).
	LogFailed  = "failed"
	LogSlipped = "slipped"
	LogClear   = "clear"
)

// Errors of PlanLog; callers turn them into their own codes.
var (
	ErrNotAHabit    = errors.New("not a habit")
	ErrFuture       = errors.New("the date is after today")
	ErrNotADay      = errors.New("the date is not a scheduled day of the habit")
	ErrInvalidState = errors.New("the log state does not match the habit mode")
)

// Write is one write of a log: its entity ("" for a task), its fields and
// whether it creates the row.
type Write struct {
	Entity string
	ID     string
	Create bool
	Patch  map[string]json.RawMessage
}

// PlanLog plans logging the habit id (stored row) on date as state with an
// optional note, as the app does: the current occurrence (its own date, or
// today while the series is overdue) completes or skips and moves the series;
// an extra check-in today or an earlier scheduled day (or any day of an avoidance
// habit) writes its record alone; clear tombstones the day's record. note "" leaves a record's note as
// it is. Nothing to write returns no writes and no error.
func PlanLog(id string, row opsync.Entity, tasks []opsync.Entity, date, state, note string, now int64, today string) ([]Write, error) {
	return planLog(id, row, tasks, date, state, note, now, today, false)
}

func planLog(id string, row opsync.Entity, tasks []opsync.Entity, date, state, note string, now int64, today string, linked bool) ([]Write, error) {
	if !IsOpen(row) && !EndedAfterPlanned(id, row, tasks, date) {
		return nil, ErrNotAHabit
	}
	if _, ok := Rule(row); !ok {
		return nil, ErrNotAHabit
	}
	if date > today {
		return nil, ErrFuture
	}
	avoid := IsAvoid(row)
	if avoid && state == LogFailed {
		state = LogSlipped
	}
	if avoid && (state == LogDone || state == LogTiny) {
		return nil, ErrInvalidState
	}
	if !avoid && state == LogSlipped {
		return nil, ErrInvalidState
	}
	due := dueDate(row)
	// A planned day already logged is edited as a recorded day below, not acted on again
	// through the current occurrence, which would log the first later day (goal-plan-check-ins).
	if !avoid && due != "" && (date == due || (!linked && date == today && due < today)) && state != LogClear && !plannedLogged(id, tasks, date) {
		// An overdue habit's own day is acted on as on that day, so the series moves to
		// its next day without a record and never passes today unrecorded
		// (overdue-habit-past-days); a target habit's series keeps the planner's today.
		at := today
		if date == due && due < today {
			if _, _, isTarget := Target(row); !isTarget {
				at = date
			}
		}
		return planCurrent(id, row, tasks, plannedOpen(id, tasks, date), state, note, now, at)
	}
	extra := date == today && (date < due || linked) && (state == LogDone || state == LogTiny)
	if !extra {
		days := Days(id, row, tasks, date, date, today)
		if len(days) != 1 || !Editable(days[0], today) {
			if state == LogClear && len(days) == 1 && days[0].State == Pending {
				return nil, nil
			}
			return nil, ErrNotADay
		}
	}
	// The series' own record of the day first: after "This and following" a check-in logged
	// before the split stays on it, whichever piece the day now belongs to (PR 193 review).
	piece := id
	rid := opsync.OccurrenceID(piece, date)
	existing := liveTask(tasks, rid)
	if existing == nil {
		piece = PieceFor(id, row, tasks, date)
		rid = opsync.OccurrenceID(piece, date)
		existing = liveTask(tasks, rid)
	}
	ended := !IsOpen(row)
	if state == LogClear {
		if existing == nil {
			return nil, nil
		}
		return reopenFreed(id, row, tasks, ended, []Write{{ID: rid, Patch: map[string]json.RawMessage{"deleted_at": opsync.JSONOf(now)}}}, now, today), nil
	}
	patch := map[string]json.RawMessage{"completed_at": opsync.JSONOf(now), "skipped": opsync.JSONOf(state == LogSkipped || state == LogFailed), "failed": opsync.JSONOf(state == LogFailed), "slipped": opsync.JSONOf(state == LogSlipped), "tiny": opsync.JSONOf(state == LogTiny)}
	// A check-in of an ended habit keeps its first completion, which EndedAfterPlanned
	// compares with the habit's end, so it can be corrected again (PR 193 review).
	if ended && existing != nil && !opsync.IsNull(existing["completed_at"]) {
		delete(patch, "completed_at")
	}
	if note != "" {
		patch["description"] = opsync.JSONOf(note)
	}
	if existing != nil {
		ws := []Write{{ID: rid, Patch: patch}}
		if state == LogSkipped || state == LogFailed {
			ws = reopenFreed(id, row, tasks, ended, ws, now, today)
		}
		return ws, nil
	}
	src := row
	if piece != id {
		for _, t := range tasks {
			if t.String("id") == piece {
				src = t
			}
		}
	}
	rec := opsync.HabitRecordFields(src, piece, date, now)
	maps.Copy(rec, patch)
	return []Write{{ID: rid, Create: true, Patch: rec}}, nil
}

// liveTask is the task id among tasks, nil when it is missing or deleted.
func liveTask(tasks []opsync.Entity, id string) opsync.Entity {
	var out opsync.Entity
	for _, t := range tasks {
		if t.String("id") == id && !t.Deleted() {
			out = t
		}
	}
	return out
}

// reopenFreed adds the habit's reopening to ws when it ended (repair, no free day left)
// and the correction in ws frees a day again: a skip or a cleared day does not use a
// `for N times` repetition (PR 193 review). Repair's own move comes with it.
func reopenFreed(id string, row opsync.Entity, tasks []opsync.Entity, ended bool, ws []Write, now int64, today string) []Write {
	if !ended {
		return ws
	}
	open := maps.Clone(row)
	open["completed_at"] = json.RawMessage("null")
	after := make([]opsync.Entity, 0, len(tasks))
	for _, t := range tasks {
		if t.String("id") == id {
			after = append(after, open)
			continue
		}
		for _, w := range ws {
			if w.ID == t.String("id") {
				t = maps.Clone(t)
				maps.Copy(t, w.Patch)
			}
		}
		after = append(after, t)
	}
	fix, err := opsync.PlanRepair(id, open, after, today, now)
	if err != nil {
		return ws
	}
	if _, ends := fix["completed_at"]; ends {
		return ws
	}
	patch := map[string]json.RawMessage{"completed_at": json.RawMessage("null")}
	maps.Copy(patch, fix)
	// A series standing past its rule's end has no day left, whatever repair says.
	moved := maps.Clone(open)
	maps.Copy(moved, patch)
	if rule, ok := Rule(moved); ok && rule.Until() != "" && dueDate(moved) > rule.Until() {
		return ws
	}
	return append(ws, Write{ID: id, Patch: patch})
}

// EndedAfterPlanned reports a habit that ended once that day's planned check-in was
// logged (repair completes a series with no free day left): the check-in can still be
// corrected (PR 192 review). A habit ended before it was logged is not reopened here.
func EndedAfterPlanned(id string, row opsync.Entity, tasks []opsync.Entity, date string) bool {
	if !IsHabit(row) || opsync.IsNull(row["completed_at"]) {
		return false
	}
	rid := opsync.OccurrenceID(id, date)
	for _, t := range tasks {
		if t.String("id") == rid && !t.Deleted() && !opsync.IsNull(t["completed_at"]) && t.String("plan_goal_id") != "" {
			return row.Number("completed_at") >= t.Number("completed_at")
		}
	}
	return false
}

// planCurrent acts on the current occurrence: complete (done or tiny) or skip,
// moving the series, through the planner every writer shares (opsync.PlanActOn).
// plannedOpen is date when that day's check-in is open and on a goal's plan, else "": the
// series' current occurrence skips every day that has a record, so logging the day through
// it would write the first later day without one (goal-plan-check-ins).
func plannedOpen(id string, tasks []opsync.Entity, date string) string {
	rid := opsync.OccurrenceID(id, date)
	for _, t := range tasks {
		if t.String("id") == rid && !t.Deleted() && opsync.IsNull(t["completed_at"]) && t.String("plan_goal_id") != "" {
			return date
		}
	}
	return ""
}

// plannedLogged reports whether that day's check-in is on a goal's plan and already logged.
func plannedLogged(id string, tasks []opsync.Entity, date string) bool {
	rid := opsync.OccurrenceID(id, date)
	for _, t := range tasks {
		if t.String("id") == rid && !t.Deleted() && !opsync.IsNull(t["completed_at"]) && t.String("plan_goal_id") != "" {
			return true
		}
	}
	return false
}

// planCurrent acts on the series' current occurrence, or on `date` (an open planned check-in) when given.
func planCurrent(id string, row opsync.Entity, tasks []opsync.Entity, date, state, note string, now int64, today string) ([]Write, error) {
	kind := "complete"
	if state == LogSkipped || state == LogFailed {
		kind = "skip"
	}
	plan, err := opsync.PlanActOn(id, row, date, opsync.OccurrenceAction{Kind: kind, Failed: state == LogFailed}, tasks, now, today)
	if errors.Is(err, opsync.ErrNotRecurring) || errors.Is(err, opsync.ErrNotAnOccurrence) {
		return nil, ErrNotADay
	}
	if err != nil {
		return nil, err
	}
	if plan.EndSeries {
		return []Write{{ID: id, Patch: map[string]json.RawMessage{"completed_at": opsync.JSONOf(now)}}}, nil
	}
	var out []Write
	if plan.Record != nil {
		if state == LogTiny {
			plan.Record["tiny"] = json.RawMessage("true")
		}
		if note != "" {
			plan.Record["description"] = opsync.JSONOf(note)
		}
		out = append(out, Write{ID: plan.RecordID, Create: !plan.Existed, Patch: plan.Record})
	}
	if plan.Series != nil {
		out = append(out, Write{ID: id, Patch: plan.Series})
	}
	return out, nil
}
