package calsync

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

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
	switch {
	case !ValidUID(req.Event.UID):
		return nil, refuse(CodeInvalid, "uid: send a lower-case UUID")
	case req.Event.When.Start.T.IsZero() || req.Event.When.End.T.IsZero():
		return nil, refuse(CodeInvalid, "start: send when the event starts and ends")
	}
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
