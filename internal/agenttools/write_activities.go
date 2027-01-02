package agenttools

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"strconv"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/measures"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// create_activity and log_activity (OpenSpec change activities, D7): an
// activity is a task with habit and habit_activity set; a log is the caller's
// own tally of the day, as the app writes it.

func init() {
	register(tool{def: func(Caller) Definition {
		return writeDef("create_activity", "Create an activity",
			"Create an activity: something the user logs in amounts whenever it happens (a takeaway, 20 g of chocolate, £50 saved), not a habit. "+
				"serving is what one log adds by default. Each effect adds amount per unit logged to a counted measure (see list_measures) "+
				"or to an Average goal's daily value (a goal whose value comes from activities).",
			object([]string{"title"}, map[string]any{
				"id":         chosenIDProp,
				"section_id": map[string]any{"type": "string", "description": "Activity section ID from list_activities."},
				"title":      map[string]any{"type": "string", "maxLength": 140},
				"unit":       map[string]any{"type": "string", "maxLength": 40, "description": "g, £, cups… Empty for a count."},
				"serving":    map[string]any{"type": "number", "exclusiveMinimum": 0, "default": 1, "description": "The usual amount one log adds."},
				"icon":       map[string]any{"type": "string", "description": "An icon name (see list_icons)."},
				"effects": map[string]any{"type": "array", "maxItems": 20, "items": object([]string{"target_kind", "target_id", "amount"}, map[string]any{
					"target_kind": map[string]any{"type": "string", "enum": []string{"measure", "goal"}},
					"target_id":   map[string]any{"type": "string"},
					"amount":      map[string]any{"type": "number", "description": "Added per unit logged; negative to take away. Not zero."},
				})},
			}), false, false, []string{"title", "unit"}, false)
	}, plan: (*Registry).planCreateActivity})
	register(tool{def: func(Caller) Definition {
		return writeDef("log_activity", "Log an activity",
			"Log an activity (see list_activities) by id or by name: amount is added to the day (default: its usual serving); "+
				"set_total sets the day's total instead. A day after today is refused. The answer gives the day's new total.",
			object(nil, map[string]any{
				"id":        map[string]any{"type": "string", "description": "Activity id. Give id or name."},
				"name":      map[string]any{"type": "string", "description": "The activity's name or the start of a word in it (\"choc\"); refused when it matches more than one, and on an end-to-end encrypted account."},
				"amount":    map[string]any{"type": "number", "exclusiveMinimum": 0, "description": "Added to the day. Default: the usual serving."},
				"set_total": map[string]any{"type": "number", "minimum": 0, "description": "The day's total, instead of adding."},
				"note":      map[string]any{"type": "string", "maxLength": 2000, "description": "A note on the log (what it was: \"salmon at the salad bar\")."},
				"log_id":    map[string]any{"type": "string", "description": "Optional id (a UUID) you choose for the new log; refused as conflict when anything already has it."},
				"habit":     map[string]any{"type": "string", "description": "A habit id (see list_habits): the log goes inside that habit's check-in on the log's day (\"Fish 150 g at Salad bar\"), still counting as any log. Refused when the habit has no done or tiny check-in that day, and with set_total."},
				"date":      map[string]any{"type": "string", "format": "date", "description": "Local day, YYYY-MM-DD. Default: today in timezone."},
				"timezone":  timezoneProp,
			}), false, false, []string{"note"}, false)
	}, plan: (*Registry).planLogActivity})
}

