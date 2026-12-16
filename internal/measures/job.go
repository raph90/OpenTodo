package measures

import (
	"context"
	"encoding/json"
	"log/slog"
	"sync"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/digest"
	"github.com/OpenTodoApp/opentodo/internal/filter"
	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// CatchUpDays is how far back a missed day is still recorded (D4).
const CatchUpDays = 7

// Service records the daily readings of automatic measures (D4): at each
// owner's day start, one reading per automatic measure, written by the server
// so no device needs to be open.
type Service struct {
	sync *opsync.Service
	now  func() time.Time
	zone func(ctx context.Context, uid string) *time.Location
	log  *slog.Logger

	// unreadable holds, per measure id, the owner's day on which Count refused it
	// (a deleted or encrypted view, an encrypted match): it waits for the next day
	// instead of being retried every pass (PR #78 review).
	mu         sync.Mutex
	unreadable map[string]string
}

func (s *Service) skipToday(o owner, m opsync.Entity) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.unreadable[m.String("id")] == o.today
}

func (s *Service) markUnreadable(o owner, m opsync.Entity) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.unreadable == nil {
		s.unreadable = map[string]string{}
	}
	s.unreadable[m.String("id")] = o.today
}

// New builds the service; now and log may be nil.
func New(syncSvc *opsync.Service, now func() time.Time, log *slog.Logger) *Service {
	if now == nil {
		now = time.Now
	}
	if log == nil {
		log = slog.Default()
	}
	return &Service{sync: syncSvc, now: now, log: log}
}

// SetUserZone installs the owner's time zone, the one reminders read; UTC without it.
func (s *Service) SetUserZone(f func(ctx context.Context, uid string) *time.Location) { s.zone = f }

// ReadingID is the id of an automatic measure's reading on a day: the same on
// every run and every server process, so recording is idempotent.
func ReadingID(measureID, date string) string { return ids.NameID("measure-auto", measureID+":"+date) }

type owner struct {
	uid      string
	loc      *time.Location
	dayStart int
	week     int
	today    string
	measures []opsync.Entity
}

func (s *Service) owners(ctx context.Context) ([]owner, error) {
	uids, err := s.sync.PersonalOwnersWith(ctx, "measure", "kind", json.RawMessage(`"automatic"`))
	if err != nil {
		return nil, err
	}
	now := s.now()
	var out []owner
	for _, uid := range uids {
		list, err := s.sync.List(ctx, uid, "measure", false)
		if err != nil {
			return nil, err
		}
		o := owner{uid: uid, loc: time.UTC}
		for _, m := range list {
			if m.String("kind") == KindAutomatic && !m.Deleted() {
				o.measures = append(o.measures, m)
			}
		}
		if len(o.measures) == 0 {
			continue
		}
		if s.zone != nil {
			if loc := s.zone(ctx, uid); loc != nil {
				o.loc = loc
			}
		}
		prefs, err := s.sync.Get(ctx, uid, "user_prefs", "me")
		if err != nil {
			return nil, err
		}
		o.dayStart = digest.DayStart(prefs.String("day_start"))
		o.week = digest.WeekStart(prefs.String("week_start"))
		o.today = habits.LogicalToday(now, o.loc, o.dayStart)
		out = append(out, o)
	}
	return out, nil
}

// missing is the days in the last CatchUpDays, from the measure's first day,
// that have no reading yet.
func (s *Service) missing(ctx context.Context, o owner, m opsync.Entity) ([]string, error) {
	first := habits.LogicalToday(time.UnixMilli(int64(m.Number("created_at"))), o.loc, o.dayStart)
	var out []string
	for i := CatchUpDays - 1; i >= 0; i-- {
		d := habits.AddDays(o.today, -i)
		if d < first {
			continue
		}
		e, err := s.sync.Get(ctx, o.uid, "goal_metric_entry", ReadingID(m.String("id"), d))
		if err != nil {
			return nil, err
		}
		if e == nil {
			out = append(out, d)
		}
	}
	return out, nil
}

// nextDayStart is when the owner's next logical day begins.
func nextDayStart(o owner) time.Time {
	d, _ := time.ParseInLocation(time.DateOnly, habits.AddDays(o.today, 1), o.loc)
	return d.Add(time.Duration(o.dayStart) * time.Minute)
}

// NextDue is now while an owner's today lacks a reading, else the next day start.
func (s *Service) NextDue(ctx context.Context) (time.Time, bool, error) {
	owners, err := s.owners(ctx)
	if err != nil || len(owners) == 0 {
		return time.Time{}, false, err
	}
	var next time.Time
	for _, o := range owners {
		for _, m := range o.measures {
			if s.skipToday(o, m) {
				continue
			}
			days, err := s.missing(ctx, o, m)
			if err != nil {
				return time.Time{}, false, err
			}
			if len(days) > 0 {
				return s.now(), true, nil
			}
		}
		if at := nextDayStart(o); next.IsZero() || at.Before(next) {
			next = at
		}
	}
	return next, true, nil
}

