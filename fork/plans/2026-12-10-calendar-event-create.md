# Calendar Event Create Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a single event in a writable connected calendar from the calendar view ("New event here…"), written by the server with a device-made UID so a retried create makes one event, and queued on the device when offline.

**Architecture:** Server: `EventWriter.Create` (CalDAV/Google `PUT` with `If-None-Match: *`, Microsoft `POST` with `transactionId`) behind `Worker.CreateEvent`, which checks the same gates as edits and inserts the written event into the managed cache; one new route `POST /api/v1/calendar-sync/connections/{id}/events`. Web: a create is a new shape of the existing `eventOutbox` command (`create`), drawn at once as a `pending:<uid>` row and swapped for the server's row; the add menu gets "New event here…" which opens a lazy `NewEventDialog`.

**Tech Stack:** Go 1.2x (`internal/calsync`, `internal/httpapi`, fakes `calsynctest` and `graphtest`); React 19 + TypeScript, Dexie (fake-indexeddb in tests), Vitest + happy-dom.

**Spec:** `openspec/changes/calendar-event-create/` (proposal, design D1–D11 with Risks, `specs/calendar-event-edits/spec.md`, tasks). Read the design before starting; this plan argues from it.

## Global Constraints

- Route: `POST /api/v1/calendar-sync/connections/{id}/events`, registered as `mux.handle(pattern, signedIn.DemoDenied(), gate(handler))` beside the edit routes, **without** `.Reach()`.
- Body: JSON ≤ 4 KB (`maxEventBody`, 413 `too_large`), unknown members refused; `{calendarUrl, uid, summary, start, end, allDay}`; `uid` a lower-case UUID v4 (`calsync.ValidUID`); `summary` through `calsync.CleanSummary` (1–500 chars); a timed `start` and `end` both carry `tz` (400 `invalid_input` naming `start` otherwise); all-day = dates only, end exclusive.
- Answers: 201 `{event}` on a new write; 200 `{event}` when a CalDAV retry found the same event (`412` → adopt). Errors reuse `eventError`: 404 `not_found` (connection not the caller's, or `calendarUrl` not one of its shown calendars), 403 `event_edits_off`, 403 `calendar_read_only` (`caps.create` false, or remote 403), 400 `invalid_input` + field, 409 `event_changed` (address holds another object or a task's event), 404 `event_gone` (Google `409`, UID in its Bin), 429 `rate_limited`, 502 `calendar_unreachable` (reasons as today: `redirect_refused`, `unauthorized_remote`, `timeout`, `calendar_missing`, `http_<status>`).
- Check order in `Worker.CreateEvent`: connection (`not_found`) → calendar shown and has a managed subscription (`not_found`) → `edit_events` (`event_edits_off`) → `caps.create` (`calendar_read_only`) → write. A refusal before the write contacts no calendar.
- CalDAV write: `PUT <calendarUrl with one trailing slash><uid>.ics`, headers `Content-Type: text/calendar; charset=utf-8` and `If-None-Match: *`, through `DAV.DoOnce` (never follows a redirect).
- Graph write: `POST /me/calendars/{id}/events` with `transactionId` exactly `"opentodo-" + <connection id> + "-ev-" + <uid>`, `showAs: "busy"`, never `attendees`.
- The written VEVENT has `UID`, `DTSTAMP`, `CREATED`, `LAST-MODIFIED`, `SEQUENCE:0`, `SUMMARY`, `DTSTART`, `DTEND`, `TRANSP:OPAQUE` and no `ORGANIZER`, `ATTENDEE`, `RRULE` or `X-OPENTODO-*`.
- A remote 403 on create never changes the calendar's caps and never locks anything.
- Audit: `audit.CalendarEventChanged(uid, connID, provider, "created", "")` on every success (201 and 200); never the title.
- Limiter: the existing `s.calsyncEventLimiter` (600 event writes an hour per user, shared with PATCH/DELETE/undo).
- Not an operation: nothing in the op log, export or backup; no migration; Dexie stays at version 33 (the `eventOutbox` indexes `key, notBefore` are unchanged).
- Device: the device makes the UID (`crypto.randomUUID()`); the pending row's id is `pending:<uid>`; its command key is `commandKey(connectionId, 'pending:<uid>')`.
- Times in the dialog are the viewer's (`viewerZone()`), sent with that IANA zone as `tz`.
- Strings: every new `t()` string goes into `web/src/locales/messages.json` (`node scripts/i18n/extract.mjs --write`) and into **every** catalog: `ar cs de es fr it ja nl pl pt ru tr zh` (Czech `cs.json` included). Run `node scripts/i18n-check.mjs` from the repo root. No apostrophes in new English strings (ICU).
- No settings card or settings text in this change (so `web/src/lib/settingsCopy.ts` is untouched); if one is ever added, its copy comes from `cardCopy`/`rowCopy` and it has an icon.
- Web layering: `web/src/app/**` imports `lib/` and `ui/`; `lib/` never imports `app/`. The dialog is lazy (`React.lazy`) and nothing new joins the first load; bundle budget is ~710/712 KB gzip (`make bundle-budget` must pass without raising `web/bundle-budget.json`).
- Web checks (from `web/`): `TZ=UTC npx vitest run <files>`, `npx eslint --max-warnings 0 <changed files>`, `npx tsc -p tsconfig.json --noEmit` (ignore the known PullToSync + help.json failures), `npm run --silent knip` (no new unused exports; mark test-only exports `@internal`).
- Go checks: `go test ./internal/... -count=1` (at least `./internal/calsync ./internal/httpapi ./internal/audit ./internal/codesize`).
- Every commit message ends with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01YZYgp8BEvmeyryBNasWx9p
  ```
- Do not edit `fork/CHANGES.md`; do not open a PR.

## Review Focus

1. **A lost answer followed by a retry (CalDAV/Google):** one object in the calendar and a 200 with the same event — pinned by `TestCreateEventRetryAdopts` (Task 1) and the 200 assertion in `TestCalendarEventCreate` (Task 2).
2. **A title holding CR/LF and `ATTENDEE:`:** the object gains no property — pinned by `TestCreateEventSummaryCannotAddProperties` (Task 1).
3. **A refresh while a create is queued or has just landed:** the event shows once — pinned by `'a refresh keeps a queued create, and drops it once the calendar holds its UID'` (Task 4).
4. **All-day end and late-evening times:** a one-day all-day event writes `DTEND;VALUE=DATE` of the next day; a create opened at 23:30 ends at 23:59, not past midnight — pinned by `TestCreateEventAllDay` (Task 1) and `'newEventFields: 60 minutes from the quarter hour, clamped before midnight; all-day from a date'` (Task 5).
5. **A calendar that claims create but refuses the PUT (403):** refused as `calendar_read_only`, nothing cached, caps unchanged, and the device removes the pending row with a message — pinned by `TestCreateEventRefusals` (Task 1) and `'a refused create removes the pending row and says why'` (Task 3).

## Rulings made while planning (spec details settled here)

- The "remote_status" reason in design D3 is the existing `http_<status>` reason (`statusError`), as `docs/api.md` already documents for calendar sync.
- The pending row is drawn with `access: {update: true, delete: true}` (no new `'saving'` reason): it can be dragged and edited before it is sent, and the existing `useEventCommands` busy state shows it as saving.
- Deleting a pending event that was never sent cancels it at once; that toast's Undo cannot bring it back (the create is gone, nothing was written).
- On Microsoft, Graph's `transactionId` answers a repeated POST with the same event as 201, so `Existed` is only ever true for CalDAV/Google.

## File Structure

- Create `internal/calsync/event_create.go` — `NewEvent`, `ValidUID`, `CreateRequest`, `Worker.CreateEvent`, `createFailed`, `newVCalendar`, `davEvents.Create`, `davEvents.adopt`, `graphEvents.Create`.
- Create `internal/calsync/event_create_test.go`.
- Modify `internal/calsync/events.go` — `EventWriter` gains `Create`; `EventState` gains `Existed`; `eventWriter` passes `conn` to `graphEvents`.
- Modify `internal/calsync/event_edit.go` — `EventResult` gains `Existed`.
- Modify `internal/calsync/event_graph.go` — `graphEvents` gains `conn string`.
- Modify `internal/httpapi/calsync_events.go` — route, `eventCreate`, `handleCreateCalendarEvent`.
- Modify `internal/httpapi/calsync_events_test.go` — `TestCalendarEventCreate`, `TestCalendarEventCreateErrors`, the POST route in `TestCalendarEventAuthorization`.
- Modify `internal/audit/events.go` — `event_action` comment lists `created`.
- Regenerate `docs/openapi.json` (+ its embed) and `internal/httpapi/testdata/v1_surface.json`; edit `docs/api.md`.
- Modify `web/src/lib/types.ts` — `NewCalendarEvent`, `EventCommand.create`.
- Modify `web/src/lib/api.ts` — `createCalendarEvent`.
- Modify `web/src/lib/calendarEventEdits.ts` — `creatableCalendars`, `useCreatableCalendars`, `createEvent`, `createEventUndoable`, `cancelCreate`, `changePending`, `sendCreate`, `restore` for creates, create refusal text.
- Modify `web/src/lib/calendarFeeds.ts` — `applyQueued` handles creates and returns landed keys; `refreshEvents` drops them.
- Create `web/src/lib/calendarEventCreate.test.ts`.
- Create `web/src/app/calendar/NewEventDialog.tsx` (+ `NewEventDialog.test.tsx`).
- Modify `web/src/app/calendar/eventActions.ts` — `createEventWithUndo`.
- Modify `web/src/app/calendar/addHere.tsx` — `useAddHere` and `AddHereItems`.
- Modify `web/src/app/calendarAdd.test.tsx` — menu item cases.
- Modify `web/src/locales/*.json`, `scripts/ux-audit/screens.json`, `docs/calendar-sync.md`, `docs/calendar-views.md`; create `changelog.d/Added/calendar-event-create.md`; tick `openspec/changes/calendar-event-create/tasks.md`.

---

### Task 1: Server create path (writers and worker)

**Files:**
- Create: `internal/calsync/event_create.go`, `internal/calsync/event_create_test.go`
- Modify: `internal/calsync/events.go` (`EventState`, `EventWriter`, `eventWriter`), `internal/calsync/event_edit.go` (`EventResult`), `internal/calsync/event_graph.go` (`graphEvents`)

**Interfaces:**
- Produces:
  - `type NewEvent struct { UID, Summary string; When EventWhen }`
  - `func ValidUID(s string) bool`
  - `type CreateRequest struct { UserID, ConnID, Calendar string; Event NewEvent }`
  - `func (w *Worker) CreateEvent(ctx context.Context, req CreateRequest) (*EventResult, error)`
  - `EventResult.Existed bool`, `EventState.Existed bool`
  - `EventWriter.Create(ctx context.Context, calendar string, ev NewEvent, now time.Time) (EventState, error)`

- [ ] **Step 1: Write the failing tests** in `internal/calsync/event_create_test.go`:

```go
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
	for _, never := range []string{"ORGANIZER", "ATTENDEE", "RRULE", "X-OPENTODO"} {
		if strings.Contains(data, never) {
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
```

Add the Graph cases to `internal/calsync/event_graph_test.go` (they reuse `newGraphFix`):

```go
func TestGraphCreateEvent(t *testing.T) {
	f := newGraphFix(t)
	f.cycle(f.conn(f.c.ID))
	w := *when(t, "2026-11-20", "14:00", "15:00", "Europe/Berlin")
	req := CreateRequest{UserID: "alice", ConnID: f.c.ID, Calendar: "cal-work", Event: NewEvent{UID: newUID, Summary: "Dentist", When: w}}
	res, err := f.w.CreateEvent(f.ctx, req)
	if err != nil {
		t.Fatal(err)
	}
	again, err := f.w.CreateEvent(f.ctx, req)
	if err != nil || again.Event.ID != res.Event.ID {
		t.Fatalf("retry = %+v %v", again, err)
	}
	e := f.ms.ByTask("")
	if len(e) != 1 || e[0].Subject != "Dentist" || e[0].TransactionID != "opentodo-"+f.c.ID+"-ev-"+newUID || len(e[0].Attendees) != 0 ||
		e[0].Start.DateTime != "2026-11-20T14:00:00" || e[0].Start.TimeZone != "W. Europe Standard Time" {
		t.Fatalf("stored = %+v", e)
	}
	if res.Provider != ProviderMicrosoft || f.row("Dentist").ID != res.Event.ID {
		t.Fatalf("result = %+v", res)
	}
}

func TestGraphCreateEventRefused(t *testing.T) {
	f := newGraphFix(t)
	f.cycle(f.conn(f.c.ID))
	f.ms.SetCanEdit("cal-work", false)
	w := *when(t, "2026-11-20", "14:00", "15:00", "UTC")
	if _, err := f.w.CreateEvent(f.ctx, CreateRequest{UserID: "alice", ConnID: f.c.ID, Calendar: "cal-work", Event: NewEvent{UID: newUID, Summary: "x", When: w}}); code(err) != CodeReadOnly+":" {
		t.Fatalf("403 = %v", err)
	}
}
```

- [ ] **Step 2: Run them to verify they fail**

Run: `go test ./internal/calsync -run 'TestValidUID|TestCreateEvent|TestGraphCreateEvent' -count=1`
Expected: FAIL to compile — `undefined: CreateRequest`, `undefined: NewEvent`, `undefined: ValidUID`, `f.w.CreateEvent undefined`.

- [ ] **Step 3: Extend the shared types.** In `internal/calsync/events.go`:

```go
// EventState is an event as the remote holds it after a write.
type EventState struct {
	Ref    EventRef
	Events []calfeed.Event
	Locked string
	// Existed: a create found the same event already written (a retry, calendar-event-create D2).
	Existed bool
}
```

Add to the `EventWriter` interface:

```go
	// Create writes a new single event into calendar once, never over an
	// existing object (calendar-event-create D2, D4).
	Create(ctx context.Context, calendar string, ev NewEvent, now time.Time) (EventState, error)
```

In `eventWriter`, pass the connection id to the Graph writer:

```go
		return &graphEvents{g: g, zone: c.mailboxZone(), conn: c.ID}, nil
```

In `internal/calsync/event_graph.go`, add the field to `graphEvents`:

```go
type graphEvents struct {
	g *Graph
	// zone is the mailbox's zone (IANA, "" for UTC).
	zone string
	// conn is the connection's id, for a create's transactionId.
	conn string
}
```

In `internal/calsync/event_edit.go`, add to `EventResult`:

```go
	// Existed: a create found the event already written (200, not 201).
	Existed bool
```

- [ ] **Step 4: Write `internal/calsync/event_create.go`:**

```go
package calsync

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"encoding/json"

	"github.com/OpenTodoApp/opentodo/internal/caldav"
	"github.com/OpenTodoApp/opentodo/internal/calfeed"
)

// Creating events (OpenSpec change calendar-event-create): a single event,
// written once under a UID the device made, so a retried create is the same
// create (D2); the same gates as edits (D1, D4).

// NewEvent is an event to create.
type NewEvent struct {
	UID     string
	Summary string
	When    EventWhen
}

var uidPattern = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)

// ValidUID reports whether s is a lower-case UUID v4, the only UID a device
// may give a new event (so no caller picks an address or a task's UID).
func ValidUID(s string) bool { return uidPattern.MatchString(s) }

// CreateRequest is one create of the person's own.
type CreateRequest struct {
	UserID, ConnID, Calendar string
	Event                    NewEvent
}

// CreateEvent writes a new event into a shown calendar of one of the user's
// connections and caches it.
func (w *Worker) CreateEvent(ctx context.Context, req CreateRequest) (*EventResult, error) {
	release, err := w.gate.Enter(ctx, InFlight, req.ConnID)
	if err != nil {
		return nil, err
	}
	defer release()
	c, err := w.Store.Get(ctx, req.UserID, req.ConnID)
	if errors.Is(err, ErrNotFound) {
		return nil, refuse(CodeNotFound, "")
	}
	if err != nil {
		return nil, err
	}
	sub, err := w.shownCalendar(ctx, c, req.Calendar)
	if err != nil {
		return nil, err
	}
	caps := Caps{}
	if cal := c.Calendar(sub.CalendarURL); cal != nil {
		caps = cal.CapsOf()
	}
	switch {
	case !c.EditEvents:
		return nil, refuse(CodeEditsOff, "")
	case !caps.Create:
		return nil, refuse(CodeReadOnly, "")
	}
	writer, err := w.eventWriter(ctx, c)
	if err != nil {
		return nil, unreachable(err)
	}
	state, err := writer.Create(ctx, sub.CalendarURL, req.Event, w.Now())
	if err != nil {
		return nil, createFailed(err)
	}
	occ := occurrenceOf(state.Events)
	if occ == nil {
		return nil, refuse(CodeUnreachable, ReasonInvalid)
	}
	if err := w.Feeds.ReplaceManagedEvent(ctx, sub.SubscriptionID, occ.UID, occ.Instance, occ,
		calfeed.EventRemote{Href: state.Ref.Href, ETag: state.Ref.ETag, Locked: state.Locked}); err != nil {
		return nil, err
	}
	w.notify(c.UserID)
	out, err := w.Feeds.ManagedEvent(ctx, c.ID, calfeed.EventID(sub.SubscriptionID, occ.UID, occ.Instance))
	if err != nil {
		return nil, err
	}
	Decorate([]*calfeed.EventRow{&out}, []Connection{*c})
	return &EventResult{Event: out, Provider: c.Provider, Existed: state.Existed}, nil
}

// shownCalendar is the managed subscription of a calendar the connection
// shows (its target or a read calendar); any other calendar is not_found.
func (w *Worker) shownCalendar(ctx context.Context, c *Connection, calendar string) (calfeed.ManagedCalendar, error) {
	subs, err := w.Feeds.ManagedOf(ctx, c.ID)
	if err != nil {
		return calfeed.ManagedCalendar{}, err
	}
	for _, u := range c.shownURLs() {
		if c.calendarKey(u) != c.calendarKey(calendar) {
			continue
		}
		if m, ok := subs[u]; ok {
			return m, nil
		}
	}
	return calfeed.ManagedCalendar{}, refuse(CodeNotFound, "the calendar is not shown in OpenTodo")
}

// createFailed maps a writer's error; a 403 locks nothing and keeps the
// calendar's caps (D7).
func createFailed(err error) error {
	switch {
	case errors.Is(err, ErrCalendarRO):
		return refuse(CodeReadOnly, "")
	case errors.Is(err, ErrEventChanged):
		return refuse(CodeChanged, "")
	case errors.Is(err, ErrEventGone):
		return refuse(CodeGone, "")
	case errors.Is(err, ErrSummary):
		return refuse(CodeInvalid, err.Error())
	}
	return unreachable(err)
}

// newVCalendar is the object of a new event: no organiser, guests,
// recurrence or OpenTodo mark (D4).
func newVCalendar(ev NewEvent, summary string, now time.Time) []byte {
	stamp := now.UTC().Format("20060102T150405Z")
	vev := &caldav.Component{Name: "VEVENT", Props: []caldav.Prop{
		{Name: "UID", Value: ev.UID},
		{Name: "DTSTAMP", Value: stamp},
		{Name: "CREATED", Value: stamp},
		{Name: "LAST-MODIFIED", Value: stamp},
		{Name: "SEQUENCE", Value: "0"},
		{Name: "SUMMARY", Value: caldav.EscapeText(summary)},
		pointProp("DTSTART", ev.When.Start, ev.When.AllDay),
		pointProp("DTEND", ev.When.End, ev.When.AllDay),
		{Name: "TRANSP", Value: "OPAQUE"},
	}}
	root := &caldav.Component{Name: "VCALENDAR", Props: []caldav.Prop{{Name: "VERSION", Value: "2.0"}, {Name: "PRODID", Value: caldav.ProdID}}, Children: []*caldav.Component{vev}}
	for _, p := range []calfeed.Point{ev.When.Start, ev.When.End} {
		addTimezone(root, p, ev.When.AllDay)
	}
	return root.Encode()
}

// Create PUTs the object once at <calendar><uid>.ics with If-None-Match: *.
func (e *davEvents) Create(ctx context.Context, calendar string, ev NewEvent, now time.Time) (EventState, error) {
	summary, err := CleanSummary(ev.Summary)
	if err != nil {
		return EventState{}, err
	}
	href := strings.TrimRight(calendar, "/") + "/" + url.PathEscape(ev.UID) + ".ics"
	body := newVCalendar(ev, summary, now)
	put, err := e.d.DoOnce(ctx, http.MethodPut, href, map[string]string{"Content-Type": "text/calendar; charset=utf-8", "If-None-Match": "*"}, body)
	if err != nil {
		return EventState{}, err
	}
	switch put.Status {
	case http.StatusPreconditionFailed:
		return e.adopt(ctx, calendar, href, ev.UID)
	case http.StatusConflict:
		return EventState{}, ErrEventGone // Google keeps a deleted event's UID in its Bin
	case http.StatusNotFound:
		return EventState{}, &Error{Reason: ReasonCalendarMissing}
	}
	if err := writeAnswer(put.Status); err != nil {
		return EventState{}, err
	}
	etag := put.Header.Get("ETag")
	if etag == "" {
		if again, err := e.d.Do(ctx, http.MethodGet, href, map[string]string{"Accept": "text/calendar"}, nil); err == nil && again.Status == http.StatusOK {
			etag, body = again.Header.Get("ETag"), again.Body
		}
	}
	cal, err := calfeed.ParseCalendar(body)
	if err != nil {
		return EventState{}, &Error{Reason: ReasonInvalid}
	}
	out := EventState{Ref: EventRef{Calendar: calendar, Href: href, ETag: etag}, Events: cal.Events}
	out.Locked = lockOf(remote{Href: href, ETag: etag, Events: cal.Events}, e.addrs)
	return out, nil
}

// adopt answers a create whose address is taken: the same UID without an
// OpenTodo task mark is this create sent again; anything else is changed.
func (e *davEvents) adopt(ctx context.Context, calendar, href, uid string) (EventState, error) {
	resp, err := e.d.Do(ctx, http.MethodGet, href, map[string]string{"Accept": "text/calendar"}, nil)
	if err != nil {
		return EventState{}, err
	}
	if err := writeAnswer(resp.Status); err != nil {
		return EventState{}, err
	}
	cal, err := calfeed.ParseCalendar(resp.Body)
	if err != nil || len(cal.Events) != 1 || cal.Events[0].UID != uid || bytes.Contains(resp.Body, []byte("X-OPENTODO-TASK")) {
		return EventState{}, ErrEventChanged
	}
	etag := resp.Header.Get("ETag")
	out := EventState{Ref: EventRef{Calendar: calendar, Href: href, ETag: etag}, Events: cal.Events, Existed: true}
	out.Locked = lockOf(remote{Href: href, ETag: etag, Events: cal.Events}, e.addrs)
	return out, nil
}

// Create POSTs the event once with a transactionId, so Graph drops a repeat.
func (e *graphEvents) Create(ctx context.Context, calendar string, ev NewEvent, _ time.Time) (EventState, error) {
	summary, err := CleanSummary(ev.Summary)
	if err != nil {
		return EventState{}, err
	}
	body := map[string]any{
		"subject":       summary,
		"start":         graphPoint(ev.When.Start, ev.When.AllDay, e.zone),
		"end":           graphPoint(ev.When.End, ev.When.AllDay, e.zone),
		"isAllDay":      ev.When.AllDay,
		"showAs":        "busy",
		"transactionId": "opentodo-" + e.conn + "-ev-" + ev.UID,
	}
	resp, err := e.g.do(ctx, http.MethodPost, calendarPath(calendar)+"/events", nil, body)
	if err != nil {
		return EventState{}, err
	}
	if resp.Status == http.StatusNotFound {
		return EventState{}, &Error{Reason: ReasonCalendarMissing}
	}
	if err := writeAnswer(resp.Status); err != nil {
		return EventState{}, err
	}
	var out graphEvent
	if json.Unmarshal(resp.Body, &out) != nil || out.ID == "" {
		return EventState{}, &Error{Reason: ReasonInvalid}
	}
	r, ok := out.remote()
	if !ok {
		return EventState{}, &Error{Reason: ReasonInvalid}
	}
	return EventState{Ref: EventRef{Calendar: calendar, Href: out.ID, ETag: out.ETag}, Events: r.Events, Locked: out.lock()}, nil
}
```

(Let `gofmt` order the imports.)

- [ ] **Step 5: Run the tests to verify they pass**

Run: `go test ./internal/calsync -run 'TestValidUID|TestCreateEvent|TestGraphCreateEvent' -count=1 -v`
Expected: PASS. If `TestCreateEventAllDay` fails on `r.Start.Date`, print the row and compare with how `PointWhen` serves all-day points before changing anything.

- [ ] **Step 6: Run the package and the size check**

Run: `go test ./internal/calsync ./internal/codesize -count=1 && go vet ./internal/calsync`
Expected: PASS (no function over 150 lines, no file over 1,100).

- [ ] **Step 7: Commit**

```bash
git add internal/calsync/event_create.go internal/calsync/event_create_test.go internal/calsync/events.go internal/calsync/event_edit.go internal/calsync/event_graph.go internal/calsync/event_graph_test.go
git commit -m "calsync: create events in connected calendars (calendar-event-create D2, D4)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01YZYgp8BEvmeyryBNasWx9p"
```

---

### Task 2: The route, audit, OpenAPI and API docs

**Files:**
- Modify: `internal/httpapi/calsync_events.go`, `internal/httpapi/calsync_events_test.go`, `internal/audit/events.go:300`, `docs/api.md` (Calendar events section, route table near line 2068)
- Regenerate: `docs/openapi.json` and its embed, `internal/httpapi/testdata/v1_surface.json`

**Interfaces:**
- Consumes: `calsync.ValidUID`, `calsync.CleanSummary`, `calsync.WhenOf`, `calsync.CreateRequest`, `(*calsync.Worker).CreateEvent`, `EventResult.Existed` (Task 1).
- Produces: `POST /api/v1/calendar-sync/connections/{id}/events` → 201/200 `{"event": CalendarEvent}`.

- [ ] **Step 1: Write the failing tests** — append to `internal/httpapi/calsync_events_test.go`:

```go
const createUID = "6f1c2e3a-9b4d-4c1e-8f2a-0123456789ab"

func (e *eventEnv) createBody(cal string) map[string]any {
	tz := "Europe/London"
	return map[string]any{"calendarUrl": cal, "uid": createUID, "summary": "Dentist",
		"start": map[string]any{"date": e.day, "time": "14:00", "tz": tz}, "end": map[string]any{"date": e.day, "time": "15:00", "tz": tz}, "allDay": false}
}

func TestCalendarEventCreate(t *testing.T) {
	e := newEventEnv(t)
	e.setOptions(map[string]any{"edit_events": true})
	base := strings.TrimSuffix(e.path, "/")
	body := e.createBody(e.cal.CalendarURL("home"))
	resp, out := e.do("POST", base, body)
	e.mustStatus(resp, 201, out)
	ev := out["event"].(map[string]any)
	if ev["uid"] != createUID || ev["summary"] != "Dentist" || ev["rev"] == nil || ev["access"] == nil {
		t.Fatalf("created = %v", out)
	}
	if !strings.Contains(e.cal.Get("home", createUID+".ics"), "SUMMARY:Dentist") {
		t.Fatalf("calendar = %s", e.cal.Get("home", createUID+".ics"))
	}
	// The same create again (a lost answer): 200 with the same event, no second object.
	resp, out = e.do("POST", base, body)
	e.mustStatus(resp, 200, out)
	if out["event"].(map[string]any)["id"] != ev["id"] {
		t.Fatalf("retry = %v", out)
	}
	if served, _ := e.event("Dentist"); served["id"] != ev["id"] {
		t.Fatalf("served = %v", served)
	}
	var n int
	e.db.QueryRow(`SELECT COUNT(*) FROM audit_events WHERE name = 'calendar_event.changed' AND details LIKE '%"event_action":"created"%' AND details NOT LIKE '%Dentist%'`).Scan(&n)
	if n != 2 {
		t.Fatalf("%d created events", n)
	}
}

func TestCalendarEventCreateErrors(t *testing.T) {
	e := newEventEnv(t)
	base := strings.TrimSuffix(e.path, "/")
	home := e.cal.CalendarURL("home")
	if resp, out := e.do("POST", base, e.createBody(home)); resp.StatusCode != 403 || errCode(out) != "event_edits_off" {
		t.Fatalf("edits off = %d %v", resp.StatusCode, out)
	}
	e.setOptions(map[string]any{"edit_events": true})
	with := func(k string, v any) map[string]any {
		b := e.createBody(home)
		if v == nil {
			delete(b, k)
		} else {
			b[k] = v
		}
		return b
	}
	d := e.day
	for _, tc := range []struct {
		body  map[string]any
		field string
	}{
		{with("calendarUrl", nil), "calendarUrl"},
		{with("uid", "standup"), "uid"},
		{with("uid", strings.ToUpper(createUID)), "uid"},
		{with("summary", " \r\n"), "summary"},
		{with("summary", strings.Repeat("a", 501)), "summary"},
		{with("start", nil), "start"},
		{with("start", map[string]any{"date": d, "time": "14:00"}), "start"},
		{with("end", map[string]any{"date": d, "time": "13:00", "tz": "Europe/London"}), "start"},
		{with("start", map[string]any{"date": d, "time": "14:00", "tz": "Mars/Base"}), "start"},
	} {
		if resp, out := e.do("POST", base, tc.body); resp.StatusCode != 400 || errCode(out) != "invalid_input" || errField(out) != tc.field {
			t.Errorf("%v = %d %v", tc.body, resp.StatusCode, out)
		}
	}
	if resp, out := e.do("POST", base, with("color", "red")); resp.StatusCode != 400 {
		t.Fatalf("unknown member = %d %v", resp.StatusCode, out)
	}
	if resp, out := e.do("POST", base, with("summary", strings.Repeat("a", 5000))); resp.StatusCode != 413 || errCode(out) != "too_large" {
		t.Fatalf("large body = %d %v", resp.StatusCode, out)
	}
	if resp, out := e.do("POST", base, e.createBody(e.cal.CalendarURL("elsewhere"))); resp.StatusCode != 404 || errCode(out) != "not_found" {
		t.Fatalf("not shown = %d %v", resp.StatusCode, out)
	}
	if resp, out := e.do("POST", "/api/v1/calendar-sync/connections/nope/events", e.createBody(home)); resp.StatusCode != 404 || errCode(out) != "not_found" {
		t.Fatalf("unknown connection = %d %v", resp.StatusCode, out)
	}
	e.cal.SetReadOnly("home", true)
	if resp, out := e.do("POST", base, e.createBody(home)); resp.StatusCode != 403 || errCode(out) != "calendar_read_only" {
		t.Fatalf("remote 403 = %d %v", resp.StatusCode, out)
	}
	e.cal.SetReadOnly("home", false)
	e.cal.RedirectNext("PUT", http.StatusTemporaryRedirect, "")
	if resp, out := e.do("POST", base, e.createBody(home)); resp.StatusCode != 502 || errCode(out) != "calendar_unreachable" || !strings.Contains(out["error"].(map[string]any)["message"].(string), "redirect_refused") {
		t.Fatalf("redirect = %d %v", resp.StatusCode, out)
	}
	// The limiter is the edits' one: one write an hour, then 429 on a create.
	e.srv.calsyncEventLimiter = newRateLimiter(1, time.Hour)
	ev, _ := e.event("Standup")
	if resp, out := e.do("PATCH", e.path+ev["id"].(string), map[string]any{"rev": ev["rev"], "summary": "Planning"}); resp.StatusCode != 200 {
		t.Fatalf("patch = %d %v", resp.StatusCode, out)
	}
	if resp, out := e.do("POST", base, e.createBody(home)); resp.StatusCode != 429 || errCode(out) != "rate_limited" {
		t.Fatalf("limited = %d %v", resp.StatusCode, out)
	}
}
```

In `TestCalendarEventAuthorization`, add the create route to the `routes` slice (the gate refuses before the body is read, so the shared body is fine):

```go
	routes := [][2]string{{"PATCH", e.path + id}, {"DELETE", e.path + id + "?rev=" + rev}, {"POST", e.path + id + "/undo"}, {"POST", strings.TrimSuffix(e.path, "/")}}
```

- [ ] **Step 2: Run them to verify they fail**

Run: `go test ./internal/httpapi -run 'TestCalendarEventCreate|TestCalendarEventAuthorization' -count=1`
Expected: FAIL — `POST .../events` answers 404/405 (no route).

- [ ] **Step 3: Implement the route** in `internal/httpapi/calsync_events.go`. Register it in `registerCalendarEventRoutes`:

```go
	mux.handle("POST /api/v1/calendar-sync/connections/{id}/events", signedIn.DemoDenied(), gate(s.handleCreateCalendarEvent))
```

Add below `editOf` (import `strings` if the file does not yet):

```go
// eventCreate is the POST body (calendar-event-create D3).
type eventCreate struct {
	CalendarURL string        `json:"calendarUrl"`
	UID         string        `json:"uid"`
	Summary     string        `json:"summary"`
	Start       *calfeed.When `json:"start"`
	End         *calfeed.When `json:"end"`
	AllDay      bool          `json:"allDay"`
}

func noZone(tz *string) bool { return tz == nil || *tz == "" }

// newEvent checks a create: it returns the event, or the field at fault and why.
func (p eventCreate) newEvent() (calsync.NewEvent, string, string) {
	var ev calsync.NewEvent
	if strings.TrimSpace(p.CalendarURL) == "" {
		return ev, "calendarUrl", "send the calendar to create the event in"
	}
	if !calsync.ValidUID(p.UID) {
		return ev, "uid", "send a lower-case UUID made by your device"
	}
	s, err := calsync.CleanSummary(p.Summary)
	if err != nil {
		return ev, "summary", err.Error()
	}
	if p.Start == nil || p.End == nil {
		return ev, "start", "send start and end"
	}
	if !p.AllDay && (noZone(p.Start.TZ) || noZone(p.End.TZ)) {
		return ev, "start", "a timed event needs tz on start and end"
	}
	w, err := calsync.WhenOf(*p.Start, *p.End, p.AllDay)
	if err != nil {
		return ev, "start", err.Error()
	}
	return calsync.NewEvent{UID: p.UID, Summary: s, When: w}, "", ""
}

func (s *Server) handleCreateCalendarEvent(w http.ResponseWriter, r *http.Request) {
	var in eventCreate
	if err := readJSONLimit(r, &in, maxEventBody); err != nil {
		badBodyWith(w, err, "invalid_input", `body must be {"calendarUrl": "...", "uid": "...", "summary": "...", "start": {...}, "end": {...}, "allDay": false}`)
		return
	}
	ev, field, msg := in.newEvent()
	if field != "" {
		writeFieldError(w, field, msg)
		return
	}
	uid := userFrom(r.Context()).ID
	if !s.calsyncEventLimiter.allow(uid) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many calendar event changes; try again later")
		return
	}
	res, err := s.calsync.CreateEvent(r.Context(), calsync.CreateRequest{UserID: uid, ConnID: r.PathValue("id"), Calendar: in.CalendarURL, Event: ev})
	if err != nil {
		s.eventError(w, err)
		return
	}
	s.audit.Record(r.Context(), audit.CalendarEventChanged(uid, r.PathValue("id"), res.Provider, "created", ""))
	status := http.StatusCreated
	if res.Existed {
		status = http.StatusOK
	}
	writeJSON(w, status, map[string]any{"event": res.Event})
}
```

In `internal/audit/events.go:300` change the comment to `// updated | deleted | undone | created, for an event of a connected calendar (calendar-event-edits, calendar-event-create)`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `go test ./internal/httpapi -run 'TestCalendarEvent' -count=1`
Expected: PASS.

- [ ] **Step 5: Regenerate the API description and the 1.x surface, then document the route**

Run: `UPDATE_OPENAPI=1 go test ./internal/httpapi -run TestOpenAPIDescription -count=1 && go test ./internal/httpapi -run TestV1SurfaceIsAdditive -update -count=1`
Then in `docs/api.md` add, after the `PATCH .../events/{eventId}` row of the route table (line ~2068):

```markdown
| `POST` | `/api/v1/calendar-sync/connections/{id}/events` | session or full token | create an event in a calendar of the connection: see [Calendar events](#calendar-events) |
```

and at the end of the Calendar events section (after the `Errors:` paragraph near line 2101):

```markdown
`POST /api/v1/calendar-sync/connections/{id}/events` creates a single event: `{"calendarUrl": "…", "uid": "<a lower-case UUID your device made>", "summary": "Dentist", "start": {"date": "2026-12-11", "time": "14:00", "tz": "Europe/London"}, "end": {"date": "2026-12-11", "time": "15:00", "tz": "Europe/London"}, "allDay": false}`. The calendar must be one the connection shows, with `edit_events` on and `caps.create`; a timed event needs `tz` on both points; an all-day event has dates only, the end exclusive. It answers `201 {"event": …}`, or `200` with the same event when that `uid` was already written (send a create again after a lost answer: it never makes a second event). The event has no guests, organiser or repetition. Errors are those of a change, plus `400 invalid_input` naming `calendarUrl` or `uid`, `409 event_changed` when the address holds another object, and `404 event_gone` when Google keeps that UID for a deleted event. Recorded as `calendar_event.changed` with `event_action` `created`.
```

Run: `go test ./internal/httpapi ./internal/audit ./internal/codesize -count=1`
Expected: PASS (including the OpenAPI, surface, error-code and API-docs tests). If the exampleless ratchet (`openAPIExamplelessMax`) fails, the new route has no response example: add one the way the PATCH route got its example, not by raising the number.

- [ ] **Step 6: Commit**

```bash
git add -A internal/httpapi internal/audit docs/api.md docs/openapi.json   # the OpenAPI embed and v1_surface.json live under internal/httpapi
git commit -m "api: POST calendar-sync connection events (calendar-event-create D3)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01YZYgp8BEvmeyryBNasWx9p"
```

---

### Task 3: Device create command (create, send, swap, refuse)

**Files:**
- Modify: `web/src/lib/types.ts` (after `CalendarEventPatch`, and `EventCommand`), `web/src/lib/api.ts` (beside `updateCalendarEvent`), `web/src/lib/calendarEventEdits.ts`
- Create: `web/src/lib/calendarEventCreate.test.ts`

**Interfaces:**
- Consumes: `POST …/events` (Task 2).
- Produces:
  - `interface NewCalendarEvent { calendarUrl: string; uid: string; summary: string; start: CalendarWhen; end: CalendarWhen; allDay: boolean }`
  - `EventCommand.create?: NewCalendarEvent`
  - `api.createCalendarEvent(connectionId: string, body: NewCalendarEvent): Promise<{ event: CalendarEvent }>`
  - `type NewEventInput = Pick<NewCalendarEvent, 'summary' | 'start' | 'end' | 'allDay'>`
  - `creatableCalendars(subs: readonly CalendarSubscription[]): CalendarSubscription[]` (`@internal`)
  - `useCreatableCalendars(): CalendarSubscription[]`
  - `createEvent(sub: CalendarSubscription, input: NewEventInput, uid?: string): Promise<CalendarEvent>`

- [ ] **Step 1: Write the failing tests** in `web/src/lib/calendarEventCreate.test.ts`:

```ts
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { FakeApiError, createCalendarEvent, updateCalendarEvent, deleteCalendarEvent, calendarEvents } = vi.hoisted(() => {
  class FakeApiError extends Error {
    serverMessage: string
    constructor(public status: number, public code: string, message: string) {
      super(message)
      this.serverMessage = message
    }
  }
  return { FakeApiError, createCalendarEvent: vi.fn(), updateCalendarEvent: vi.fn(), deleteCalendarEvent: vi.fn(), calendarEvents: vi.fn() }
})
vi.mock('./api', () => ({
  ApiError: FakeApiError,
  isNetworkError: (e: unknown) => e instanceof TypeError,
  api: {
    createCalendarEvent: (...a: unknown[]) => createCalendarEvent(...a),
    updateCalendarEvent: (...a: unknown[]) => updateCalendarEvent(...a),
    deleteCalendarEvent: (...a: unknown[]) => deleteCalendarEvent(...a),
    calendarEvents: (...a: unknown[]) => calendarEvents(...a),
    calendarFeedsSwitch: { get: async () => ({ enabled: false }) },
    calendarSyncSwitch: { get: async () => ({ enabled: true }) },
  },
}))

import { commandKey, createEvent, creatableCalendars, discardEventEdit, flushEventEdits, onEventNotice } from './calendarEventEdits'
import { db, useDatabase } from './db'
import type { CalendarEvent, CalendarSubscription } from './types'

const UID = '6f1c2e3a-9b4d-4c1e-8f2a-0123456789ab'
const sub: CalendarSubscription = { id: 's1', name: 'Work', color: '', enabled: true, lastSuccessAt: 1, managed: true, connectionId: 'c1', calendarUrl: 'https://x/cal/', editEvents: true, caps: { create: true, update: true, delete: true } }
const input = { summary: 'Dentist', start: { date: '2026-11-12', time: '14:00', tz: 'Europe/London' }, end: { date: '2026-11-12', time: '15:00', tz: 'Europe/London' }, allDay: false }
const served = (extra: Partial<CalendarEvent> = {}): CalendarEvent => ({ id: 'srv1', subscriptionId: 's1', uid: UID, summary: 'Dentist', location: '', allDay: false, free: false, rev: 'r1', start: input.start, end: input.end, access: { update: true, delete: true }, ...extra })
const notices: string[] = []
let online = false

let n = 0
beforeEach(async () => {
  useDatabase(`event-create-${Date.now()}-${n++}`)
  vi.clearAllMocks()
  notices.length = 0
  onEventNotice((t) => notices.push(t))
  online = false
  vi.stubGlobal('navigator', { get onLine() { return online } })
  await db.calendarSubscriptions.put(sub)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('creating events (calendar-event-create D5)', () => {
  it('creatableCalendars keeps only shown calendars with edits on and caps.create', () => {
    const subs: CalendarSubscription[] = [
      sub,
      { ...sub, id: 'ro', caps: { create: false, update: true, delete: true } },
      { ...sub, id: 'off', editEvents: false },
      { ...sub, id: 'hidden', enabled: false },
      { ...sub, id: 'ics', managed: false, connectionId: undefined, calendarUrl: undefined, caps: undefined },
    ]
    expect(creatableCalendars(subs).map((s) => s.id)).toEqual(['s1'])
  })

  it('an offline create shows a pending row at once and sends it when back online, swapping the row', async () => {
    const row = await createEvent(sub, input, UID)
    expect(row.id).toBe(`pending:${UID}`)
    expect(await db.calendarEvents.get(row.id)).toMatchObject({ summary: 'Dentist', uid: UID, subscriptionId: 's1' })
    expect((await db.eventOutbox.get(commandKey('c1', row.id)))!.create).toEqual({ calendarUrl: 'https://x/cal/', uid: UID, ...input })
    expect(createCalendarEvent).not.toHaveBeenCalled()
    online = true
    createCalendarEvent.mockResolvedValue({ event: served() })
    await flushEventEdits()
    expect(createCalendarEvent).toHaveBeenCalledTimes(1)
    expect(createCalendarEvent).toHaveBeenCalledWith('c1', { calendarUrl: 'https://x/cal/', uid: UID, ...input })
    expect(await db.calendarEvents.get(row.id)).toBeUndefined()
    expect((await db.calendarEvents.get('srv1'))!.rev).toBe('r1')
    expect(await db.eventOutbox.count()).toBe(0)
  })

  it('a refused create removes the pending row and says why', async () => {
    online = true
    createCalendarEvent.mockRejectedValue(new FakeApiError(403, 'calendar_read_only', 'this calendar is read-only'))
    calendarEvents.mockResolvedValue({ events: [], subscriptions: [sub] })
    const row = await createEvent(sub, input, UID)
    await flushEventEdits()
    expect(await db.calendarEvents.get(row.id)).toBeUndefined()
    expect(await db.eventOutbox.count()).toBe(0)
    expect(notices).toEqual(['This calendar did not accept the event'])
  })

  it('a failure while online keeps the create with Retry, and Discard removes the pending row', async () => {
    online = true
    createCalendarEvent.mockRejectedValue(new FakeApiError(502, 'calendar_unreachable', 'the calendar could not be reached'))
    const row = await createEvent(sub, input, UID)
    await flushEventEdits()
    const key = commandKey('c1', row.id)
    expect((await db.eventOutbox.get(key))!.failed).toBe('calendar_unreachable')
    expect(await db.calendarEvents.get(row.id)).toBeDefined()
    await discardEventEdit(key)
    expect(await db.calendarEvents.get(row.id)).toBeUndefined()
    expect(await db.eventOutbox.count()).toBe(0)
  })
})
```

- [ ] **Step 2: Run them to verify they fail**

Run (from `web/`): `TZ=UTC npx vitest run src/lib/calendarEventCreate.test.ts`
Expected: FAIL — `createEvent` / `creatableCalendars` are not exported.

- [ ] **Step 3: Add the types and the API call.** In `web/src/lib/types.ts`, after `CalendarEventPatch`:

```ts
/** A new event of a connected calendar (calendar-event-create D3): the device makes the UID. */
export interface NewCalendarEvent {
  calendarUrl: string
  uid: string
  summary: string
  start: CalendarWhen
  end: CalendarWhen
  allDay: boolean
}
```

In `EventCommand`, after `patch`:

```ts
  /** A create (calendar-event-create D5): `eventId` is `pending:<uid>`, `rev` is '', `base` the pending row. */
  create?: NewCalendarEvent