func (r *Registry) planCreateActivity(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "id", "title", "unit", "serving", "icon", "effects", "section_id"); err != nil {
		return Plan{}, err
	}
	title, _, err := a.contentText(c, "title", true, 140)
	if err != nil {
		return Plan{}, err
	}
	unit, _, err := a.contentText(c, "unit", false, 40)
	if err != nil {
		return Plan{}, err
	}
	icon, err := a.str("icon")
	if err != nil {
		return Plan{}, err
	}
	serving := 1.0
	if v, has := a["serving"]; has {
		if json.Unmarshal(v, &serving) != nil || !(serving > 0) || math.IsInf(serving, 0) {
			return Plan{}, argErr("serving: must be a number above zero")
		}
	}
	var effects []args
	if _, has := a["effects"]; has {
		if effects, err = a.items("effects"); err != nil {
			return Plan{}, err
		}
	}
	d, err := r.loadActivities(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	id, err := a.chosenID("")
	if err != nil {
		return Plan{}, err
	}
	chosen := id != ""
	if !chosen {
		id = ids.New()
	}
	now := stamp()
	patch := map[string]json.RawMessage{"title": raw(title), "description": raw(""), "project_id": nullRaw, "parent_id": nullRaw,
		"priority": raw(4), "due": nullRaw, "labels": raw([]string{}), "position": raw(now), "habit": raw(true), "habit_activity": raw(true),
		"habit_unit": raw(unit), "habit_step": raw(serving), "habit_icon": raw(icon), "created_at": raw(now), "completed_at": nullRaw, "deleted_at": nullRaw}
	if err := r.assignActivitySection(ctx, c, a, patch); err != nil {
		return Plan{}, err
	}
	cs := ChangeSet{{Entity: "task", EntityID: id, Create: true, Patch: patch}}
	var made []map[string]any
	for i, e := range effects {
		p := "effects[" + strconv.Itoa(i) + "]."
		kind, err := e.str("target_kind")
		if err != nil {
			return Plan{}, argErr(p + err.Error())
		}
		target, err := e.str("target_id")
		if err != nil {
			return Plan{}, argErr(p + err.Error())
		}
		var amount float64
		if json.Unmarshal(e["amount"], &amount) != nil || amount == 0 || math.IsInf(amount, 0) || math.IsNaN(amount) {
			return Plan{}, argErr(p + "amount: must be a number other than zero")
		}
		switch kind {
		case "measure":
			m := d.measures[target]
			if m == nil {
				return Plan{}, notFound("measure", []string{target})
			}
			if m.String("kind") != measures.KindCounted {
				return Plan{}, argErr(p + "target_id: only a counted measure adds what activities move")
			}
		case "goal":
			if d.goals[target] == nil {
				return Plan{}, notFound("goal", []string{target})
			}
		default:
			return Plan{}, argErr(p + "target_kind: must be measure or goal")
		}
		eid := ids.New()
		cs = append(cs, Change{Entity: "effect", EntityID: eid, Create: true, Patch: map[string]json.RawMessage{
			"source_kind": raw("activity"), "source_id": raw(id), "target_kind": raw(kind), "target_id": raw(target), "amount": raw(amount),
			"position": raw(now + int64(i)), "created_at": raw(now), "deleted_at": nullRaw}})
		made = append(made, map[string]any{"id": eid, "target_kind": kind, "target_id": target, "amount": amount})
	}
	if chosen {
		if err := r.claimIDs(ctx, c, cs, map[string]bool{id: true}); err != nil {
			return Plan{}, err
		}
	}
	if made == nil {
		made = []map[string]any{}
	}
	item := map[string]any{"id": id, "untrusted_text": map[string]any{"title": title, "unit": unit}, "serving": serving, "effects": made, "status": "created"}
	return Plan{Result: result("create_activity", []map[string]any{item}, 1), Changes: cs, Count: 1}, nil
}

func activitySection(e opsync.Entity) bool {
	return e != nil && !e.Deleted() && (e.String("tab") == "activities" || e.String("tab") == "")
}

func (r *Registry) assignActivitySection(ctx context.Context, c Caller, a args, patch map[string]json.RawMessage) error {
	if !a.present("section_id") {
		return nil
	}
	id, err := a.str("section_id")
	if err != nil {
		return err
	}
	if id != "" {
		e, err := r.get(ctx, c.UserID, "tracker_section", id)
		if err != nil {
			return err
		}
		if !activitySection(e) {
			return notFound("activity section", []string{id})
		}
	}
	patch["tracker_section_id"] = raw(nullable(id))
	return nil
}

func init() {
	register(tool{def: func(Caller) Definition {
		return writeDef("update_activity", "Edit an activity", "Edit an activity from list_activities. Use an empty section_id to ungroup. Existing logs are not converted.", object([]string{"id"}, map[string]any{
			"id": map[string]any{"type": "string"}, "section_id": map[string]any{"type": "string"},
			"title": map[string]any{"type": "string", "maxLength": 140}, "unit": map[string]any{"type": "string", "maxLength": 40},
			"serving": map[string]any{"type": "number", "exclusiveMinimum": 0},
		}), false, true, []string{"title", "unit"}, false)
	}, plan: (*Registry).planUpdateActivity})
}

