package measures

import (
	"encoding/json"
	"slices"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/filter"
	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/inbox"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/timetrack"
)

// Automatic sources and scopes (D4).
const (
	SourceInbox    = "inbox"
	SourceOverdue  = "overdue"
	SourceOpen     = "open"
	SourceDone7    = "done7"
	SourceShare7   = "share7"
	SourceMinutes7 = "minutes7"
	SourceSince    = "since"

	ScopeAll     = "all"
	ScopeProject = "project"
	ScopeLabel   = "label"
	ScopeView    = "view"
)

// Sources lists the automatic sources; Scopes the scopes.
var (
	Sources = []string{SourceInbox, SourceOverdue, SourceOpen, SourceDone7, SourceShare7, SourceMinutes7, SourceSince}
	Scopes  = []string{ScopeAll, ScopeProject, ScopeLabel, ScopeView}
)

// AutoFormat is the format an automatic source's readings show in.
func AutoFormat(source string) string {
	switch source {
	case SourceShare7:
		return FormatPercent
	case SourceMinutes7:
		return FormatDuration
	}
	return FormatNumber
}

// World is what an owner's automatic measures count, read once per pass: the
// rows they can see, their logical today and where an instant falls on a day.
type World struct {
	Me        string
	Today     string
	Zone      *time.Location
	DayStart  int
	WeekStart int
	Now       time.Time
	Tasks     []opsync.Entity
	Projects  []opsync.Entity
	Labels    []opsync.Entity
	Sections  []opsync.Entity
	Fields    []opsync.Entity
	Views     []opsync.Entity
	Entries   []opsync.Entity // time entries
	Tallies   []opsync.Entity
	// FieldPlace and Members are what a saved view's field and assigned:
	// terms read (PR #78 review); without them such views match nothing.
	FieldPlace filter.FieldPlace
	Members    []filter.Member
}

func (w *World) dayOf(ms float64) string {
	return habits.LogicalToday(time.UnixMilli(int64(ms)), w.Zone, w.DayStart)
}

func dueDateOf(t opsync.Entity) string {
	var d struct {
		Date string `json:"date"`
	}
	if raw, ok := t["due"]; !ok || opsync.IsNull(raw) || json.Unmarshal(raw, &d) != nil {
		return ""
	}
	return d.Date
}

func open(t opsync.Entity) bool { return !t.Deleted() && t.Number("completed_at") == 0 }

// work is a task that counts: not a habit series nor any occurrence record.
func work(t opsync.Entity) bool {
	return !t.Deleted() && !t.Bool("habit") && t.String("series_id") == ""
}

// scope is the predicate of a measure's scope; ok is false when it cannot be
// read (a view that is gone, or whose filter is end-to-end encrypted).
func (w *World) scope(kind, id string, anyState bool) (func(opsync.Entity) bool, bool) {
	switch kind {
	case "", ScopeAll:
		return func(opsync.Entity) bool { return true }, true
	case ScopeProject:
		in := map[string]bool{id: true}
		for grew := true; grew; {
			grew = false
			for _, p := range w.Projects {
				if pid := p.String("id"); !in[pid] && in[p.String("parent_id")] {
					in[pid], grew = true, true
				}
			}
		}
		return func(t opsync.Entity) bool { return in[t.String("project_id")] }, true
	case ScopeLabel:
		return func(t opsync.Entity) bool {
			var labels []string
			_ = json.Unmarshal(t["labels"], &labels)
			return slices.Contains(labels, id)
		}, true
	case ScopeView:
		for _, v := range w.Views {
			if v.String("id") != id || v.Deleted() {
				continue
			}
			q := v.String("query")
			if q == "" || e2ee.IsCiphertext(q) {
				return nil, false
			}
			if anyState {
				// A view that names no state lists open tasks; done and tracked
				// sources count its completed tasks too.
				q = "(" + q + ") & (open | completed)"
			}
			pred, _, err := filter.Evaluate(q, w.filterContext())
			if err != nil {
				return nil, false
			}
			return func(t opsync.Entity) bool { return pred(t) }, true
		}
	}
	return nil, false
}

func (w *World) filterContext() filter.Context {
	c := filter.Context{Today: w.Today, WeekStart: w.WeekStart, Zone: w.Zone, DayStart: w.DayStart, Me: w.Me, FieldPlace: w.FieldPlace, Members: w.Members}
	rows := func(es []opsync.Entity) []filter.Row {
		out := make([]filter.Row, 0, len(es))
		for _, e := range es {
			out = append(out, e)
		}
		return out
	}
	c.Tasks, c.Projects, c.Labels, c.Sections, c.Fields = rows(w.Tasks), rows(w.Projects), rows(w.Labels), rows(w.Sections), rows(w.Fields)
	entries := make([]timetrack.Entry, 0, len(w.Entries))
	for _, r := range w.Entries {
		entries = append(entries, timetrack.FromRow(r))
	}
	c.Tracked = timetrack.TotalsByTask(entries, w.Now.UnixMilli(), nil)
	return c
}

func (w *World) inboxRule() func(opsync.Entity) bool {
	byID := make(map[string]opsync.Entity, len(w.Tasks))
	for _, t := range w.Tasks {
		byID[t.String("id")] = t
	}
	of := func(t opsync.Entity) inbox.Task {
		return inbox.Task{ProjectID: t.String("project_id"), HasDue: dueDateOf(t) != "", Start: t.String("start"),
			Completed: t.Number("completed_at") != 0, Deleted: t.Deleted(), ParentID: t.String("parent_id"), Sector: t.String("sector"),
			Activity: habits.IsActivity(t)}
	}
	parentOf := func(id string) (inbox.Task, bool) {
		p, ok := byID[id]
		if !ok {
			return inbox.Task{}, false
		}
		return of(p), true
	}
	return func(t opsync.Entity) bool { return inbox.IsTask(of(t), parentOf) }
}