// Tick records every missing reading and answers how many it wrote. A missed
// day is counted as things stand now (D4).
func (s *Service) Tick(ctx context.Context) (int, error) {
	owners, err := s.owners(ctx)
	if err != nil {
		return 0, err
	}
	written := 0
	for _, o := range owners {
		n, err := s.record(ctx, o)
		if err != nil {
			if ctx.Err() != nil {
				return written, err
			}
			s.log.Warn("measures: record automatic readings", "user", o.uid, "err", err)
			continue
		}
		written += n
	}
	return written, nil
}

func (s *Service) record(ctx context.Context, o owner) (int, error) {
	var w *World
	var ops []opsync.Op
	ts := s.sync.ServerTS()
	nowMS := s.now().UnixMilli()
	n := 0
	for _, m := range o.measures {
		if s.skipToday(o, m) {
			continue
		}
		days, err := s.missing(ctx, o, m)
		if err != nil || len(days) == 0 {
			if err != nil {
				return n, err
			}
			continue
		}
		if w == nil {
			if w, err = s.world(ctx, o); err != nil {
				return n, err
			}
		}
		value, ok := w.Count(m)
		if !ok {
			s.markUnreadable(o, m)
			continue
		}
		for _, d := range days {
			id := ReadingID(m.String("id"), d)
			fields := map[string]any{"measure_id": m.String("id"), "date": d, "value": value, "mode": "", "created_at": nowMS, "deleted_at": nil}
			for f, v := range fields {
				ops = append(ops, opsync.Op{ID: ids.NameID("measure-auto-op", id+":"+f), Entity: "goal_metric_entry", EntityID: id,
					Field: f, Value: opsync.JSONOf(v), TS: ts, Device: opsync.MeasuresDevice})
			}
			n++
		}
	}
	// ApplyStrict takes at most maxBatchOps ops; a reading's ops stay together,
	// and each batch that lands is kept even if a later one fails (PR #78 review).
	if n == 0 {
		return 0, nil
	}
	per := len(ops) / n // every reading writes the same fields
	for len(ops) > 0 {
		end := min(len(ops), maxBatchOps/per*per)
		res, err := s.sync.ApplyStrict(ctx, o.uid, ops[:end])
		if err != nil {
			return 0, err
		}
		if res.Applied > 0 {
			s.sync.NotifyApplied(res, opsync.MeasuresDevice)
		}
		ops = ops[end:]
	}
	return n, nil
}

// maxBatchOps stays under ApplyStrict's limit of 1,000 ops a call.
const maxBatchOps = 900

// world reads what an owner's measures count.
func (s *Service) world(ctx context.Context, o owner) (*World, error) {
	w := &World{Me: o.uid, Today: o.today, Zone: o.loc, DayStart: o.dayStart, WeekStart: o.week, Now: s.now()}
	for entity, dst := range map[string]*[]opsync.Entity{"task": &w.Tasks, "project": &w.Projects, "label": &w.Labels,
		"section": &w.Sections, "field": &w.Fields, "view": &w.Views, "time_entry": &w.Entries, "habit_tally": &w.Tallies} {
		rows, err := s.sync.List(ctx, o.uid, entity, false)
		if err != nil {
			return nil, err
		}
		*dst = rows
	}
	// A saved view's field and assigned: terms read the owner's workspaces,
	// shared projects and their members, as a routine's filter does.
	workspaces, err := s.sync.Workspaces(ctx, o.uid)
	if err != nil {
		return nil, err
	}
	shared, err := s.sync.SharedProjects(ctx, o.uid)
	if err != nil {
		return nil, err
	}
	part := &opsync.Partition{Known: map[string]bool{}, Projects: map[string]opsync.PartitionProject{}, Tasks: map[string]opsync.PartitionTask{}}
	for _, ws := range workspaces {
		part.Known[ws.ID] = true
		if ws.Default {
			part.Default = ws.ID
		}
	}
	for _, p := range w.Projects {
		part.Projects[p.String("id")] = opsync.PartitionProject{WorkspaceID: p.String("workspace_id"), ParentID: p.String("parent_id")}
	}
	for _, t := range w.Tasks {
		part.Tasks[t.String("id")] = opsync.PartitionTask{WorkspaceID: t.String("workspace_id"), ProjectID: t.String("project_id"), ParentID: t.String("parent_id")}
	}
	w.FieldPlace = opsync.NewFieldPlace(part, workspaces, shared, o.uid)
	memberships, err := s.sync.Memberships(ctx, o.uid)
	if err != nil {
		return nil, err
	}
	seen := map[string]bool{}
	for _, m := range memberships {
		for _, p := range m.Members {
			if !seen[p.UserID] {
				seen[p.UserID] = true
				w.Members = append(w.Members, filter.Member{UserID: p.UserID, Name: p.Name, Email: p.Email})
			}
		}
	}
	return w, nil
}