func (r *Registry) planUpdateActivity(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "id", "title", "unit", "serving", "section_id"); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	d, err := r.loadActivities(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	cur, err := d.resolveActivity(c, id, "")
	if err != nil {
		return Plan{}, err
	}
	patch := map[string]json.RawMessage{}
	if err := r.assignActivitySection(ctx, c, a, patch); err != nil {
		return Plan{}, err
	}
	for _, f := range []struct {
		key, field string
		limit      int
	}{{"title", "title", 140}, {"unit", "habit_unit", 40}} {
		if a.present(f.key) {
			text, _, err := a.contentText(c, f.key, f.key == "title", f.limit)
			if err != nil {
				return Plan{}, err
			}
			patch[f.field] = raw(text)
		}
	}
	if a.present("serving") {
		var n float64
		if json.Unmarshal(a["serving"], &n) != nil || n <= 0 {
			return Plan{}, argErr("serving: expected a positive number")
		}
		patch["habit_step"] = raw(n)
	}
	if len(patch) == 0 {
		return Plan{}, argErr("provide an activity field")
	}
	cs := ChangeSet{{Entity: "task", EntityID: id, Patch: patch, Base: base(cur, patch)}}
	return Plan{Changes: cs, Count: 1, Result: result("update_activity", []map[string]any{{"id": id, "status": "updated"}}, 1)}, nil
}

// resolveActivity finds the activity an id or a name names (D7).
func (d *activityData) resolveActivity(c Caller, id, name string) (opsync.Entity, error) {
	if id != "" {
		for _, t := range d.activities() {
			if t.String("id") == id {
				return t, nil
			}
		}
		return nil, notFound("activity", []string{id})
	}
	if strings.TrimSpace(name) == "" {
		return nil, argErr("id, name: give the activity's id or name")
	}
	if c.Encrypted {
		return nil, toolErr("invalid_input", "name: this account uses end-to-end encryption, so the server cannot read activity names; log by id (see list_activities); nothing was changed")
	}
	match, ambiguous, ok := habits.MatchActivity(name, d.activities())
	if len(ambiguous) > 0 {
		return nil, &ToolError{Code: "invalid_input", Message: "name: matches more than one activity (" + strings.Join(ambiguous, ", ") + "); give the id or a longer name; nothing was changed",
			Data: map[string]any{"matches": ambiguous}}
	}
	if !ok {
		return nil, notFound("activity", []string{name})
	}
	return match, nil
}

func (r *Registry) planLogActivity(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "id", "name", "amount", "set_total", "date", "note", "log_id", "habit", "timezone"); err != nil {
		return Plan{}, err
	}
	// A chosen log id lets `ot mcp --decrypt` seal the note for that log before the call.
	logID := ""
	if lid, has := a["log_id"]; has {
		var err error
		if logID, err = (args{"id": lid}).chosenID("log_"); err != nil {
			return Plan{}, err
		}
	}
	note, _, err := a.contentText(c, "note", false, 2000)
	if err != nil {
		return Plan{}, err
	}
	note = strings.TrimSpace(note)
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	name, err := a.str("name")
	if err != nil {
		return Plan{}, err
	}
	read := func(key string) (float64, bool, error) {
		v, has := a[key]
		if !has {
			return 0, false, nil
		}
		var n float64
		// JSON null decodes as zero without an error: it is no amount (PR #78 review).
		null := strings.TrimSpace(string(v)) == "null"
		if null || json.Unmarshal(v, &n) != nil || math.IsInf(n, 0) || n < 0 || (key == "amount" && n == 0) {
			if key == "amount" {
				return 0, false, argErr("amount: must be a number above zero")
			}
			return 0, false, argErr("set_total: must be zero or more")
		}
		return n, true, nil
	}
	amount, hasAmount, err := read("amount")
	if err != nil {
		return Plan{}, err
	}
	total, hasTotal, err := read("set_total")
	if err != nil {
		return Plan{}, err
	}
	if hasAmount && hasTotal {
		return Plan{}, argErr("amount: give amount or set_total, not both")
	}
	if hasTotal && note != "" {
		return Plan{}, argErr("note: a note goes on a log; give it with amount, not set_total")
	}
	habitID, err := habitArg(a, hasTotal)
	if err != nil {
		return Plan{}, err
	}
	today, _, err := r.habitToday(ctx, c.UserID, a)
	if err != nil {
		return Plan{}, err
	}
	date, err := a.date("date")
	if err != nil {
		return Plan{}, err
	}
	if date == "" {
		date = today
	}
	d, err := r.loadActivities(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	d.apply(overlay)
	t, err := d.resolveActivity(c, id, name)
	if err != nil {
		return Plan{}, err
	}
	if !hasAmount {
		amount = habits.Serving(t)
	}
	checkin, err := d.checkinOf(habitID, date)
	if err != nil {
		return Plan{}, err
	}
	var exact *float64
	if hasTotal {
		exact = &total
	}
	device := "server"
	if c.TokenID != "" {
		device = "token:" + c.TokenID
	}
	aid := t.String("id")
	d.tallies = habits.EffectiveTallies(d.snap.tasks, d.effects, d.tallies)
	writes, sum, err := habits.PlanActivityLog(aid, t, d.tallies, date, amount, exact, device, stamp(), today)
	switch {
	case errors.Is(err, habits.ErrFuture):
		return Plan{}, toolErr("invalid_input", "date: a day after today cannot be logged; nothing was changed")
	case errors.Is(err, habits.ErrBadAmount):
		return Plan{}, argErr("amount: must be a number above zero")
	case err != nil:
		return Plan{}, err
	}
	byID := map[string]opsync.Entity{}
	for _, x := range d.tallies {
		byID[x.String("id")] = x
	}
	var cs ChangeSet
	for _, w := range writes {
		if w.Entity == "habit_tally" && w.Create {
			if note != "" {
				w.Patch["note"] = raw(note)
			}
			if checkin != "" {
				w.Patch["checkin_id"] = raw(checkin)
			}
			if logID != "" {
				w.ID = logID
			}
		}
		ch := Change{Entity: w.Entity, EntityID: w.ID, Create: w.Create, Patch: w.Patch}
		if cur := byID[w.ID]; cur != nil && !w.Create {
			ch.Base = base(cur, w.Patch)
		}
		cs = append(cs, ch)
	}
	if !hasTotal {
		// Direct logs keep separate entries but share the habit's remaining amount (offline-actions D2).
		extra, err := r.checkLinkedHabits(ctx, c, d, aid, date, today, habits.ActivityCheckIn+ids.New(), map[string]bool{})
		if err != nil {
			return Plan{}, err
		}
		cs = append(cs, extra...)
	}
	if logID != "" {
		if err := r.claimIDs(ctx, c, cs, map[string]bool{logID: true}); err != nil {
			return Plan{}, err
		}
	}
	item := map[string]any{"id": aid, "untrusted_text": map[string]any{"title": habitText(t, "title"), "unit": habitText(t, "habit_unit")},
		"serving": habits.Serving(t), "date": date, "total": sum, "status": "logged"}
	if checkin != "" {
		item["checkin_id"] = checkin
	}
	return Plan{Result: result("log_activity", []map[string]any{item}, 1), Changes: cs, Count: 1}, nil
}