```

In `web/src/lib/api.ts`, add `NewCalendarEvent` to the type import on line 24 and, after `undoCalendarEvent`:

```ts
  createCalendarEvent: (connectionId: string, body: NewCalendarEvent) =>
    request<{ event: CalendarEvent }>('POST', `/api/v1/calendar-sync/connections/${encodeURIComponent(connectionId)}/events`, body),
```

- [ ] **Step 4: Implement create, send and refuse** in `web/src/lib/calendarEventEdits.ts`.

Imports: `import { useMemo } from 'react'`; types gain `CalendarSubscription, NewCalendarEvent`.

Add after `commandKey`:

```ts
/** The id of an event made on this device and not yet in the calendar (calendar-event-create D5). */
const PENDING = 'pending:'

/** What a new event holds besides its calendar and UID. */
export type NewEventInput = Pick<NewCalendarEvent, 'summary' | 'start' | 'end' | 'allDay'>

/** Events created in this session: UID to the id the server answered with (Undo after the swap). */
const createdIds = new Map<string, string>()

/**
 * The calendars a new event can go to (calendar-event-create D1): shown calendars of a connection
 * with "Edit events in OpenTodo" on whose `caps.create` is true.
 * @internal
 */
export function creatableCalendars(subs: readonly CalendarSubscription[]): CalendarSubscription[] {
  return subs.filter((s) => s.managed === true && s.enabled && !!s.connectionId && !!s.calendarUrl && s.editEvents === true && s.caps?.create === true)
}