// doneInWeek reports a task completed in the 7 days ending today.
func (w *World) doneInWeek(t opsync.Entity) bool {
	at := t.Number("completed_at")
	if at == 0 || t.Deleted() || t.Bool("skipped") {
		return false
	}
	d := w.dayOf(at)
	return d <= w.Today && d >= habits.AddDays(w.Today, -6)
}

// Count is an automatic measure's reading now; ok is false when its scope or
// target cannot be read (no reading is recorded then).
func (w *World) Count(m opsync.Entity) (float64, bool) {
	source := m.String("auto_source")
	if source == SourceSince {
		return w.since(m)
	}
	if source == SourceInbox {
		in := w.inboxRule()
		n := 0
		for _, t := range w.Tasks {
			if work(t) && in(t) {
				n++
			}
		}
		return float64(n), true
	}
	anyState := source == SourceDone7 || source == SourceShare7 || source == SourceMinutes7
	inScope, ok := w.scope(m.String("auto_scope_kind"), m.String("auto_scope_id"), anyState)
	if !ok {
		return 0, false
	}
	n, all := 0, 0
	switch source {
	case SourceOverdue:
		for _, t := range w.Tasks {
			if work(t) && open(t) && inScope(t) {
				if d := dueDateOf(t); d != "" && d < w.Today {
					n++
				}
			}
		}
	case SourceOpen:
		for _, t := range w.Tasks {
			if work(t) && open(t) && inScope(t) {
				n++
			}
		}
	case SourceDone7, SourceShare7:
		for _, t := range w.Tasks {
			if t.Bool("habit") || !w.doneInWeek(t) {
				continue
			}
			all++
			if inScope(t) {
				n++
			}
		}
		if source == SourceShare7 {
			if all == 0 {
				return 0, true
			}
			return float64(n) / float64(all) * 100, true
		}
	case SourceMinutes7:
		byID := make(map[string]opsync.Entity, len(w.Tasks))
		for _, t := range w.Tasks {
			byID[t.String("id")] = t
		}
		from := habits.AddDays(w.Today, -6)
		total := 0
		for _, r := range w.Entries {
			e := timetrack.FromRow(r)
			if !e.Live() {
				continue
			}
			if d := w.dayOf(float64(e.StartedAt)); d < from || d > w.Today {
				continue
			}
			if t, ok := byID[e.TaskID]; ok && inScope(t) {
				total += timetrack.MinutesOf(e, w.Now.UnixMilli())
			}
		}
		return float64(total), true
	default:
		return 0, false
	}
	return float64(n), true
}

// since counts the days from the target habit's latest kept day (whose note
// holds auto_match, when set), or from the measure's creation when there is none.
func (w *World) since(m opsync.Entity) (float64, bool) {
	target := m.String("auto_target_id")
	if target == "" {
		return 0, false
	}
	match := strings.ToLower(strings.TrimSpace(m.String("auto_match")))
	if e2ee.IsCiphertext(m.String("auto_match")) {
		return 0, false
	}
	// Every piece of the habit's lineage counts, for records and tallies alike:
	// after a split or resume, the kept days of the earlier pieces are its past.
	lineage := map[string]bool{target: true}
	for _, t := range w.Tasks {
		if t.String("id") == target {
			for _, p := range opsync.Lineage(target, t, w.Tasks) {
				lineage[p.ID] = true
			}
		}
	}
	last := ""
	for _, t := range w.Tasks {
		if t.Deleted() || !lineage[t.String("series_id")] || !opsync.IsRecordOf(t.String("series_id"), t) || t.Number("completed_at") == 0 || t.Bool("skipped") {
			continue
		}
		if match != "" && !strings.Contains(strings.ToLower(t.String("description")), match) {
			continue
		}
		if d := opsync.RecordDate(t); d <= w.Today && d > last {
			last = d
		}
	}
	// A day logged short of its amount has a tally and no record (D4); a tally
	// carries no note, so only a measure without auto_match reads it.
	if match == "" {
		for d, v := range habits.AmountsOf(lineage, w.Tallies) {
			if v > 0 && d <= w.Today && d > last {
				last = d
			}
		}
	}
	if last == "" {
		last = w.dayOf(m.Number("created_at"))
	}
	return float64(daysBetween(last, w.Today)), true
}

func daysBetween(from, to string) int {
	a, err1 := time.Parse(time.DateOnly, from)
	b, err2 := time.Parse(time.DateOnly, to)
	if err1 != nil || err2 != nil || b.Before(a) {
		return 0
	}
	return int(b.Sub(a).Hours() / 24)
}

// CheckAuto checks a measure's automatic configuration as a whole (kind,
// source, scope and their ids), as REST and create_measure write it. It
// answers the field at fault and why; "" when it is complete. An empty scope
// counts as all.
func CheckAuto(kind, source, scope, scopeID, target string) (field, why string) {
	switch {
	case kind == KindAutomatic && source == "":
		return "auto_source", "an automatic measure needs its source"
	case kind != KindAutomatic && source != "":
		return "auto_source", "only an automatic measure has a source"
	case source == SourceSince && target == "":
		return "auto_target_id", "since needs the habit to count from"
	case source != "" && scope != "" && scope != ScopeAll && scopeID == "":
		return "auto_scope_id", "a " + scope + " scope needs its id"
	}
	return "", ""
}