// PlanActivityLog plans POST /api/v1/activities/{id}/log and
// /api/v1/activities/log (id "" with name in the body) for a session or token caller.
func (r *Registry) PlanActivityLog(ctx context.Context, userID, tokenID string, encrypted bool, id string, body json.RawMessage) (Plan, error) {
	a, err := parseArgs(body)
	if err != nil {
		return Plan{}, err
	}
	if id != "" {
		a["id"] = raw(id)
	}
	if encrypted && a.plainContent("note") {
		return Plan{}, encryptionErr()
	}
	direct := *r
	direct.exclusions = nil
	return direct.planLogActivity(ctx, Caller{UserID: userID, TokenID: tokenID, Scope: "full", Encrypted: encrypted}, a, nil)
}

// PlanActivityCreate plans POST /api/v1/activities for a session or token caller.
func (r *Registry) PlanActivityCreate(ctx context.Context, userID, tokenID string, encrypted bool, body json.RawMessage) (Plan, error) {
	a, err := parseArgs(body)
	if err != nil {
		return Plan{}, err
	}
	if encrypted && (a.plainContent("title") || a.plainContent("unit")) {
		return Plan{}, encryptionErr()
	}
	direct := *r
	direct.exclusions = nil
	return direct.planCreateActivity(ctx, Caller{UserID: userID, TokenID: tokenID, Scope: "full", Encrypted: encrypted}, a, nil)
}

// checkinOf is the check-in record a log goes inside (checkin-activities):
// the habit's done or tiny check-in on date; none when no habit is given.
func (d *activityData) checkinOf(habitID, date string) (string, error) {
	if habitID == "" {
		return "", nil
	}
	// An ended habit still holds its last check-ins (PR 218 review); KeptRecord asks for one that day.
	row := d.snap.task(habitID)
	if row == nil || !d.snap.visible(row, true) {
		return "", notFound("task", []string{habitID})
	}
	if _, ok := habits.Rule(row); !ok || !habits.IsHabit(row) || habits.IsActivity(row) {
		return "", toolErr("not_a_habit", "habit: the task is not a habit; nothing was changed")
	}
	checkin := habits.KeptRecord(habitID, row, d.snap.tasks, date)
	if checkin == "" {
		return "", toolErr("invalid_input", "habit: it has no done or tiny check-in on "+date+"; check it in first (log_habit); nothing was changed")
	}
	return checkin, nil
}

func habitArg(a args, hasTotal bool) (string, error) {
	id, err := a.str("habit")
	if err == nil && hasTotal && id != "" {
		err = argErr("habit: a log goes inside a check-in; give it with amount, not set_total")
	}
	return id, err
}