/** The calendars a new event can go to, live. */
export function useCreatableCalendars(): CalendarSubscription[] {
  const subs = useLiveQuery(() => db.calendarSubscriptions.toArray(), [], [] as CalendarSubscription[])
  return useMemo(() => creatableCalendars(subs), [subs])
}

/**
 * Create an event: a pending row shows at once and one create command holds it until it is sent
 * (offline it waits). The UID is made here, so a create sent again is the same create (D2).
 */
export async function createEvent(sub: CalendarSubscription, input: NewEventInput, uid: string = crypto.randomUUID()): Promise<CalendarEvent> {
  const { connectionId, calendarUrl } = sub
  if (!connectionId || !calendarUrl) throw new Error('calendar_not_creatable')
  const row: CalendarEvent = { id: PENDING + uid, subscriptionId: sub.id, uid, summary: input.summary, location: '', start: input.start, end: input.end, allDay: input.allDay, free: false, access: { update: true, delete: true } }
  await db.transaction('rw', [db.calendarEvents, db.eventOutbox], async () => {
    await db.calendarEvents.put(row)
    await db.eventOutbox.put({ key: commandKey(connectionId, row.id), connectionId, eventId: row.id, rev: '', base: row, patch: {}, create: { calendarUrl, uid, ...input }, notBefore: Date.now() })
  })
  void flushEventEdits()
  return row
}
```

In `sendOne`, make the first line inside `try`:

```ts
    if (cmd.create) return await sendCreate(cmd, cmd.create)
