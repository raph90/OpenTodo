package calsync

import (
	"net/http"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/calfeed"
	"github.com/OpenTodoApp/opentodo/internal/calsync/calsynctest"
)

// Creating events (OpenSpec change calendar-event-create, design D2, D4, D7).

const newUID = "6f1c2e3a-9b4d-4c1e-8f2a-0123456789ab"

func (f *editFix) create(url, uid, summary string, w EventWhen) (*EventResult, error) {
	return f.w.CreateEvent(f.ctx, CreateRequest{UserID: "alice", ConnID: f.c.ID, Calendar: url, Event: NewEvent{UID: uid, Summary: summary, When: w}})
}

// shown reads the connection's calendars once, so their managed subscriptions exist.
func (f *editFix) shown() {
	f.t.Helper()
	f.cycle(f.conn(f.c.ID))
}

func allDayWhen(t *testing.T, from, to string) EventWhen {
	t.Helper()
	w, err := WhenOf(calfeed.When{Date: from}, calfeed.When{Date: to}, true)
	if err != nil {
		t.Fatal(err)
	}
	return w
}

func TestValidUID(t *testing.T) {
	for s, want := range map[string]bool{
		newUID: true, strings.ToUpper(newUID): false, "standup": false, "../x": false, "": false, newUID + "x": false,
		"6f1c2e3a-9b4d-1c1e-8f2a-0123456789ab": false, // not version 4
	} {
		if ValidUID(s) != want {
			t.Errorf("ValidUID(%q) = %v, want %v", s, !want, want)
		}
	}
}

func TestCreateEventTimed(t *testing.T) {
	f := newEditFix(t)
	f.shown()
	home := f.srv.CalendarURL("home")
	puts, notified := f.srv.Count(http.MethodPut), f.notified
	res, err := f.create(home, newUID, "Dentist", *when(t, "2026-11-20", "14:00", "15:00", "Europe/London"))
	if err != nil {
		t.Fatal(err)
	}
	if f.srv.Count(http.MethodPut) != puts+1 || f.notified != notified+1 {
		t.Fatalf("puts %d -> %d, notified %d -> %d", puts, f.srv.Count(http.MethodPut), notified, f.notified)
	}
	data := f.srv.Get("home", newUID+".ics")
	for _, want := range []string{"UID:" + newUID, "SUMMARY:Dentist", "DTSTART;TZID=Europe/London:20261120T140000", "DTEND;TZID=Europe/London:20261120T150000", "BEGIN:VTIMEZONE", "TRANSP:OPAQUE", "SEQUENCE:0"} {
		if !strings.Contains(data, want) {
			t.Errorf("object lacks %q:\n%s", want, data)
		}
	}
	// The VTIMEZONE legitimately holds RRULEs; the event itself must not.
	event := data[strings.Index(data, "BEGIN:VEVENT"):]
	for _, never := range []string{"ORGANIZER", "ATTENDEE", "RRULE", "X-OPENTODO"} {
		if strings.Contains(event, never) {
			t.Errorf("object holds %s:\n%s", never, data)
		}
	}
	if res.Existed || res.Replaces != "" || res.Provider != ProviderCalDAV || res.Event.UID != newUID || res.Event.Rev == "" || res.Event.Access == nil || !res.Event.Access.Update {
		t.Fatalf("result = %+v", res)
	}
	if r := f.row(newUID); r.ID != res.Event.ID || r.Summary != "Dentist" {
		t.Fatalf("cached = %+v", r)
	}
}

func TestCreateEventAllDay(t *testing.T) {
	f := newEditFix(t)
	f.shown()
	if _, err := f.create(f.srv.CalendarURL("home"), newUID, "Holiday", allDayWhen(t, "2026-11-20", "2026-11-21")); err != nil {
		t.Fatal(err)
	}
	data := f.srv.Get("home", newUID+".ics")
	if !strings.Contains(data, "DTSTART;VALUE=DATE:20261120") || !strings.Contains(data, "DTEND;VALUE=DATE:20261121") || strings.Contains(data, "VTIMEZONE") {
		t.Fatalf("all-day object:\n%s", data)
	}
	if r := f.row(newUID); !r.AllDay || r.Start.Date != "2026-11-20" {
		t.Fatalf("cached = %+v", r)
	}
}

