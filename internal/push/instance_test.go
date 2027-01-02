package push

import (
	"context"
	"maps"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// A habit time's reminder stays quiet for an instance that is done, skipped or moved that
// day (habit-times D5); the n-th time's reminder id is NameID("habit-reminder", task:n).
func TestInstanceReminderQuiet(t *testing.T) {
	const date = "2026-11-26"
	cases := []struct {
		name   string
		times  []string
		rec    map[string]any // the 13:00 instance record, nil for none
		remind string         // reminder name: "task" for the first time, else "task:1"
		at     string         // the record's time, "" for the last of times
		fires  bool
	}{
		{"no record", []string{"09:00", "13:00"}, nil, "h:1", "", true},
		{"done", []string{"09:00", "13:00"}, map[string]any{"outcome": "done"}, "h:1", "", false},
		{"tiny", []string{"09:00", "13:00"}, map[string]any{"outcome": "tiny"}, "h:1", "", false},
		{"skipped", []string{"09:00", "13:00"}, map[string]any{"outcome": "skipped"}, "h:1", "", false},
		{"moved", []string{"09:00", "13:00"}, map[string]any{"outcome": "open", "moved_to": "16:30"}, "h:1", "", false},
		{"open", []string{"09:00", "13:00"}, map[string]any{"outcome": "open"}, "h:1", "", true},
		{"deleted record", []string{"09:00", "13:00"}, map[string]any{"outcome": "done", "deleted_at": 1}, "h:1", "", true},
		{"first time's reminder, done", []string{"09:00", "13:00"}, map[string]any{"outcome": "done"}, "h", "09:00", false},
		{"unsorted times", []string{"18:00", "09:00"}, map[string]any{"outcome": "done"}, "h", "09:00", false},
		{"unsorted times, other instance open", []string{"18:00", "09:00"}, map[string]any{"outcome": "done"}, "h:1", "09:00", true},
		{"duplicate times are one time", []string{"09:00", "09:00"}, map[string]any{"outcome": "done"}, "h", "09:00", true},
		{"invalid times dropped", []string{"9:00", "09:00", "25:00"}, map[string]any{"outcome": "done"}, "h", "09:00", true},
		{"one time", []string{"13:00"}, map[string]any{"outcome": "done"}, "h", "", true},
		// A record at a time a Times edit removed stands in for the nearest free set time, as on the web (#42 C6).
		{"stand-in quiets its nearest time", []string{"09:00", "14:00"}, map[string]any{"outcome": "done"}, "h:1", "13:00", false},
		{"stand-in leaves the farther time", []string{"09:00", "14:00"}, map[string]any{"outcome": "done"}, "h", "13:00", true},
		{"open stand-in fires", []string{"09:00", "14:00"}, map[string]any{"outcome": "open"}, "h:1", "13:00", true},
		// Every time removed in the form writes habit_times as [] (no times): nothing is quiet.
		{"empty times", []string{}, map[string]any{"outcome": "done"}, "h", "13:00", true},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			e := newTestEnv(t)
			s := e.service()
			*e.clock = time.Date(2026, 11, 26, 14, 0, 0, 0, time.UTC)
			at := time.Date(2026, 11, 26, 13, 0, 0, 0, time.UTC).UnixMilli()
			// The reminder of the first time (id "h") is that of "13:00" only when it is the sole time.
			time13 := c.at
			if time13 == "" {
				time13 = c.times[len(c.times)-1]
			}
			e.apply(t, "u1", map[string]map[string]any{
				"task:h": {"title": "Stretch", "habit": true, "habit_times": c.times, "completed_at": nil, "deleted_at": nil},
			})
			if c.rec != nil {
				rec := map[string]any{"series_id": "h", "date": date, "time": time13, "created_at": 1}
				maps.Copy(rec, c.rec)
				e.apply(t, "u1", map[string]map[string]any{"habit_instance:" + ids.NameID("habit-instance", "h:"+date+":"+time13): rec})
			}
			rid := ids.NameID("habit-reminder", c.remind)
			e.apply(t, "u1", map[string]map[string]any{
				"reminder:" + rid: {"task_id": "h", "kind": "relative", "fire_at": at, "delivered_at": nil, "dismissed_at": nil, "deleted_at": nil},
			})
			got, err := s.dueReminders(context.Background(), e.clock.UnixMilli())
			if err != nil {
				t.Fatal(err)
			}
			if fired := len(got) == 1; fired != c.fires {
				t.Fatalf("fires = %v, want %v (%+v)", fired, c.fires, got)
			}
		})
	}
}

func TestZonedHabitRollback(t *testing.T) {
	loc, err := time.LoadLocation("America/New_York")
	if err != nil {
		t.Fatal(err)
	}
	e := newTestEnv(t)
	s := e.service()
	s.SetUserZone(func(context.Context, string) *time.Location { return loc })
	*e.clock = time.UnixMilli(utc("2026-11-01 06:45"))
	e.apply(t, "u1", map[string]map[string]any{
		"user_prefs:me": {"day_start": "02:00"},
		"task:h":        {"title": "Read", "habit": true, "recurrence": "every sunday", "due": map[string]string{"date": "2026-11-08", "time": "06:30", "tz": "UTC"}},
		"task:" + ids.NameID("occurrence", "h:2026-11-01"): {"series_id": "h", "completed_at": 1},
		"reminder:once": {"task_id": "h", "kind": "absolute", "fire_at": e.clock.UnixMilli()},
	})
	if got, err := s.dueReminders(context.Background(), e.clock.UnixMilli()); err != nil || len(got) != 0 {
		t.Fatalf("Sunday completion missed during rollback: %v, %v", got, err)
	}
}