```

Add below `sendOne`:

```ts
/**
 * A create (calendar-event-create D5): the pending row is swapped for the calendar's event in one
 * transaction; a change or a delete made while it was in flight follows against the new id.
 */
async function sendCreate(cmd: EventCommand, create: NewCalendarEvent): Promise<boolean> {
  const res = await api.createCalendarEvent(cmd.connectionId, create)
  createdIds.set(create.uid, res.event.id)
  await db.transaction('rw', [db.calendarEvents, db.eventOutbox], async () => {
    const latest = await db.eventOutbox.get(cmd.key)
    await db.eventOutbox.delete(cmd.key)
    await db.calendarEvents.delete(cmd.eventId)
    await db.calendarEvents.put(res.event)
    const follow = { key: commandKey(cmd.connectionId, res.event.id), connectionId: cmd.connectionId, eventId: res.event.id, rev: res.event.rev ?? '', base: res.event }
    if (latest && 'delete' in latest.patch) {
      await db.eventOutbox.put({ ...follow, patch: { delete: true }, notBefore: Date.now() })
      await db.calendarEvents.delete(res.event.id)
    } else if (latest?.next) {
      await db.eventOutbox.put({ ...follow, patch: latest.next, notBefore: Date.now() })
      await db.calendarEvents.put({ ...res.event, ...latest.next })
    }
  })
  return true
}
```

In the refusal branch of `sendOne`'s `catch`, replace `notice(refusalText(err, cmd.base))` with:

```ts
      notice(cmd.create && err.code === 'calendar_read_only' ? t('This calendar did not accept the event') : refusalText(err, cmd.base))
