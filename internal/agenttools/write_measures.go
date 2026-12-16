package agenttools

import (
	"bytes"
	"context"
	"encoding/json"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/measures"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// record_measure and create_measure (OpenSpec change measures, D7): the
// readings and measures the app writes.

func init() {
	register(tool{def: func(Caller) Definition {
		return writeDef("record_measure", "Record a measure",
			"Record a reading of a measure (see list_measures), by id or by name. A read measure (body weight) takes the value. "+
				"A counted measure (savings) has its value set, or with add true the value is an amount added to it (negative for a withdrawal). "+
				"An automatic measure is recorded by OpenTodo and is refused. value is a number or text in the measure's terms (81.6, £50, 7h 20m, 40%). "+
				"A day after today is refused. The answer gives the measure's new value.",
			object([]string{"value"}, map[string]any{
				"id":         map[string]any{"type": "string", "description": "Measure id. Give id or name."},
				"name":       map[string]any{"type": "string", "description": "The measure's name or the start of a word in it (\"squat\"); refused when it matches more than one."},
				"value":      map[string]any{"type": "string", "description": "The reading or amount, in the measure's terms: 81.6, £50, 7h 20m, 40%."},
				"add":        map[string]any{"type": "boolean", "default": false, "description": "A counted measure only: add value to it instead of setting it."},
				"date":       map[string]any{"type": "string", "format": "date", "description": "Local day, YYYY-MM-DD. Default: today in timezone."},
				"note":       map[string]any{"type": "string", "maxLength": 2000, "description": "A note on the reading."},
				"reading_id": map[string]any{"type": "string", "description": "Optional id (a UUID) you choose for the new reading; refused as conflict when anything already has it."},
				"timezone":   timezoneProp,
			}), false, false, []string{"note"}, false)
	}, plan: (*Registry).planRecordMeasure})
	register(tool{def: func(Caller) Definition {
		return writeDef("create_measure", "Create a measure",
			"Create a measure: a number the user tracks. kind read (the latest reading counts, such as body weight), counted (a running sum, such as savings) "+
				"or automatic (OpenTodo records one reading a day from the user's tasks: auto_source inbox, overdue, open, done7, share7 (percent of the week's completed tasks), "+
				"minutes7 (minutes tracked) in a scope of all, project, label or view; or since: days since the habit auto_target_id was last kept, optionally with a note containing auto_match).",
			object([]string{"title"}, map[string]any{
				"id":              chosenIDProp,
				"title":           map[string]any{"type": "string", "maxLength": 140},
				"unit":            map[string]any{"type": "string", "maxLength": 40, "description": "kg, km, £, steps… A currency symbol shows before the number."},
				"kind":            map[string]any{"type": "string", "enum": []string{measures.KindRead, measures.KindCounted, measures.KindAutomatic}, "default": measures.KindRead},
				"format":          map[string]any{"type": "string", "enum": []string{measures.FormatNumber, measures.FormatDuration, measures.FormatPercent}, "default": measures.FormatNumber, "description": "duration values are minutes."},
				"places":          map[string]any{"type": "integer", "minimum": 0, "maximum": 3, "default": 1, "description": "Decimal places shown for a number."},
				"direction":       map[string]any{"type": "string", "enum": []string{"up", "down"}, "default": "up", "description": "Whether higher (up) or lower (down) is better."},
				"auto_source":     map[string]any{"type": "string", "enum": measures.Sources},
				"auto_scope_kind": map[string]any{"type": "string", "enum": measures.Scopes, "default": measures.ScopeAll},
				"auto_scope_id":   map[string]any{"type": "string", "description": "The project, label or saved view id of the scope."},
				"auto_target_id":  map[string]any{"type": "string", "description": "since: the habit id."},
				"auto_match":      map[string]any{"type": "string", "maxLength": 100, "description": "since: count only logs whose note contains this word."},
			}), false, false, []string{"title", "unit", "auto_match"}, false)
	}, plan: (*Registry).planCreateMeasure})
}

// resolveMeasure finds the measure an id or a name names (D7): an exact name
// first, else the one whose name or a word of it starts with the text.
func (d *measureData) resolveMeasure(id, name string) (opsync.Entity, error) {
	if id != "" {
		if m := d.measure(id); m != nil {
			return m, nil
		}
		return nil, notFound("measure", []string{id})
	}
	q := strings.ToLower(strings.TrimSpace(name))
	if q == "" {
		return nil, argErr("id, name: give the measure's id or name")
	}
	var exact, loose []opsync.Entity
	for _, m := range d.measures {
		title := m.String("title")
		if m.Deleted() || e2ee.IsCiphertext(title) {
			continue
		}
		t := strings.ToLower(title)
		if t == q {
			exact = append(exact, m)
			continue
		}
		if strings.HasPrefix(t, q) || slices.ContainsFunc(strings.Fields(t), func(w string) bool { return strings.HasPrefix(w, q) }) {
			loose = append(loose, m)
		}
	}
	if len(exact) == 1 {
		return exact[0], nil
	}
	matches := append(exact, loose...)
	switch len(matches) {
	case 0:
		return nil, notFound("measure", []string{name})
	case 1:
		return matches[0], nil
	}
	var names []string
	for _, m := range matches {
		names = append(names, m.String("title"))
	}
	return nil, &ToolError{Code: "invalid_input", Message: "name: matches more than one measure (" + strings.Join(names, ", ") + "); give the id or a longer name; nothing was changed",
		Data: map[string]any{"matches": names}}
}

func (r *Registry) planRecordMeasure(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "id", "name", "value", "add", "date", "note", "reading_id", "timezone"); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	name, err := a.str("name")
	if err != nil {
		return Plan{}, err
	}
	add, err := a.boolean("add")
	if err != nil {
		return Plan{}, err
	}
	note, _, err := a.contentText(c, "note", false, 2000)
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
	if date > today {
		return Plan{}, toolErr("invalid_input", "date: a day after today cannot be recorded; nothing was changed")
	}
	d, err := r.loadMeasures(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	m, err := d.resolveMeasure(id, name)
	if err != nil {
		return Plan{}, err
	}
	kind := m.String("kind")
	if kind == "" {
		kind = measures.KindRead
	}
	if kind == measures.KindAutomatic {
		return Plan{}, toolErr("invalid_input", "measure: "+m.String("title")+" is automatic: OpenTodo records it; nothing was changed")
	}
	if add && kind != measures.KindCounted {
		return Plan{}, argErr("add: only a counted measure takes an amount")
	}
	value, ok := measureValueArg(a["value"], m)
	if !ok {
		return Plan{}, argErr("value: not a number in the measure's terms (81.6, £50, 7h 20m, 40%)")
	}
	if add && value == 0 {
		return Plan{}, argErr("value: an amount cannot be zero")
	}
	mode := ""
	if kind == measures.KindCounted && !add {
		mode = measures.ModeSet
	}
	// A chosen reading id lets `ot mcp --decrypt` seal the note for it before the call.
	entryID := ""
	if rid, has := a["reading_id"]; has {
		if entryID, err = (args{"id": rid}).chosenID("reading_"); err != nil {
			return Plan{}, err
		}
	}
	chosen := entryID != ""
	if !chosen {
		entryID = ids.New()
	}
	now := r.now().UnixMilli()
	patch := map[string]json.RawMessage{"goal_id": raw(""), "measure_id": raw(m.String("id")), "date": raw(date), "value": raw(value),
		"mode": raw(mode), "note": raw(note), "created_at": raw(now), "deleted_at": raw(nil)}
	rs := append(slices.Clone(d.readings[m.String("id")]), measures.Reading{ID: entryID, Date: date, Value: value, Mode: mode, CreatedAt: now})
	measures.Sort(rs)
	view := measureView(m, rs, today)
	item := map[string]any{"id": entryID, "measure_id": m.String("id"), "untrusted_text": view["untrusted_text"], "date": date, "value": value,
		"new_value": view["value"], "new_display": view["display"], "status": "recorded"}
	cs := ChangeSet{{Entity: "goal_metric_entry", EntityID: entryID, Create: true, Patch: patch}}
	if chosen {
		if err := r.claimIDs(ctx, c, cs, map[string]bool{entryID: true}); err != nil {
			return Plan{}, err
		}
	}
	return Plan{Result: result("record_measure", []map[string]any{item}, 1), Changes: cs, Count: 1}, nil
}

// measureValueArg reads a value given as a number or as text in the measure's terms.
func measureValueArg(v json.RawMessage, m opsync.Entity) (float64, bool) {
	// JSON null decodes as zero without an error: a reading needs a value.
	if t := bytes.TrimSpace(v); len(t) == 0 || string(t) == "null" {
		return 0, false
	}
	var n float64
	if json.Unmarshal(v, &n) == nil {
		return n, true
	}
	var s string
	if json.Unmarshal(v, &s) != nil {
		return 0, false
	}
	unit := m.String("unit")
	if e2ee.IsCiphertext(unit) {
		unit = ""
	}
	format := m.String("format")
	if format == "" {
		format = measures.FormatNumber
	}
	return measures.Parse(format, unit, s)
}

func (r *Registry) planCreateMeasure(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "id", "title", "unit", "kind", "format", "places", "direction", "auto_source", "auto_scope_kind", "auto_scope_id", "auto_target_id", "auto_match"); err != nil {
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
	match, _, err := a.contentText(c, "auto_match", false, 100)
	if err != nil {
		return Plan{}, err
	}
	enum := func(name, def string, allowed []string) (string, error) {
		v, err := a.str(name)
		if err != nil {
			return "", err
		}
		if v == "" {
			return def, nil
		}
		if !slices.Contains(allowed, v) {
			return "", argErr(name + ": must be one of " + strings.Join(allowed, ", "))
		}
		return v, nil
	}
	kind, err := enum("kind", measures.KindRead, []string{measures.KindRead, measures.KindCounted, measures.KindAutomatic})
	if err != nil {
		return Plan{}, err
	}
	format, err := enum("format", measures.FormatNumber, []string{measures.FormatNumber, measures.FormatDuration, measures.FormatPercent})
	if err != nil {
		return Plan{}, err
	}
	direction, err := enum("direction", "up", []string{"up", "down"})
	if err != nil {
		return Plan{}, err
	}
	source, err := enum("auto_source", "", measures.Sources)
	if err != nil {
		return Plan{}, err
	}
	scope, err := enum("auto_scope_kind", "", measures.Scopes)
	if err != nil {
		return Plan{}, err
	}
	places, has, err := a.integer("places")
	if err != nil {
		return Plan{}, err
	}
	if !has {
		places = 1
	}
	if places < 0 || places > 3 {
		return Plan{}, argErr("places: must be 0 to 3")
	}
	scopeID, err := a.str("auto_scope_id")
	if err != nil {
		return Plan{}, err
	}
	target, err := a.str("auto_target_id")
	if err != nil {
		return Plan{}, err
	}
	if source != "" && source != measures.SourceInbox && source != measures.SourceSince && scope == "" {
		scope = measures.ScopeAll
	}
	if field, why := measures.CheckAuto(kind, source, scope, scopeID, target); field != "" {
		return Plan{}, argErr(field + ": " + why)
	}
	id, err := a.chosenID("")
	if err != nil {
		return Plan{}, err
	}
	chosen := id != ""
	if !chosen {
		id = ids.New()
	}
	patch := map[string]json.RawMessage{"title": raw(title), "unit": raw(unit), "kind": raw(kind), "format": raw(format), "places": raw(places),
		"direction": raw(direction), "auto_source": raw(source), "auto_scope_kind": raw(scope), "auto_match": raw(match),
		"created_at": raw(r.now().UnixMilli()), "deleted_at": raw(nil)}
	if scopeID != "" {
		patch["auto_scope_id"] = raw(scopeID)
	}
	if target != "" {
		patch["auto_target_id"] = raw(target)
	}
	item := map[string]any{"id": id, "untrusted_text": map[string]any{"title": title}, "kind": kind, "status": "created"}
	cs := ChangeSet{{Entity: "measure", EntityID: id, Create: true, Patch: patch}}
	if chosen {
		if err := r.claimIDs(ctx, c, cs, map[string]bool{id: true}); err != nil {
			return Plan{}, err
		}
	}
	return Plan{Result: result("create_measure", []map[string]any{item}, 1), Changes: cs, Count: 1}, nil
}

// PlanMeasureReading plans POST /api/v1/measures/{id}/readings (id may be
// "" with name in the body) for a session or token caller.
func (r *Registry) PlanMeasureReading(ctx context.Context, userID, tokenID string, encrypted bool, id string, body json.RawMessage) (Plan, error) {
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
	return direct.planRecordMeasure(ctx, Caller{UserID: userID, TokenID: tokenID, Scope: "full", Encrypted: encrypted}, a, nil)
}
