package sync

import "testing"

// instanceOps builds the ops of one instance record of a habit day (habit-times D2).
func (f *sharingFixture) instanceOps(id, series, date, at, outcome string) []Op {
	return []Op{
		f.op("habit_instance", id, "series_id", `"`+series+`"`),
		f.op("habit_instance", id, "date", `"`+date+`"`),
		f.op("habit_instance", id, "time", `"`+at+`"`),
		f.op("habit_instance", id, "outcome", `"`+outcome+`"`),
		f.op("habit_instance", id, "created_at", `1`),
	}
}

// An instance lives in its habit's scope like a tally; its series, date and time never
// change; a viewer may not write one; it goes with a purged habit; it is never a task.
func TestHabitInstances(t *testing.T) {
	t.Parallel()
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	f.add("alice", "carol", RoleViewer)
	if res := f.apply("bob", "B", f.instanceOps("i1", "t1", "2026-11-14", "09:00", "done")...); len(res.Rejected) != 0 {
		t.Fatalf("B rejected: %v", res.Rejected)
	}
	// Two devices write the same instance id: both land, one row.
	if res := f.apply("alice", "A", f.instanceOps("i1", "t1", "2026-11-14", "09:00", "done")...); len(res.Rejected) != 0 {
		t.Fatalf("A rejected: %v", res.Rejected)
	}
	list, err := f.s.List(f.ctx, "carol", "habit_instance", false)
	if err != nil || len(list) != 1 {
		t.Fatalf("carol reads %v, %v", list, err)
	}
	if res := f.apply("carol", "C", f.instanceOps("i2", "t1", "2026-11-14", "13:00", "done")...); res.Applied != 0 || len(res.Rejected) == 0 || res.Rejected[0].Reason != ReasonForbidden {
		t.Fatalf("viewer instance = %+v", res)
	}
	if res := f.apply("bob", "B", f.op("habit_instance", "i1", "time", `"10:00"`), f.op("habit_instance", "i1", "date", `"2026-11-15"`)); len(res.Rejected) != 2 {
		t.Fatalf("re-keyed instance = %+v", res)
	}
	if res := f.apply("bob", "B", f.op("habit_instance", "i1", "moved_to", `"16:30"`), f.op("habit_instance", "i1", "outcome", `"open"`)); len(res.Rejected) != 0 {
		t.Fatalf("move = %+v", res)
	}
	if tasks, _ := f.s.List(f.ctx, "alice", "task", false); len(tasks) != 3 { // the fixture holds inbox, t1 and t2
		t.Fatalf("an instance became a task: %v", tasks)
	}
	f.apply("alice", "A", f.op("task", "t1", "deleted_at", `9000`))
	if _, err := f.s.Purge(f.ctx, "alice", "task", []string{"t1"}); err != nil {
		t.Fatal(err)
	}
	if left, _ := f.s.List(f.ctx, "alice", "habit_instance", true); len(left) != 0 {
		t.Fatalf("instances left: %v", left)
	}
}

// habit_times is a plain task field, merged as a whole list.
func TestHabitTimesField(t *testing.T) {
	t.Parallel()
	f := newSharing(t)
	if res := f.apply("alice", "A", f.op("task", "t1", "habit_times", `["09:00","13:00","18:00"]`)); len(res.Rejected) != 0 {
		t.Fatalf("habit_times rejected: %v", res.Rejected)
	}
	got, _ := f.s.Get(f.ctx, "alice", "task", "t1")
	if string(got["habit_times"]) != `["09:00","13:00","18:00"]` {
		t.Fatalf("habit_times = %s", got["habit_times"])
	}
}