```

Replace `restore` with:

```ts
async function restore(cmd: EventCommand): Promise<void> {
  await db.transaction('rw', [db.calendarEvents, db.eventOutbox], async () => {
    await db.eventOutbox.delete(cmd.key)
    // A refused or discarded create leaves nothing; an edit puts the event back as it was.
    if (cmd.create) await db.calendarEvents.delete(cmd.eventId)
    else await db.calendarEvents.put(cmd.base)
  })
}
```

Add `createdIds.clear()` to the `resettable('calendarEventEdits', …)` callback.

- [ ] **Step 5: Run the tests to verify they pass, and the existing outbox tests**

Run: `TZ=UTC npx vitest run src/lib/calendarEventCreate.test.ts src/lib/calendarEventEdits.test.ts`
Expected: PASS.

- [ ] **Step 6: Lint, types, unused exports**

Run: `npx eslint --max-warnings 0 src/lib/calendarEventEdits.ts src/lib/calendarEventCreate.test.ts src/lib/types.ts src/lib/api.ts && npx tsc -p tsconfig.json --noEmit && npm run --silent knip`
Expected: clean (ignore the known PullToSync and help.json type errors). `useCreatableCalendars` is used in Task 5; if knip runs before Task 5 lands, it reports it unused — that is expected until Task 5 and is not a reason to remove it.

- [ ] **Step 7: Commit**

```bash
git add web/src/lib/types.ts web/src/lib/api.ts web/src/lib/calendarEventEdits.ts web/src/lib/calendarEventCreate.test.ts
git commit -m "web: queue event creates in the event outbox (calendar-event-create D5)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01YZYgp8BEvmeyryBNasWx9p"
```

---

### Task 4: Pending events: edits, delete, Undo and refresh

**Files:**
- Modify: `web/src/lib/calendarEventEdits.ts` (`editEvent`, new `changePending`, `cancelCreate`, `createEventUndoable`), `web/src/lib/calendarFeeds.ts` (`applyQueued`, `refreshEvents`)
- Test: `web/src/lib/calendarEventCreate.test.ts`

**Interfaces:**
- Consumes: `createEvent`, `NewEventInput`, `PENDING`, `createdIds`, `sendCreate` (Task 3).
- Produces:
  - `createEventUndoable(sub: CalendarSubscription, input: NewEventInput): Promise<() => Promise<void>>`
  - `applyQueued(events: Map<string, CalendarEvent>, commands: readonly EventCommand[]): string[]` — returns the keys of creates the fetched events already hold.

- [ ] **Step 1: Write the failing tests** — add to `web/src/lib/calendarEventCreate.test.ts` (extend the import from `./calendarEventEdits` with `createEventUndoable, editEvent`, and add `import { applyQueued, refreshEvents } from './calendarFeeds'` and `setMeta` from `./db`):

```ts
const at = (time: string, end: string) => ({ start: { date: '2026-11-12', time, tz: 'Europe/London' }, end: { date: '2026-11-12', time: end, tz: 'Europe/London' }, allDay: false })

