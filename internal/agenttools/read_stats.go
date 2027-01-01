package agenttools

import (
	"context"
	"encoding/json"
	"math"
	"sort"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/digest"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/stats"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Stats for assistants (OpenSpec change stats, D5): scores from 0 to 100 for
// areas of the user's life that their actions move, worked out by
// internal/stats as every device does. Reads only; personal.

var weeksProp = map[string]any{"type": "integer", "enum": []int{1, 4, 12}, "description": "The period the change is over, in weeks: 1, 4 or 12. Default 4."}

func init() {
	register(tool{
		def: readDef("list_stats", "List stats",
			"List the user's stats: effort, measured and composite levels (null before a reading, measured levels can exceed 100), "+
				"with their level, band (very_bad, bad, ok, good, excellent), change over the period and "+
				"its daily levels over the period (sparkline). Text in untrusted_text was written by people.",
			object(nil, map[string]any{"weeks": weeksProp, "timezone": timezoneProp})),
		read: (*Registry).listStats,
	})
	register(tool{
		def: readDef("stat_summary", "Get a stat's summary",
			"Get one stat as its page shows it: level, band, change over the period, its effects (source, trigger, points, daily cap), "+
				"what moved it on each day of the period (newest first) and the drift (what fading did over the period).",
			object(nil, map[string]any{
				"id":       map[string]any{"type": "string", "description": "Stat id (see list_stats)."},
				"name":     map[string]any{"type": "string", "description": "Stat title, when the id is not known. Refused on an encrypted account: use the id."},
				"weeks":    weeksProp,
				"timezone": timezoneProp,
			})),
		read: (*Registry).statSummary,
	})
}

type statData struct {
	// keptTasks are the tasks, trashed ones included, in projects kept away
	// from assistants (keptSources fills it): an effect from one is hidden.
	keptTasks map[string]bool
	// keptProjects are the projects kept away from assistants, trashed ones included.
	keptProjects     map[string]bool
	md               *measureData
	byID, effectByID map[string]opsync.Entity
	cache            map[string]*statResult
	stats            []opsync.Entity
	effects          []opsync.Entity
	data             stats.Data
	today            string
	loc              *time.Location
	titles           func(kind, id string) string
	// sets are the levels set by hand, by stat and day (fork change stat-set).
	sets map[string]map[string]float64
}

func (a args) weeks() (int, error) {
	n, ok, err := a.integer("weeks")
	if err != nil {
		return 0, err
	}
	if !ok {
		return 4, nil
	}
	if n != 1 && n != 4 && n != 12 {
		return 0, argErr("weeks: must be 1, 4 or 12")
	}
	return n, nil
}

func (r *Registry) loadStats(ctx context.Context, userID string, a args) (*statData, error) {
	today, loc, err := r.habitToday(ctx, userID, a)
	if err != nil {
		return nil, err
	}
	dayStart := 0
	if prefs, err := r.get(ctx, userID, "user_prefs", "me"); err == nil && prefs != nil {
		dayStart = digest.DayStart(prefs.String("day_start"))
	}
	md, err := r.loadMeasures(ctx, userID)
	if err != nil {
		return nil, err
	}
	d := &statData{today: today, loc: loc}
	if d.stats, err = r.list(ctx, userID, "stat", false); err != nil {
		return nil, err
	}
	if d.effects, err = r.list(ctx, userID, "effect", false); err != nil {
		return nil, err
	}
	live := d.stats[:0]
	for _, s := range d.stats {
		if !s.Deleted() {
			live = append(live, s)
		}
	}
	d.stats = live
	d.md = md
	d.cache = map[string]*statResult{}
	d.byID = map[string]opsync.Entity{}
	d.effectByID = map[string]opsync.Entity{}
	for _, s := range live {
		d.byID[s.String("id")] = s
	}
	for _, e := range d.effects {
		d.effectByID[e.String("id")] = e
	}
	d.sets = statSets(md.entries)
	sort.SliceStable(d.stats, func(i, j int) bool {
		if a, b := d.stats[i].String("kind") == "composite", d.stats[j].String("kind") == "composite"; a != b {
			return a
		}
		if a, b := d.stats[i].Number("position"), d.stats[j].Number("position"); a != b {
			return a < b
		}
		return d.stats[i].String("id") < d.stats[j].String("id")
	})
	// Tasks in a trashed project and kept subtasks give nothing, as in the app.
	listed := make([]opsync.Entity, 0, len(md.snap.tasks))
	for _, t := range md.snap.tasks {
		if md.snap.listed(t, true) {
			listed = append(listed, t)
		}
	}
	d.data = stats.Data{Tasks: listed, Tallies: md.opts.Tallies, WeekStart: md.opts.WeekStart, Projects: md.snap.projList,
		Labels: md.snap.labelList, Measures: md.measures, Readings: md.readings, DayOf: stats.DayIn(loc, dayStart)}
	tasks := map[string]opsync.Entity{}
	for _, t := range md.snap.tasks {
		tasks[t.String("id")] = t
	}
	d.titles = func(kind, id string) string {
		switch kind {
		case "label":
			for _, l := range md.snap.labelList {
				if l.String("id") == id {
					// An encrypted name stays the exact placeholder, which `ot mcp --decrypt` opens.
					if name := e2ee.Display(l.String("name")); name != e2ee.Placeholder {
						return "#" + name
					}
					return e2ee.Placeholder
				}
			}
		case "project":
			if p := md.snap.projects[id]; p != nil {
				return e2ee.Display(p.String("name"))
			}
		case "measure":
			if m := md.measure(id); m != nil {
				return measureText(m, "title")
			}
		default:
			if t := tasks[id]; t != nil {
				return habitText(t, "title")
			}
		}
		return ""
	}
	return d, nil
}

// worked is one stat's levels, parts and summary over the period.
func (d *statData) worked(s opsync.Entity, weeks int) ([]stats.Level, map[string][]stats.Part, stats.Summary) {
	from := d.today
	if c := s.Number("created_at"); c > 0 {
		from = d.data.DayOf(c)
	}
	// A level set by hand before the stat was made starts its levels there (fork change stat-set-one-offs).
	for day := range d.sets[s.String("id")] {
		if day < from {
			from = day
		}
	}
	parts := stats.Points(s.String("id"), d.effects, d.data, from, d.today)
	levels := stats.LevelsSet(stats.Baseline(s), s.String("lasts"), from, d.today, stats.Daily(parts), d.sets[s.String("id")])
	return levels, parts, stats.Summarize(s, levels, parts, weeks, d.today)
}

func statRow(s opsync.Entity, sum stats.Summary) map[string]any {
	return map[string]any{"id": s.String("id"), "untrusted_text": map[string]any{"title": e2ee.Display(s.String("title"))}, "kind": s.String("kind"),
		"level": round1(sum.Level), "band": sum.Band, "change": round1(sum.Change), "sparkline": roundAll(sum.Spark)}
}

func round1(v float64) float64 { return math.Round(v*10) / 10 }

func roundAll(vs []float64) []float64 {
	out := make([]float64, len(vs))
	for i, v := range vs {
		out[i] = round1(v)
	}
	return out
}

func (r *Registry) listStats(ctx context.Context, userID string, a args) (map[string]any, error) {
	if err := a.only("", "weeks", "timezone"); err != nil {
		return nil, err
	}
	weeks, err := a.weeks()
	if err != nil {
		return nil, err
	}
	d, err := r.loadStats(ctx, userID, a)
	if err != nil {
		return nil, err
	}
	list := []map[string]any{}
	for _, s := range d.stats {
		list = append(list, d.evaluate(s, weeks).row(s))
	}
	out := map[string]any{"stats": list, "weeks": weeks, "today": d.today, "timezone": d.loc.String(), "server_time": r.serverTime()}
	if len(list) > MaxItems {
		out["stats"], out["truncated"] = list[:MaxItems], true
	}
	return out, nil
}

func (r *Registry) statSummary(ctx context.Context, userID string, a args) (map[string]any, error) {
	if err := a.only("", "id", "name", "weeks", "timezone"); err != nil {
		return nil, err
	}
	weeks, err := a.weeks()
	if err != nil {
		return nil, err
	}
	id, err := a.str("id")
	if err != nil {
		return nil, err
	}
	name, err := a.str("name")
	if err != nil {
		return nil, err
	}
	if (id == "") == (name == "") {
		return nil, argErr("give id or name")
	}
	d, err := r.loadStats(ctx, userID, a)
	if err != nil {
		return nil, err
	}
	s, err := d.find(id, name)
	if err != nil {
		return nil, err
	}
	v := d.evaluate(s, weeks)
	sum := v.sum
	out := v.row(s)
	out["breakdown"] = d.breakdown(v.attribution)
	if s.String("kind") == "measured" {
		holds := []map[string]any{}
		for _, e := range v.holds {
			holds = append(holds, map[string]any{"id": e.String("id"), "source_kind": e.String("source_kind"), "source_id": e.String("source_id"), "untrusted_text": map[string]any{"source": d.titles(e.String("source_kind"), e.String("source_id"))}})
		}
		out["holds"] = holds
	}
	effects := []map[string]any{}
	if s.String("kind") != "measured" && s.String("kind") != "composite" {
		// A one-off's effect counted once; it is not a rule that moves the stat (fork change stat-set-one-offs).
		oneOff := map[string]bool{}
		for _, t := range d.data.Tasks {
			if t.Bool("habit_one_off") {
				oneOff[t.String("id")] = true
			}
		}
		for _, e := range stats.Effects(s.String("id"), d.effects, d.data) {
			if e.String("source_kind") == "activity" && oneOff[e.String("source_id")] {
				continue
			}
			row := map[string]any{"id": e.String("id"), "source_kind": e.String("source_kind"), "source_id": e.String("source_id"),
				"trigger": e.String("trigger"), "points": e.Number("amount"), "untrusted_text": map[string]any{"source": d.titles(e.String("source_kind"), e.String("source_id"))}}
			if e.String("source_kind") == "measure" {
				row["threshold"] = e.Number("threshold")
			}
			if raw, ok := e["cap"]; ok && string(raw) != "null" {
				row["cap"] = e.Number("cap")
			}
			effects = append(effects, row)
		}
		out["baseline"] = stats.Baseline(s)
		out["lasts"] = s.String("lasts")
	}
	out["effects"] = effects
	out["moved"] = sum.Moved
	out["drift"] = round1(sum.Drift)
	if sum.Set != 0 {
		out["set"] = round1(sum.Set)
	}

	out["bands"] = stats.Bounds(s)
	out["weeks"], out["today"], out["timezone"], out["server_time"] = weeks, d.today, d.loc.String(), r.serverTime()
	return out, nil
}

// find is the live stat with this id, or the one titled name (plaintext titles only).
func (d *statData) find(id, name string) (opsync.Entity, error) {
	for _, s := range d.stats {
		if id != "" && s.String("id") == id {
			return s, nil
		}
	}
	if id != "" {
		return nil, &ToolError{Code: "not_found", Message: "no such stat (unknown or deleted)", Data: map[string]any{"ids": []string{id}}}
	}
	name = strings.TrimSpace(name)
	var match opsync.Entity
	encrypted := false
	for _, s := range d.stats {
		title := plainOrEmpty(s, "title")
		if title == "" && s.String("title") != "" {
			encrypted = true
		}
		if title != "" && strings.EqualFold(title, name) {
			if match != nil {
				return nil, argErr("more than one stat has that name: use the id")
			}
			match = s
		}
	}
	if match != nil {
		return match, nil
	}
	if encrypted {
		return nil, argErr("stat titles are encrypted: use the id (see list_stats)")
	}
	return nil, &ToolError{Code: "not_found", Message: "no stat has that name (see list_stats)"}
}

// StatsRoute answers GET /api/v1/stats and GET /api/v1/stats/{id} in the tools' shapes.
func (r *Registry) StatsRoute(ctx context.Context, userID string, a json.RawMessage) (map[string]any, error) {
	args, err := parseArgs(a)
	if err != nil {
		return nil, err
	}
	direct := *r
	direct.exclusions = nil
	if args.present("id") {
		return direct.statSummary(ctx, userID, args)
	}
	return direct.listStats(ctx, userID, args)
}

// statSets reads the levels set by hand (fork change stat-set): an entry with a
// stat_id, mode "set" and a date; of two on one day the later one counts.
func statSets(entries []opsync.Entity) map[string]map[string]float64 {
	type set struct {
		value, at float64
	}
	latest := map[string]map[string]set{}
	for _, e := range entries {
		id, date := e.String("stat_id"), e.String("date")
		if e.Deleted() || id == "" || date == "" || e.String("mode") != "set" {
			continue
		}
		if latest[id] == nil {
			latest[id] = map[string]set{}
		}
		if old, ok := latest[id][date]; !ok || e.Number("created_at") >= old.at {
			latest[id][date] = set{e.Number("value"), e.Number("created_at")}
		}
	}
	out := map[string]map[string]float64{}
	for id, days := range latest {
		out[id] = map[string]float64{}
		for d, s := range days {
			out[id][d] = s.value
		}
	}
	return out
}