func TestCreateEventSummaryCannotAddProperties(t *testing.T) {
	f := newEditFix(t)
	f.shown()
	evil := "Lunch\r\nATTENDEE:mailto:x@example.org\nEND:VEVENT"
	if _, err := f.create(f.srv.CalendarURL("home"), newUID, evil, *when(t, "2026-11-20", "12:00", "13:00", "UTC")); err != nil {
		t.Fatal(err)
	}
	p := props(t, f.srv.Get("home", newUID+".ics"))
	if _, ok := p["VCALENDAR/VEVENT.ATTENDEE"]; ok {
		t.Fatalf("a title added an ATTENDEE: %v", p)
	}
	if r := f.row(newUID); r.Summary != "LunchATTENDEE:mailto:x@example.orgEND:VEVENT" {
		t.Fatalf("summary = %q", r.Summary)
	}
}

func TestCreateEventRetryAdopts(t *testing.T) {
	f := newEditFix(t)
	f.shown()
	home := f.srv.CalendarURL("home")
	w := *when(t, "2026-11-20", "14:00", "15:00", "Europe/London")
	first, err := f.create(home, newUID, "Dentist", w)
	if err != nil {
		t.Fatal(err)
	}
	members := len(f.srv.Members("home"))
	again, err := f.create(home, newUID, "Dentist", w)
	if err != nil || !again.Existed || again.Event.ID != first.Event.ID {
		t.Fatalf("retry = %+v %v", again, err)
	}
	if len(f.srv.Members("home")) != members {
		t.Fatalf("a retry wrote a second object: %v", f.srv.Members("home"))
	}
}

func TestCreateEventAddressTaken(t *testing.T) {
	f := newEditFix(t)
	f.shown()
	home := f.srv.CalendarURL("home")
	w := *when(t, "2026-11-20", "14:00", "15:00", "Europe/London")
	// Another object at the address: never adopted.
	f.srv.Put("home", newUID+".ics", strings.Replace(plain, "UID:standup", "UID:someone-else", 1))
	if _, err := f.create(home, newUID, "Dentist", w); code(err) != CodeChanged+":" {
		t.Fatalf("other UID = %v", err)
	}
	// A task's event with the same UID: never adopted either.
	f.srv.Put("home", newUID+".ics", strings.Replace(plain, "UID:standup", "UID:"+newUID+"\r\nX-OPENTODO-TASK:t1", 1))
	if _, err := f.create(home, newUID, "Dentist", w); code(err) != CodeChanged+":" {
		t.Fatalf("task event = %v", err)
	}
}

func TestCreateEventGoogleBin(t *testing.T) {
	f := newEditFix(t)
	f.shown()
	f.srv.KeepDeletedUIDs = true
	f.srv.Put("home", "old.ics", strings.Replace(plain, "UID:standup", "UID:"+newUID, 1))
	f.srv.Delete("home", "old.ics")
	if _, err := f.create(f.srv.CalendarURL("home"), newUID, "Dentist", *when(t, "2026-11-20", "14:00", "15:00", "UTC")); code(err) != CodeGone+":" {
		t.Fatalf("binned UID = %v", err)
	}
	if f.srv.Get("home", newUID+".ics") != "" {
		t.Fatal("wrote an object for a UID in the Bin")
	}
}