describe('pending events (calendar-event-create D5)', () => {
  it('an edit before it is sent merges into the create', async () => {
    const row = await createEvent(sub, input, UID)
    await editEvent(row, at('16:00', '17:00'))
    await editEvent(row, { summary: 'Dentist (moved)' })
    const cmds = await db.eventOutbox.toArray()
    expect(cmds).toHaveLength(1)
    expect(cmds[0].create).toMatchObject({ uid: UID, summary: 'Dentist (moved)', ...at('16:00', '17:00') })
    expect((await db.calendarEvents.get(row.id))!.start.time).toBe('16:00')
    online = true
    createCalendarEvent.mockResolvedValue({ event: served() })
    await flushEventEdits()
    expect(createCalendarEvent).toHaveBeenCalledWith('c1', expect.objectContaining({ summary: 'Dentist (moved)', start: at('16:00', '17:00').start }))
    expect(updateCalendarEvent).not.toHaveBeenCalled()
  })

  it('a delete before it is sent cancels the create without a request', async () => {
    const row = await createEvent(sub, input, UID)
    await editEvent(row, { delete: true })
    expect(await db.calendarEvents.get(row.id)).toBeUndefined()
    expect(await db.eventOutbox.count()).toBe(0)
    online = true
    await flushEventEdits()
    expect(createCalendarEvent).not.toHaveBeenCalled()
  })

  it('a change made while the create is in flight goes out against the new id', async () => {
    online = true
    let answer!: (v: unknown) => void
    createCalendarEvent.mockReturnValue(new Promise((r) => { answer = r }))
    updateCalendarEvent.mockResolvedValue({ event: served({ id: 'srv2', rev: 'r2', summary: 'Later' }), replaces: 'srv1' })
    const row = await createEvent(sub, input, UID)
    await vi.waitFor(() => expect(createCalendarEvent).toHaveBeenCalled())
    await editEvent(row, { summary: 'Later' })
    answer({ event: served() })
    await vi.waitFor(() => expect(updateCalendarEvent).toHaveBeenCalledWith('c1', 'srv1', { summary: 'Later', rev: 'r1' }))
    await vi.waitFor(async () => expect((await db.calendarEvents.get('srv2'))?.summary).toBe('Later'))
  })

  it('Undo before it is sent cancels it; after, it deletes the created event', async () => {
    const undoEarly = await createEventUndoable(sub, input)
    await undoEarly()
    expect(await db.calendarEvents.count()).toBe(0)
    expect(await db.eventOutbox.count()).toBe(0)
    online = true
    createCalendarEvent.mockImplementation(async (_c: string, body: { uid: string }) => ({ event: served({ uid: body.uid }) }))
    deleteCalendarEvent.mockResolvedValue(undefined)
    const undo = await createEventUndoable(sub, input)
    await vi.waitFor(async () => expect(await db.calendarEvents.get('srv1')).toBeDefined())
    await undo()
    await vi.waitFor(() => expect(deleteCalendarEvent).toHaveBeenCalledWith('c1', 'srv1', 'r1'))
    expect(await db.calendarEvents.get('srv1')).toBeUndefined()
  })

  it('applyQueued re-adds a pending create, and reports one the fetched events already hold', async () => {
    const row = await createEvent(sub, input, UID)
    const commands = await db.eventOutbox.toArray()
    const fresh = new Map<string, CalendarEvent>()
    expect(applyQueued(fresh, commands)).toEqual([])
    expect(fresh.get(row.id)).toMatchObject({ uid: UID })
    const landed = new Map([['srv1', served()]])
    expect(applyQueued(landed, commands)).toEqual([commandKey('c1', row.id)])
    expect(landed.has(row.id)).toBe(false)
  })

  it('a refresh keeps a queued create, and drops it once the calendar holds its UID', async () => {
    await setMeta('calendar.events.window', { from: '2026-11-01', to: '2026-11-30', fetchedAt: 1 })
    const row = await createEvent(sub, input, UID)
    calendarEvents.mockResolvedValue({ events: [], subscriptions: [sub] })
    expect(await refreshEvents()).toBe(true)
    expect(await db.calendarEvents.get(row.id)).toBeDefined()
    calendarEvents.mockResolvedValue({ events: [served()], subscriptions: [sub] })
    expect(await refreshEvents()).toBe(true)
    expect(await db.calendarEvents.get(row.id)).toBeUndefined()
    expect(await db.calendarEvents.get('srv1')).toBeDefined()
    expect(await db.eventOutbox.count()).toBe(0)
  })
})
```

- [ ] **Step 2: Run them to verify they fail**

Run: `TZ=UTC npx vitest run src/lib/calendarEventCreate.test.ts`
Expected: FAIL — `editEvent` on a pending row throws `event_not_editable` (no `rev`), `createEventUndoable` is not exported, `applyQueued` returns `undefined`.

- [ ] **Step 3: Route pending events in `editEvent`.** In `editEvent`'s transaction callback, right after `const current = …`, insert:

```ts
    if (current.id.startsWith(PENDING)) {
      inverse = await changePending(sub?.connectionId, current, change)
      return
    }
```

Add below `editEvent`:

```ts
/**
 * A change of an event not yet in the calendar (calendar-event-create D5): merged into its create
 * before it is sent (a delete cancels it); once in flight, it waits and follows the swap.
 */
async function changePending(connectionId: string | undefined, current: CalendarEvent, change: EventChange): Promise<CalendarEventPatch | null> {
  const cmd = connectionId ? await db.eventOutbox.get(commandKey(connectionId, current.id)) : undefined
  if (!cmd?.create) throw new Error('event_not_editable')
  if ('delete' in change) {
    if (cmd.sending) await db.eventOutbox.put({ ...cmd, patch: { delete: true }, next: undefined })
    else await db.eventOutbox.delete(cmd.key)
    await db.calendarEvents.delete(current.id)
    return null
  }
  const row = { ...current, ...change }
  if (cmd.sending) await db.eventOutbox.put({ ...cmd, next: { ...(cmd.next ?? {}), ...change } })
  else await db.eventOutbox.put({ ...cmd, base: row, create: { ...cmd.create, ...change } })
  await db.calendarEvents.put(row)
  return inverseOf(current, change)
}

/** Cancel a create not yet sent: its command and pending row go. False once it is in flight. */
async function cancelCreate(key: string): Promise<boolean> {
  return db.transaction('rw', [db.calendarEvents, db.eventOutbox], async () => {
    const cmd = await db.eventOutbox.get(key)
    if (!cmd?.create || cmd.sending) return false
    await db.eventOutbox.delete(key)
    await db.calendarEvents.delete(cmd.eventId)
    return true
  })
}

/** Create an event and return its Undo: it cancels the create before it is sent, and deletes the event after. */
export async function createEventUndoable(sub: CalendarSubscription, input: NewEventInput): Promise<() => Promise<void>> {
  const row = await createEvent(sub, input)
  const key = commandKey(sub.connectionId!, row.id)
  return async () => {
    if (await cancelCreate(key)) return
    if ((await db.eventOutbox.get(key))?.create) {
      await editEvent(row, { delete: true }) // in flight: the delete follows against the answered id
      return
    }
    const id = createdIds.get(row.uid)
    const now = id ? await db.calendarEvents.get(id) : undefined
    if (!now) return
    await editEvent(now, { delete: true }, Date.now() - DELETE_DELAY_MS) // Undo itself was the wait
    await flushEventEdits()
  }
}
```

- [ ] **Step 4: Handle creates in `applyQueued` and `refreshEvents`** (`web/src/lib/calendarFeeds.ts`). Replace `applyQueued` with:

```ts
/**
 * Draws the user's queued edits over fetched events (calendar-event-edits D6), so a refresh in
 * the middle of an offline edit does not undo it: a queued delete hides the event. A queued
 * create (calendar-event-create D5) is drawn again until the calendar holds its UID; it returns
 * the keys of creates that landed, for the caller to drop. A create in flight is never redrawn.
 */
export function applyQueued(events: Map<string, CalendarEvent>, commands: readonly EventCommand[]): string[] {
  const landed: string[] = []
  for (const c of commands) {
    if (c.create) {
      const uid = c.create.uid
      const arrived = [...events.values()].some((e) => e.subscriptionId === c.base.subscriptionId && e.uid === uid)
      if (arrived) {
        if (!c.sending) landed.push(c.key)
      } else if (!c.sending && !('delete' in c.patch)) events.set(c.eventId, c.base)
      continue
    }
    const ev = events.get(c.eventId)
    if (!ev) continue
    if ('delete' in c.patch) events.delete(c.eventId)
    else events.set(c.eventId, { ...ev, ...c.patch, ...c.next })
  }
  return landed
}
```

In `refreshEvents`' transaction, replace `queued = commands.length` and `applyQueued(events, commands)` with:

```ts
        const landed = applyQueued(events, commands)
        if (landed.length) await db.eventOutbox.bulkDelete(landed)
        queued = commands.length - landed.length
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `TZ=UTC npx vitest run src/lib/calendarEventCreate.test.ts src/lib/calendarEventEdits.test.ts src/lib/calendarFeeds.test.ts`
Expected: PASS.

- [ ] **Step 6: Lint and types**

Run: `npx eslint --max-warnings 0 src/lib/calendarEventEdits.ts src/lib/calendarFeeds.ts src/lib/calendarEventCreate.test.ts && npx tsc -p tsconfig.json --noEmit`
Expected: clean (known PullToSync/help.json errors aside).

- [ ] **Step 7: Commit**

```bash
git add web/src/lib/calendarEventEdits.ts web/src/lib/calendarFeeds.ts web/src/lib/calendarEventCreate.test.ts
git commit -m "web: edit, cancel and undo pending event creates (calendar-event-create D5)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01YZYgp8BEvmeyryBNasWx9p"
```

---

