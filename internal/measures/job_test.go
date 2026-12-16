package measures

import (
	"context"
	"encoding/json"
	"maps"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/store/storetest"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

type jobEnv struct {
	t     *testing.T
	sync  *opsync.Service
	svc   *Service
	clock time.Time
	ts    int64
}

func newJobEnv(t *testing.T) *jobEnv {
	t.Helper()
	db, err := storetest.OpenDir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	for _, u := range []string{"u1", "u2"} {
		if _, err := db.Exec(`INSERT INTO users(id,email,password_hash,role,created_at) VALUES(?,?,?,?,1)`, u, u+"@example.com", "h", "member"); err != nil {
			t.Fatal(err)
		}
	}
	e := &jobEnv{t: t, sync: opsync.NewService(db), clock: time.Date(2026, 12, 15, 10, 0, 0, 0, time.UTC), ts: time.Now().UnixMilli() - 600_000}
	e.svc = New(e.sync, func() time.Time { return e.clock }, nil)
	return e
}

func (e *jobEnv) put(uid, entity, id string, fields map[string]any) {
	e.t.Helper()
	var ops []opsync.Op
	for k, v := range fields {
		raw, _ := json.Marshal(v)
		e.ts++
		ops = append(ops, opsync.Op{ID: ids.New(), Entity: entity, EntityID: id, Field: k, Value: raw, TS: e.ts, Device: "dev"})
	}
	if _, err := e.sync.ApplyStrict(context.Background(), uid, ops); err != nil {
		e.t.Fatal(err)
	}
}

func (e *jobEnv) task(uid, id string, extra map[string]any) {
	f := map[string]any{"title": id, "project_id": nil, "priority": 4, "labels": []string{}, "created_at": e.clock.UnixMilli()}
	maps.Copy(f, extra)
	e.put(uid, "task", id, f)
}

func (e *jobEnv) measure(uid, id string, extra map[string]any) {
	f := map[string]any{"title": id, "kind": KindAutomatic, "created_at": e.clock.UnixMilli()}
	maps.Copy(f, extra)
	e.put(uid, "measure", id, f)
}

func (e *jobEnv) tick() int {
	e.t.Helper()
	n, err := e.svc.Tick(context.Background())
	if err != nil {
		e.t.Fatal(err)
	}
	return n
}

// reading is the value recorded for a measure on a day, or nil.
func (e *jobEnv) reading(uid, measureID, date string) *float64 {
	e.t.Helper()
	r, err := e.sync.Get(context.Background(), uid, "goal_metric_entry", ReadingID(measureID, date))
	if err != nil {
		e.t.Fatal(err)
	}
	if r == nil {
		return nil
	}
	v := r.Number("value")
	return &v
}

func (e *jobEnv) want(uid, measureID, date string, want float64) {
	e.t.Helper()
	got := e.reading(uid, measureID, date)
	if got == nil || *got != want {
		if got != nil {
			e.t.Fatalf("%s on %s: got %v, want %v", measureID, date, *got, want)
		}
		e.t.Fatalf("%s on %s: no reading, want %v", measureID, date, want)
	}
}

func day(d string) map[string]string { return map[string]string{"date": d} }

func TestOneReadingADayAndIdempotent(t *testing.T) {
	e := newJobEnv(t)
	e.measure("u1", "inbox", map[string]any{"auto_source": SourceInbox})
	e.task("u1", "a", nil)
	e.task("u1", "b", nil)
	e.task("u1", "placed", map[string]any{"due": day("2026-12-20")})
	if at, ok, err := e.svc.NextDue(context.Background()); err != nil || !ok || at.After(e.clock) {
		t.Fatalf("a new measure is due now: %v %v %v", at, ok, err)
	}
	if n := e.tick(); n != 1 {
		t.Fatalf("wrote %d, want 1", n)
	}
	e.want("u1", "inbox", "2026-12-15", 2)
	// No back-fill: nothing before the day it was made.
	if e.reading("u1", "inbox", "2026-12-14") != nil {
		t.Fatal("back-filled a day before the measure")
	}
	if n := e.tick(); n != 0 {
		t.Fatalf("a rerun wrote %d", n)
	}
	at, ok, _ := e.svc.NextDue(context.Background())
	if !ok || !at.Equal(time.Date(2026, 12, 16, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("next due %v, want the next day start", at)
	}
}

func TestMissedDaysAreRecorded(t *testing.T) {
	e := newJobEnv(t)
	e.measure("u1", "open", map[string]any{"auto_source": SourceOpen, "auto_scope_kind": ScopeAll})
	e.task("u1", "a", nil)
	e.tick()
	// Three days down: the next run records each, counted as things stand then.
	e.clock = e.clock.AddDate(0, 0, 3)
	e.task("u1", "b", nil)
	if n := e.tick(); n != 3 {
		t.Fatalf("wrote %d, want 3", n)
	}
	for _, d := range []string{"2026-12-16", "2026-12-17", "2026-12-18"} {
		e.want("u1", "open", d, 2)
	}
	e.want("u1", "open", "2026-12-15", 1)
}

func TestOverdueInALabel(t *testing.T) {
	e := newJobEnv(t)
	e.put("u1", "label", "admin", map[string]any{"name": "admin"})
	e.measure("u1", "od", map[string]any{"auto_source": SourceOverdue, "auto_scope_kind": ScopeLabel, "auto_scope_id": "admin"})
	for _, id := range []string{"a", "b", "c", "d"} {
		e.task("u1", id, map[string]any{"labels": []string{"admin"}, "due": day("2026-12-10")})
	}
	e.task("u1", "today", map[string]any{"labels": []string{"admin"}, "due": day("2026-12-15")})
	e.task("u1", "other", map[string]any{"due": day("2026-12-01")})
	e.task("u1", "done", map[string]any{"labels": []string{"admin"}, "due": day("2026-12-01"), "completed_at": e.clock.UnixMilli()})
	e.tick()
	e.want("u1", "od", "2026-12-15", 4)
}

func TestShareInASavedView(t *testing.T) {
	e := newJobEnv(t)
	e.put("u1", "view", "p1", map[string]any{"name": "P1", "query": "p1"})
	e.measure("u1", "share", map[string]any{"auto_source": SourceShare7, "auto_scope_kind": ScopeView, "auto_scope_id": "p1"})
	done := e.clock.Add(-24 * time.Hour).UnixMilli()
	for i := range 20 {
		p := 4
		if i < 8 {
			p = 1
		}
		e.task("u1", "t"+string(rune('a'+i)), map[string]any{"priority": p, "completed_at": done})
	}
	// Completed before the week: not counted.
	e.task("u1", "old", map[string]any{"priority": 1, "completed_at": e.clock.AddDate(0, 0, -10).UnixMilli()})
	e.tick()
	e.want("u1", "share", "2026-12-15", 40)
}

func TestDaysSinceAPerson(t *testing.T) {
	e := newJobEnv(t)
	e.task("u1", "call", map[string]any{"habit": true, "recurrence": "every day", "due": day("2026-12-15")})
	rec := func(date, note string) {
		e.task("u1", opsync.OccurrenceID("call", date), map[string]any{"series_id": "call", "due": day(date), "completed_at": 100, "description": note})
	}
	rec("2026-11-11", "Tom, long chat")
	rec("2026-12-01", "Anna")
	e.measure("u1", "tom", map[string]any{"auto_source": SourceSince, "auto_target_id": "call", "auto_match": "tom"})
	e.tick()
	e.want("u1", "tom", "2026-12-15", 34)
}

func TestOnlyTheOwnersTasksCount(t *testing.T) {
	e := newJobEnv(t)
	e.measure("u1", "open", map[string]any{"auto_source": SourceOpen, "auto_scope_kind": ScopeAll})
	e.task("u1", "mine", nil)
	e.task("u2", "theirs", nil)
	e.tick()
	e.want("u1", "open", "2026-12-15", 1)
	// u2 has no automatic measure: nothing recorded for them.
	if e.reading("u2", "open", "2026-12-15") != nil {
		t.Fatal("recorded for another account")
	}
}

func TestMinutesTracked(t *testing.T) {
	e := newJobEnv(t)
	e.put("u1", "project", "work", map[string]any{"name": "Work"})
	e.task("u1", "w", map[string]any{"project_id": "work"})
	e.task("u1", "home", nil)
	start := e.clock.Add(-3 * time.Hour).UnixMilli()
	e.put("u1", "time_entry", "te1", map[string]any{"task_id": "w", "user_id": "u1", "started_at": start, "ended_at": start + 90*60_000})
	e.put("u1", "time_entry", "te2", map[string]any{"task_id": "home", "user_id": "u1", "started_at": start, "ended_at": start + 30*60_000})
	e.measure("u1", "mins", map[string]any{"auto_source": SourceMinutes7, "auto_scope_kind": ScopeProject, "auto_scope_id": "work"})
	e.tick()
	e.want("u1", "mins", "2026-12-15", 90)
}

// A day logged short of an amount habit's target leaves a tally and no
// record: days since still counts from it (D4; PR #78 review).
func TestDaysSinceAPartialAmount(t *testing.T) {
	e := newJobEnv(t)
	e.task("u1", "read", map[string]any{"habit": true, "recurrence": "every day", "due": day("2026-12-15"), "habit_amount": 30})
	e.put("u1", "habit_tally", "tally-1", map[string]any{"series_id": "read", "date": "2026-12-12", "device": "dev", "count": 10, "created_at": 1})
	e.measure("u1", "since-read", map[string]any{"auto_source": SourceSince, "auto_target_id": "read"})
	e.tick()
	e.want("u1", "since-read", "2026-12-15", 3)
}

// activities 4.4: Days since Takeaway counts from the last day with a total.
func TestDaysSinceAnActivity(t *testing.T) {
	e := newJobEnv(t)
	e.task("u1", "takeaway", map[string]any{"habit": true, "habit_activity": true, "habit_step": 1})
	e.put("u1", "habit_tally", "t1", map[string]any{"series_id": "takeaway", "date": "2026-12-02", "device": "phone", "count": 2, "created_at": 1})
	e.put("u1", "habit_tally", "t2", map[string]any{"series_id": "takeaway", "date": "2026-12-09", "device": "laptop", "count": 0.5, "created_at": 1})
	e.measure("u1", "since-takeaway", map[string]any{"auto_source": SourceSince, "auto_target_id": "takeaway"})
	e.tick()
	e.want("u1", "since-takeaway", "2026-12-15", 6)
}

// A measure Count refuses (its saved view is gone) waits for the next day
// instead of keeping the job due every pass (PR #78 review).
func TestAnUnreadableMeasureWaitsForTheNextDay(t *testing.T) {
	e := newJobEnv(t)
	e.measure("u1", "gone", map[string]any{"auto_source": SourceOpen, "auto_scope_kind": ScopeView, "auto_scope_id": "no-such-view"})
	e.tick()
	at, ok, err := e.svc.NextDue(context.Background())
	if err != nil || !ok {
		t.Fatal(ok, err)
	}
	if !at.After(e.clock) {
		t.Fatalf("due again at %v, the same moment", at)
	}
}

// Thirty measures catching up seven days write 1,260 ops: more than one
// ApplyStrict call takes, so they go in batches and every reading lands.
func TestACatchUpLargerThanOneBatch(t *testing.T) {
	e := newJobEnv(t)
	created := e.clock.AddDate(0, 0, -10).UnixMilli()
	for i := range 30 {
		e.measure("u1", "m"+string(rune('a'+i%26))+string(rune('a'+i/26)), map[string]any{"auto_source": SourceOpen, "auto_scope_kind": ScopeAll, "created_at": created})
	}
	if n := e.tick(); n != 30*7 {
		t.Fatalf("wrote %d readings, want %d", n, 30*7)
	}
	e.want("u1", "mda", "2026-12-09", 0)
	e.want("u1", "mdb", "2026-12-15", 0)
}

// After a split, the kept days of the earlier piece are the habit's past:
// days since reads them, note match included (PR #78 review).
func TestDaysSinceAcrossASplit(t *testing.T) {
	e := newJobEnv(t)
	e.task("u1", "call", map[string]any{"habit": true, "recurrence": "every day", "due": day("2026-12-09")})
	e.task("u1", opsync.OccurrenceID("call", "2026-12-01"), map[string]any{"series_id": "call", "due": day("2026-12-01"), "completed_at": 100, "description": "Tom"})
	piece := opsync.PieceID("call", "2026-12-10")
	e.task("u1", piece, map[string]any{"habit": true, "recurrence": "every day", "due": day("2026-12-15"),
		"split_from": map[string]string{"series": "call", "date": "2026-12-10"}})
	e.measure("u1", "tom", map[string]any{"auto_source": SourceSince, "auto_target_id": piece, "auto_match": "tom"})
	e.tick()
	e.want("u1", "tom", "2026-12-15", 14)
}

// A saved view naming a person by assigned: counts their tasks: the job gives
// the filter the members of the owner's shared projects (PR #78 review).
func TestOpenInASavedViewOfAnAssignee(t *testing.T) {
	e := newJobEnv(t)
	e.put("u1", "project", "team", map[string]any{"name": "Team"})
	if _, err := e.sync.AddMember(context.Background(), "u1", "team", "u2", opsync.RoleEditor); err != nil {
		t.Fatal(err)
	}
	e.task("u1", "a", map[string]any{"project_id": "team", "assignee_id": "u2"})
	e.task("u1", "b", map[string]any{"project_id": "team", "assignee_id": "u2"})
	e.task("u1", "c", map[string]any{"project_id": "team"})
	e.put("u1", "view", "theirs", map[string]any{"name": "Theirs", "query": "assigned:u2@example.com"})
	e.measure("u1", "open", map[string]any{"auto_source": SourceOpen, "auto_scope_kind": ScopeView, "auto_scope_id": "theirs"})
	e.tick()
	e.want("u1", "open", "2026-12-15", 2)
}