func TestCreateEventRefusals(t *testing.T) {
	f := newEditFix(t)
	f.shown()
	home := f.srv.CalendarURL("home")
	w := *when(t, "2026-11-20", "14:00", "15:00", "UTC")
	// The calendar refuses the PUT: read-only, nothing cached, caps unchanged.
	f.srv.SetReadOnly("home", true)
	if _, err := f.create(home, newUID, "Dentist", w); code(err) != CodeReadOnly+":" {
		t.Fatalf("remote 403 = %v", err)
	}
	if !f.gone(newUID) || !f.conn(f.c.ID).Calendar(home).CapsOf().Create {
		t.Fatal("a refused create was cached or changed the caps")
	}
	f.srv.SetReadOnly("home", false)
	// A redirect answer is one request and is not followed.
	puts := f.srv.Count(http.MethodPut)
	f.srv.RedirectNext(http.MethodPut, http.StatusTemporaryRedirect, "")
	if _, err := f.create(home, newUID, "Dentist", w); code(err) != CodeUnreachable+":"+ReasonRedirect {
		t.Fatalf("redirect = %v", err)
	}
	if f.srv.Count(http.MethodPut) != puts+1 {
		t.Fatalf("redirect: %d PUTs", f.srv.Count(http.MethodPut)-puts)
	}
	// A calendar that is not shown: not_found, no request.
	f.srv.AddCalendar("other", &calsynctest.Calendar{Name: "Other"})
	if err := f.w.Rediscover(f.ctx, f.conn(f.c.ID)); err != nil {
		t.Fatal(err)
	}
	puts = f.srv.Count(http.MethodPut)
	if _, err := f.create(f.srv.CalendarURL("other"), newUID, "Dentist", w); code(err) != CodeNotFound+":the calendar is not shown in OpenTodo" {
		t.Fatalf("not shown = %v", err)
	}
	// A calendar without create (no bind): calendar_read_only, no request.
	f.srv.AddCalendar("nobind", &calsynctest.Calendar{Name: "No create", Privileges: []string{"write-content", "unbind"}})
	if err := f.w.Rediscover(f.ctx, f.conn(f.c.ID)); err != nil {
		t.Fatal(err)
	}
	read := []string{f.srv.CalendarURL("nobind")}
	if _, err := f.w.Store.Update(f.ctx, "alice", f.c.ID, Patch{ReadURLs: &read}); err != nil {
		t.Fatal(err)
	}
	f.shown()
	if _, err := f.create(f.srv.CalendarURL("nobind"), newUID, "Dentist", w); code(err) != CodeReadOnly+":" {
		t.Fatalf("no bind = %v", err)
	}
	// Edits off: event_edits_off, no request.
	off := false
	if _, err := f.w.Store.Update(f.ctx, "alice", f.c.ID, Patch{EditEvents: &off}); err != nil {
		t.Fatal(err)
	}
	if _, err := f.create(f.srv.CalendarURL("nobind"), newUID, "Dentist", w); code(err) != CodeEditsOff+":" {
		t.Fatalf("edits off = %v", err)
	}
	if f.srv.Count(http.MethodPut) != puts {
		t.Fatalf("a refusal contacted the calendar")
	}
	// Another user's connection: not_found.
	if _, err := f.w.CreateEvent(f.ctx, CreateRequest{UserID: "bob", ConnID: f.c.ID, Calendar: home, Event: NewEvent{UID: newUID, Summary: "x", When: w}}); code(err) != CodeNotFound+":" {
		t.Fatalf("bob = %v", err)
	}
}

func TestCreateEventStaysAnEvent(t *testing.T) {
	f := newEditFix(t)
	f.shown()
	work := f.srv.CalendarURL("work")
	if _, err := f.create(work, newUID, "Dentist", *when(t, "2026-11-20", "14:00", "15:00", "UTC")); err != nil {
		t.Fatal(err)
	}
	counts := f.cycle(f.conn(f.c.ID))
	if f.srv.Get("work", newUID+".ics") == "" || f.gone(newUID) || counts.Removed != 0 || counts.Moved != 0 {
		t.Fatalf("the next cycle touched the created event: %+v", counts)
	}
}

// CreateEvent checks its own input too (defence in depth): a bad UID or an
// unset When is refused before any calendar is contacted.
func TestCreateEventRefusesBadInput(t *testing.T) {
	f := newEditFix(t)
	f.shown()
	home := f.srv.CalendarURL("home")
	w := *when(t, "2026-11-20", "14:00", "15:00", "UTC")
	puts := f.srv.Count(http.MethodPut)
	for _, uid := range []string{"", "standup", strings.ToUpper(newUID), "../" + newUID} {
		if _, err := f.create(home, uid, "Dentist", w); code(err) != CodeInvalid+":uid: send a lower-case UUID" {
			t.Errorf("uid %q = %v", uid, err)
		}
	}
	if _, err := f.create(home, newUID, "Dentist", EventWhen{}); code(err) != CodeInvalid+":start: send when the event starts and ends" {
		t.Errorf("zero when = %v", err)
	}
	if f.srv.Count(http.MethodPut) != puts {
		t.Fatal("a refusal contacted the calendar")
	}
}