### Task 5: "New event here…" and the dialog

**Files:**
- Create: `web/src/app/calendar/NewEventDialog.tsx`, `web/src/app/calendar/NewEventDialog.test.tsx`
- Modify: `web/src/app/calendar/eventActions.ts` (add `createEventWithUndo`), `web/src/app/calendar/addHere.tsx` (`useAddHere`, `AddHereItems`), `web/src/app/calendarAdd.test.tsx`, `web/src/locales/messages.json` and all 13 catalogs, `scripts/ux-audit/screens.json`

**Interfaces:**
- Consumes: `useCreatableCalendars`, `createEventUndoable`, `NewEventInput` (Tasks 3–4); `AddPlace` (`addHere.tsx`); `viewerZone`, `addDaysISO` (`lib/dates`); `DAY_MINUTES`, `formatTime` (`lib/calendar`).
- Produces:
  - `newEventFields(place: AddPlace, calendars: readonly CalendarSubscription[], last: string | null): NewEventFields`
  - `newEventInput(f: NewEventFields, zone: string): NewEventInput | null`
  - `createEventWithUndo(sub: CalendarSubscription, input: NewEventInput): Promise<void>`
  - `AddHereItems({ place, onAdd, onEvent? })` — `onEvent` present only when a calendar can take a new event.

- [ ] **Step 1: Write the failing tests.** `web/src/app/calendar/NewEventDialog.test.tsx`:

```tsx
// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import type { CalendarSubscription } from '../../lib/types'
import { click, render, type, waitFor } from '../../ui/test-utils'
import NewEventDialog, { newEventFields, newEventInput } from './NewEventDialog'

const cal = (id: string, name: string): CalendarSubscription => ({ id, name, color: '', enabled: true, lastSuccessAt: 1, managed: true, connectionId: 'c1', calendarUrl: `https://x/${id}/`, editEvents: true, caps: { create: true, update: true, delete: true } })
const work = cal('s1', 'Work')
const home = cal('s2', 'Home')

beforeEach(async () => {
  await db.delete()
  await db.open()
  localStorage.clear()
  // Offline, so the create stays queued for the assertions (no request leaves the test).
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
})

describe('newEventFields and newEventInput (calendar-event-create D6, D8)', () => {
  it('newEventFields: 60 minutes from the quarter hour, clamped before midnight; all-day from a date', () => {
    expect(newEventFields({ date: '2026-11-18', start: 14 * 60 }, [work, home], null)).toMatchObject({ calendarId: 's1', date: '2026-11-18', start: '14:00', end: '15:00', allDay: false })
    expect(newEventFields({ date: '2026-11-18', start: 23 * 60 + 30 }, [work], null)).toMatchObject({ start: '23:30', end: '23:59' })
    expect(newEventFields({ date: '2026-11-18' }, [work, home], 's2')).toMatchObject({ calendarId: 's2', allDay: true })
    expect(newEventFields({ date: '2026-11-18' }, [work], 'gone')).toMatchObject({ calendarId: 's1' })
  })

  it('newEventInput: the zone on both points, an exclusive all-day end, nothing without a title or with end before start', () => {
    const f = { title: ' Dentist ', calendarId: 's1', date: '2026-11-18', start: '14:00', end: '15:00', allDay: false }
    expect(newEventInput(f, 'Europe/London')).toEqual({ summary: 'Dentist', start: { date: '2026-11-18', time: '14:00', tz: 'Europe/London' }, end: { date: '2026-11-18', time: '15:00', tz: 'Europe/London' }, allDay: false })
    expect(newEventInput({ ...f, allDay: true }, 'Europe/London')).toEqual({ summary: 'Dentist', start: { date: '2026-11-18' }, end: { date: '2026-11-19' }, allDay: true })
    expect(newEventInput({ ...f, title: '  ' }, 'UTC')).toBeNull()
    expect(newEventInput({ ...f, end: '13:00' }, 'UTC')).toBeNull()
  })
})

describe('NewEventDialog', () => {
  it('creates the event in the chosen calendar and remembers it', async () => {
    await db.calendarSubscriptions.bulkPut([work, home])
    const onClose = vi.fn()
    const r = await render(<NewEventDialog place={{ date: '2026-11-18', start: 9 * 60 }} calendars={[work, home]} onClose={onClose} />)
    const title = r.container.ownerDocument.querySelector<HTMLInputElement>('[data-new-event] input')!
    await type(title, 'Dentist')
    const select = r.container.ownerDocument.querySelector<HTMLSelectElement>('[data-new-event] select')!
    await act(async () => { select.value = 's2'; select.dispatchEvent(new Event('change', { bubbles: true })) })
    await click(r.container.ownerDocument.querySelector<HTMLButtonElement>('[data-new-event] button[type="submit"]')!)
    await waitFor(async () => (await db.eventOutbox.count()) === 1, 'the queued create')
    const [cmd] = await db.eventOutbox.toArray()
    expect(cmd.create).toMatchObject({ calendarUrl: 'https://x/s2/', summary: 'Dentist', start: { date: '2026-11-18', time: '09:00' }, end: { time: '10:00' }, allDay: false })
    expect(onClose).toHaveBeenCalled()
    expect(localStorage.getItem('opentodo.calendar.newEventCalendar')).toBe('s2')
    await r.unmount()
  })
})
```

In `web/src/app/calendarAdd.test.tsx`, inside `describe('Day and Week', …)`, add:

```tsx
  it('the add menu offers New event here… only when a calendar can take a new event', async () => {
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => !!column(r.container, '2026-11-18'), 'the grid')
    await act(async () => { column(r.container, '2026-11-18').dispatchEvent(new MouseEvent('contextmenu', at(9 * 60))) })
    await waitFor(() => !!menuItem('Add task here'), 'the menu')
    expect(menuItem('New event here')).toBeUndefined()
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    await db.calendarSubscriptions.put({ id: 's1', name: 'Work', color: '', enabled: true, lastSuccessAt: 1, managed: true, connectionId: 'c1', calendarUrl: 'https://x/cal/', editEvents: true, caps: { create: true, update: true, delete: true } })
    await act(async () => { column(r.container, '2026-11-18').dispatchEvent(new MouseEvent('contextmenu', at(14 * 60))) })
    await waitFor(() => !!menuItem('New event here'), 'the event item')
    await click(menuItem('New event here')!)
    await waitFor(() => !!document.querySelector('[data-new-event]'), 'the new event dialog')
    expect(document.querySelector<HTMLInputElement>('[data-new-event] input[type="time"]')!.value).toBe('14:00')
    await r.unmount()
  })
```

- [ ] **Step 2: Run them to verify they fail**

Run: `TZ=UTC npx vitest run src/app/calendar/NewEventDialog.test.tsx src/app/calendarAdd.test.tsx`
Expected: FAIL — `./NewEventDialog` does not exist; no "New event here" item.

- [ ] **Step 3: Add `createEventWithUndo`** to `web/src/app/calendar/eventActions.ts` (import `createEventUndoable, type NewEventInput` from `../../lib/calendarEventEdits` and `CalendarSubscription` from `../../lib/types`):

```ts
/** Create an event (calendar-event-create D8) with the toast and its Undo. */
export async function createEventWithUndo(sub: CalendarSubscription, input: NewEventInput): Promise<void> {
  try {
    const undo = await createEventUndoable(sub, input)
    showBulkToast(t('Created {title}', { title: input.summary }), null, { action: { label: t('Undo'), run: () => void undo() } })
  } catch {
    showActionToast(t('This calendar did not accept the event'))
  }
}
```

- [ ] **Step 4: Write `web/src/app/calendar/NewEventDialog.tsx`:**

```tsx
// New event here… (OpenSpec change calendar-event-create D6, D8): a small form for an event of a
// connected calendar that can take one: title, calendar (the last one used on this device), date,
// start and end (60 minutes from the place's quarter hour) or all-day. Times are the viewer's and
// are sent with the viewer's zone. Loaded only when the menu item is chosen.
import { useState, type FormEvent } from 'react'
import { DAY_MINUTES, formatTime as toHHMM } from '../../lib/calendar'
import type { NewEventInput } from '../../lib/calendarEventEdits'
import { addDaysISO, viewerZone } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { CalendarSubscription } from '../../lib/types'
import { Button, Dialog, DialogFooter, Field, Input, Select, Switch } from '../../ui'
import type { AddPlace } from './addHere'
import { createEventWithUndo } from './eventActions'

const LAST_KEY = 'opentodo.calendar.newEventCalendar'

function lastCalendar(): string | null {
  try { return localStorage.getItem(LAST_KEY) } catch { return null }
}
function rememberCalendar(id: string): void {
  try { localStorage.setItem(LAST_KEY, id) } catch { /* a private window: not remembered */ }
}

export interface NewEventFields {
  title: string
  calendarId: string
  date: string
  start: string
  end: string
  allDay: boolean
}

/** The form as it opens: the last calendar used (else the first), 60 minutes from the place, or all-day for a date. */
export function newEventFields(place: AddPlace, calendars: readonly CalendarSubscription[], last: string | null): NewEventFields {
  const calendarId = calendars.find((c) => c.id === last)?.id ?? calendars[0]?.id ?? ''
  if (place.start === undefined) return { title: '', calendarId, date: place.date, start: '09:00', end: '10:00', allDay: true }
  return { title: '', calendarId, date: place.date, start: toHHMM(place.start), end: toHHMM(Math.min(place.start + 60, DAY_MINUTES - 1)), allDay: false }
}

/** The event the form describes, or null while it is not one (no title, end not after start). */
export function newEventInput(f: NewEventFields, zone: string): NewEventInput | null {
  const summary = f.title.trim()
  if (!summary || !f.date) return null
  if (f.allDay) return { summary, start: { date: f.date }, end: { date: addDaysISO(f.date, 1) }, allDay: true }
  if (!f.start || !f.end || f.end <= f.start) return null
  return { summary, start: { date: f.date, time: f.start, tz: zone }, end: { date: f.date, time: f.end, tz: zone }, allDay: false }
}