func TestZonedHabitReminderDay(t *testing.T) {
	e := newTestEnv(t)
	s := e.service()
	s.SetUserZone(func(context.Context, string) *time.Location { return time.FixedZone("west", -4*3600) })
	*e.clock = time.UnixMilli(utc("2026-10-15 02:00"))
	e.apply(t, "u1", map[string]map[string]any{
		"task:h": {"title": "Read", "habit": true, "recurrence": "every day", "due": map[string]string{"date": "2026-10-16", "time": "01:00", "tz": "UTC"}},
		"task:" + ids.NameID("occurrence", "h:2026-10-15"): {"series_id": "h", "completed_at": 1},
		"reminder:once": {"task_id": "h", "kind": "absolute", "fire_at": e.clock.UnixMilli()},
	})
	if got, err := s.dueReminders(context.Background(), e.clock.UnixMilli()); err != nil || len(got) != 0 {
		t.Fatalf("completed zoned day still fires: %v, %v", got, err)
	}
}

func TestHabitDayQuietsRepeatsAndOneOffs(t *testing.T) {
	for _, c := range []struct {
		name string
		day  map[string]any
		want int
	}{
		{"done", map[string]any{"completed_at": 1}, 0},
		{"failed", map[string]any{"completed_at": 1, "failed": true}, 0},
		{"reopened", map[string]any{"completed_at": nil, "skipped": true}, 2},
		{"deleted", map[string]any{"completed_at": 1, "deleted_at": 2}, 2},
	} {
		t.Run(c.name, func(t *testing.T) {
			e := newTestEnv(t)
			s := e.service()
			s.SetUserZone(func(context.Context, string) *time.Location { return time.FixedZone("east", 2*3600) })
			*e.clock = time.UnixMilli(utc("2026-11-27 00:30"))
			fire := utc("2026-11-26 00:30")
			c.day["series_id"] = "h"
			e.apply(t, "u1", map[string]map[string]any{
				"user_prefs:me": {"day_start": "03:00"},
				"task:h":        {"title": "Read", "habit": true, "recurrence": "every day", "due": map[string]string{"date": "2026-11-26", "time": "02:30"}},
				"task:" + ids.NameID("occurrence", "h:2026-11-26"): c.day,
				"reminder:daily": {"task_id": "h", "kind": "relative", "offset_minutes": 0, "fire_at": fire, "delivered_at": fire},
				"reminder:once":  {"task_id": "h", "kind": "absolute", "fire_at": e.clock.UnixMilli()},
			})
			got, err := s.dueReminders(context.Background(), e.clock.UnixMilli())
			if err != nil || len(got) != c.want {
				t.Fatalf("want %d reminders, got %v, err %v", c.want, got, err)
			}
			*e.clock = e.clock.AddDate(0, 0, 1)
			got, err = s.dueRepeats(context.Background(), e.clock.UnixMilli(), map[string]bool{})
			if err != nil || len(got) != 1 || got[0].FireAt != e.clock.UnixMilli() {
				t.Fatalf("want tomorrow's repeat, got %v, err %v", got, err)
			}
		})
	}
}

func TestSkippedDayQuietsOnlyThatDaysReminders(t *testing.T) {
	e := newTestEnv(t)
	s := e.service()
	*e.clock = time.Date(2026, 11, 26, 14, 0, 0, 0, time.UTC)
	e.apply(t, "u1", map[string]map[string]any{
		"task:h": {"title": "Stretch", "habit": true},
		"task:" + ids.NameID("occurrence", "h:2026-11-26"): {"series_id": "h", "completed_at": 1, "skipped": true},
		"reminder:r": {"task_id": "h", "kind": "absolute", "fire_at": e.clock.UnixMilli()},
	})
	for want := 0; want <= 1; want++ {
		got, err := s.dueReminders(context.Background(), e.clock.UnixMilli())
		if err != nil || len(got) != want {
			t.Fatalf("want %d reminders, got %v, err %v", want, got, err)
		}
		*e.clock = e.clock.AddDate(0, 0, 1)
		e.apply(t, "u1", map[string]map[string]any{"reminder:r": {"fire_at": e.clock.UnixMilli()}})
	}
}

// A firing before the user's day start belongs to the day before, as the web keys its records (#42 C5).
func TestInstanceQuietUsesLogicalDay(t *testing.T) {
	e := newTestEnv(t)
	s := e.service()
	*e.clock = time.Date(2026, 11, 27, 0, 40, 0, 0, time.UTC)
	at := time.Date(2026, 11, 27, 0, 30, 0, 0, time.UTC).UnixMilli()
	e.apply(t, "u1", map[string]map[string]any{
		"user_prefs:me": {"day_start": "02:00"},
		"task:h":        {"title": "Stretch", "habit": true, "habit_times": []string{"09:00", "23:30"}, "completed_at": nil, "deleted_at": nil},
		"habit_instance:" + ids.NameID("habit-instance", "h:2026-11-26:23:30"): {"series_id": "h", "date": "2026-11-26", "time": "23:30", "outcome": "open", "moved_to": "00:30", "created_at": 1},
	})
	rid := ids.NameID("habit-reminder", "h:1")
	e.apply(t, "u1", map[string]map[string]any{
		"reminder:" + rid: {"task_id": "h", "kind": "relative", "fire_at": at, "delivered_at": nil, "dismissed_at": nil, "deleted_at": nil},
	})
	got, err := s.dueReminders(context.Background(), e.clock.UnixMilli())
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 0 {
		t.Fatalf("the 23:30 time's reminder fired although its instance moved: %+v", got)
	}
}