export default function NewEventDialog({ place, calendars, onClose }: { place: AddPlace; calendars: readonly CalendarSubscription[]; onClose: () => void }) {
  const [f, setF] = useState(() => newEventFields(place, calendars, lastCalendar()))
  const input = newEventInput(f, viewerZone())
  const sub = calendars.find((c) => c.id === f.calendarId)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!input || !sub) return
    rememberCalendar(sub.id)
    void createEventWithUndo(sub, input)
    onClose()
  }
  return (
    <Dialog title={t('New event')} onClose={onClose} size="sm">
      <form className="space-y-3" data-new-event onSubmit={submit}>
        <Field label={t('Title')}><Input autoFocus value={f.title} maxLength={500} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label={t('Calendar')}>
          <Select value={f.calendarId} onChange={(e) => setF({ ...f, calendarId: e.target.value })}>
            {calendars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label={t('Date')}><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Switch checked={f.allDay} onChange={(allDay) => setF({ ...f, allDay })} label={t('All day')} />
        {!f.allDay && (
          <div className="flex gap-2">
            <Field label={t('Start')}><Input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
            <Field label={t('End')}><Input type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" disabled={!input || !sub}>{t('Create')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
```

- [ ] **Step 5: Wire the menu** in `web/src/app/calendar/addHere.tsx`. Update the header comment's item list to include "New event here… (calendar-event-create)". Imports: `lazy, Suspense` from `react`; `useCreatableCalendars` from `../../lib/calendarEventEdits`. Add above `useAddHere`:

```tsx
const NewEventDialog = lazy(() => import('./NewEventDialog'))
```

In `useAddHere`, add state and the dialog:

```tsx
  const [eventAt, setEventAt] = useState<AddPlace | null>(null)
  const calendars = useCreatableCalendars()
  const newEvent = useCallback((place: AddPlace) => { setMenu(null); setEventAt(place) }, [])
```

pass `onEvent={calendars.length ? newEvent : undefined}` to `<AddHereItems …/>`, and render after the `AddOnDayDialog` line:

```tsx
      {eventAt && calendars.length > 0 && (
        <Suspense fallback={null}>
          <NewEventDialog place={eventAt} calendars={calendars} onClose={() => setEventAt(null)} />
        </Suspense>
      )}
```

Replace `AddHereItems` with:

```tsx
/** The menu's items: Add task here…, New event here… when a calendar can take one, and on the grid the frame and the slot of that quarter hour. */
export function AddHereItems({ place, onAdd, onEvent }: { place: AddPlace; onAdd: (place: AddPlace) => void; onEvent?: (place: AddPlace) => void }) {
  const timed = place.start !== undefined
  return (
    <>
      <MenuItem label={t('Add task here…')} icon="plus" data-add-here="task" onSelect={() => onAdd(place)} />
      {onEvent && <MenuItem label={t('New event here…')} icon="calendar-clock" data-add-here="event" onSelect={() => onEvent(place)} />}
      {timed && <MenuItem label={t('New frame here…')} icon="rows-2" data-add-here="frame" onSelect={() => requestFrameAt(isoWeekday(place.date), place.start!)} />}
      {timed && <MenuItem label={t('New slot here…')} icon="layers" data-add-here="slot" onSelect={() => newSlotAt(place.date, place.start!)} />}
    </>
  )
}
```

- [ ] **Step 6: Add the strings to every catalog.** Run `node scripts/i18n/extract.mjs --write` from the repo root, then add these four entries to each catalog with this script (it appends; the catalogs are not sorted):

```bash
cat > /tmp/new-event-strings.json <<'EOF'
{
  "ar": {"New event": "حدث جديد", "New event here…": "إضافة حدث هنا…", "Created {title}": "تم إنشاء {title}", "This calendar did not accept the event": "لم يقبل هذا التقويم الحدث"},
  "cs": {"New event": "Nová událost", "New event here…": "Přidat událost sem…", "Created {title}": "Vytvořeno: {title}", "This calendar did not accept the event": "Tento kalendář událost nepřijal"},
  "de": {"New event": "Neuer Termin", "New event here…": "Termin hier hinzufügen…", "Created {title}": "{title} erstellt", "This calendar did not accept the event": "Dieser Kalender hat den Termin nicht angenommen"},
  "es": {"New event": "Nuevo evento", "New event here…": "Añadir evento aquí…", "Created {title}": "{title} creado", "This calendar did not accept the event": "Este calendario no aceptó el evento"},
  "fr": {"New event": "Nouvel événement", "New event here…": "Ajouter un événement ici…", "Created {title}": "{title} créé", "This calendar did not accept the event": "Ce calendrier n’a pas accepté l’événement"},
  "it": {"New event": "Nuovo evento", "New event here…": "Aggiungi evento qui…", "Created {title}": "{title} creato", "This calendar did not accept the event": "Questo calendario non ha accettato l’evento"},
  "ja": {"New event": "新しい予定", "New event here…": "ここに予定を追加…", "Created {title}": "{title} を作成しました", "This calendar did not accept the event": "このカレンダーは予定を受け付けませんでした"},
  "nl": {"New event": "Nieuwe afspraak", "New event here…": "Afspraak hier toevoegen…", "Created {title}": "{title} aangemaakt", "This calendar did not accept the event": "Deze agenda heeft de afspraak niet geaccepteerd"},
  "pl": {"New event": "Nowe wydarzenie", "New event here…": "Dodaj wydarzenie tutaj…", "Created {title}": "Utworzono: {title}", "This calendar did not accept the event": "Ten kalendarz nie przyjął wydarzenia"},
  "pt": {"New event": "Novo evento", "New event here…": "Adicionar evento aqui…", "Created {title}": "{title} criado", "This calendar did not accept the event": "Este calendário não aceitou o evento"},
  "ru": {"New event": "Новое событие", "New event here…": "Добавить событие сюда…", "Created {title}": "Создано: {title}", "This calendar did not accept the event": "Этот календарь не принял событие"},
  "tr": {"New event": "Yeni etkinlik", "New event here…": "Buraya etkinlik ekle…", "Created {title}": "{title} oluşturuldu", "This calendar did not accept the event": "Bu takvim etkinliği kabul etmedi"},
  "zh": {"New event": "新建事件", "New event here…": "在此添加事件…", "Created {title}": "已创建{title}", "This calendar did not accept the event": "此日历未接受该事件"}
}
EOF
node -e "const fs=require('fs');const add=JSON.parse(fs.readFileSync('/tmp/new-event-strings.json','utf8'));for(const [l,m] of Object.entries(add)){const p='web/src/locales/'+l+'.json';const c=JSON.parse(fs.readFileSync(p,'utf8'));Object.assign(c,m);fs.writeFileSync(p,JSON.stringify(c,null,2)+'\n')}"
node scripts/i18n-check.mjs
```

Expected: the check passes with no missing or stale entry for any catalog.

- [ ] **Step 7: Register the dialog with the UX audit.** In `scripts/ux-audit/screens.json`, after the `event-editor` entry, add:

```json
 {
  "id": "new-event-dialog",
  "route": "week",
  "kind": "overlay",
  "seed": "layout-check",
  "frequency": "rare",
  "core": false,
  "layoutCheck": null,
  "layoutCheckReason": "the New event dialog of a connected calendar that can take new events (calendar-event-create); the seeded server has no connected calendar, so the tour cannot open it",
  "on": "week",
  "tour": false
 },
```

- [ ] **Step 8: Run the tests and checks**

Run (from `web/`): `TZ=UTC npx vitest run src/app/calendar/NewEventDialog.test.tsx src/app/calendarAdd.test.tsx src/lib/calendarEventCreate.test.ts && npx eslint --max-warnings 0 src/app/calendar/NewEventDialog.tsx src/app/calendar/NewEventDialog.test.tsx src/app/calendar/addHere.tsx src/app/calendar/eventActions.ts src/app/calendarAdd.test.tsx && npx tsc -p tsconfig.json --noEmit && npm run --silent knip && npm run build && cd .. && make bundle-budget ux-audit`
Expected: PASS; knip reports nothing new; the bundle budget passes without raising `web/bundle-budget.json` (note the gzip delta of the first load and of the calendar chunk for the report).

- [ ] **Step 9: Commit**

```bash
git add web/src/app/calendar/NewEventDialog.tsx web/src/app/calendar/NewEventDialog.test.tsx web/src/app/calendar/addHere.tsx web/src/app/calendar/eventActions.ts web/src/app/calendarAdd.test.tsx web/src/locales scripts/ux-audit/screens.json
git commit -m "web: New event here… in the calendar's add menu (calendar-event-create D8)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01YZYgp8BEvmeyryBNasWx9p"
```

---

### Task 6: Guides, changelog and the change's task list

**Files:**
- Modify: `docs/calendar-sync.md` (section "Edit your calendar's events", line ~162), `docs/calendar-views.md` (where adding with the pointer is described), `openspec/changes/calendar-event-create/tasks.md`
- Create: `changelog.d/Added/calendar-event-create.md`

- [ ] **Step 1: Guide text.** In `docs/calendar-sync.md`, after the keyboard bullet of "Edit your calendar's events", add:

```markdown
- **Create** an event: right-click an empty place in Day, Week or Month (or press and hold on a touch screen) and choose **New event here…**. Give it a title, pick the calendar (OpenTodo remembers the last one), and set the times or **All day**. It is offered for the calendars you show whose account lets you add events. A new event has no guests and does not repeat. Offline, it shows at once as saving and is created when the device is back online; creating it again after a lost connection never makes a second copy.
```

In `docs/calendar-views.md`, where the add menu's items are listed, add **New event here…** with one sentence linking to `calendar-sync.md#edit-your-calendars-events`.

- [ ] **Step 2: Changelog fragment** `changelog.d/Added/calendar-event-create.md`:

```markdown
- **Create events in your connected calendars from the calendar view.** Right-click an empty place in Day, Week or Month and choose **New event here…** to add an event to a calendar you show with **Edit events in OpenTodo** on; it works offline and never makes a second copy when sent again.
```

- [ ] **Step 3: Tick the change's tasks.** In `openspec/changes/calendar-event-create/tasks.md`, tick every box whose work Tasks 1–6 did (`- [ ]` → `- [x]`).

- [ ] **Step 4: Run the docs, repo and spec checks**

Run: `make docs-check repo-check && npx -y @fission-ai/openspec@1.13.2 validate calendar-event-create`
Expected: PASS and "Change 'calendar-event-create' is valid".

- [ ] **Step 5: Run everything touched once more**

Run: `go test ./internal/... -count=1` and (from `web/`) `TZ=UTC npx vitest run src/lib/calendarEventCreate.test.ts src/lib/calendarEventEdits.test.ts src/lib/calendarFeeds.test.ts src/app/calendar src/app/calendarAdd.test.tsx`
Expected: PASS (compare any failure with `origin/main` before touching it: macOS-only failures exist).

- [ ] **Step 6: Commit and push**

```bash
git add docs/calendar-sync.md docs/calendar-views.md changelog.d/Added/calendar-event-create.md openspec/changes/calendar-event-create/tasks.md
git commit -m "docs: creating events in connected calendars (calendar-event-create)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01YZYgp8BEvmeyryBNasWx9p"
git push
```
