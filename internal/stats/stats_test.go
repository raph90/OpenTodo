package stats

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"slices"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/measures"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func TestLinkedActivityHoldsEstimate(t *testing.T) {
	const day = "2026-10-15"
	j := opsync.JSONOf
	d := Data{DayOf: utcDay, Tallies: []opsync.Entity{{
		"id": j("log"), "series_id": j("a"), "date": j(day), "device": j("web:log:1"), "count": j(1),
	}}}
	for _, id := range []string{"a", "b"} {
		d.Tasks = append(d.Tasks, taskOf(vTask{ID: id, Habit: true, HabitActivity: true}))
	}
	link := opsync.Entity{"id": j(ids.NameID("activity-activity", "a:b")), "source_kind": j("activity"),
		"source_id": j("a"), "target_kind": j("activity"), "target_id": j("b"), "amount": j(1), "activity_link": j("{}")}
	hold := opsync.Entity{"id": j("hold"), "source_kind": j("activity"), "source_id": j("b"),
		"target_kind": j("stat"), "target_id": j("estimate"), "holds": j(true)}
	_, days := Holds("estimate", []opsync.Entity{link, hold}, d, day, day)
	if !slices.Equal(days[day], []string{"hold"}) {
		t.Fatalf("expected linked activity to hold the estimate, got %v", days)
	}
}

type vTask struct {
	ID            string   `json:"id"`
	Title         string   `json:"title"`
	Habit         bool     `json:"habit"`
	HabitMode     string   `json:"habit_mode"`
	HabitActivity bool     `json:"habit_activity"`
	HabitStep     float64  `json:"habit_step"`
	HabitAmount   float64  `json:"habit_amount"`
	Recurrence    string   `json:"recurrence"`
	Due           string   `json:"due"`
	Completed     string   `json:"completed"`
	Deleted       bool     `json:"deleted"`
	ProjectID     string   `json:"project_id"`
	Labels        []string `json:"labels"`
	RecordOf      string   `json:"record_of"`
	Date          string   `json:"date"`
	Mark          string   `json:"mark"`
	ParentID      string   `json:"parent_id"`
}

type vEffect struct {
	SourceKind string   `json:"source_kind"`
	SourceID   string   `json:"source_id"`
	Trigger    string   `json:"trigger"`
	Amount     float64  `json:"amount"`
	Threshold  float64  `json:"threshold"`
	Cap        *float64 `json:"cap"`
	Deleted    bool     `json:"deleted"`
	Stat       string   `json:"stat"`
}

type vectors struct {
	Composite []struct {
		Name    string
		Levels  []*float64
		Weights []float64
		Level   *float64
	}
	Breakdown []struct {
		Name                 string
		Points               []float64
		Change, Drift, Other float64
	}
	Measured []measuredCase
	Levels   []struct {
		Name     string             `json:"name"`
		Baseline float64            `json:"baseline"`
		Lasts    string             `json:"lasts"`
		From     string             `json:"from"`
		Today    string             `json:"today"`
		Points   map[string]float64 `json:"points"`
		Sets     map[string]float64 `json:"sets"`
		Levels   map[string]float64 `json:"levels"`
	} `json:"levels"`
	Bands []struct {
		Name   string    `json:"name"`
		Level  float64   `json:"level"`
		Bounds []float64 `json:"bounds"`
		Band   string    `json:"band"`
	} `json:"bands"`
	Points []struct {
		Name    string  `json:"name"`
		From    string  `json:"from"`
		Today   string  `json:"today"`
		Tasks   []vTask `json:"tasks"`
		Tallies []struct {
			SeriesID string  `json:"series_id"`
			Date     string  `json:"date"`
			Count    float64 `json:"count"`
		} `json:"tallies"`
		Projects []struct {
			ID       string `json:"id"`
			ParentID string `json:"parent_id"`
			Deleted  bool   `json:"deleted"`
		} `json:"projects"`
		Labels   []struct{ ID string } `json:"labels"`
		Measures []struct {
			ID   string `json:"id"`
			Kind string `json:"kind"`
		} `json:"measures"`
		Readings []struct {
			MeasureID string  `json:"measure_id"`
			Date      string  `json:"date"`
			Value     float64 `json:"value"`
		} `json:"readings"`
		Effects []vEffect          `json:"effects"`
		Points  map[string]float64 `json:"points"`
		Level   *float64           `json:"level"`
	} `json:"points"`
	Summaries []struct {
		Name      string             `json:"name"`
		Baseline  float64            `json:"baseline"`
		Lasts     string             `json:"lasts"`
		From      string             `json:"from"`
		Today     string             `json:"today"`
		Points    map[string]float64 `json:"points"`
		Weeks     int                `json:"weeks"`
		Level     float64            `json:"level"`
		Band      string             `json:"band"`
		Change    float64            `json:"change"`
		Drift     float64            `json:"drift"`
		Moved     []string           `json:"moved"`
		SparkDays int                `json:"spark_days"`
	} `json:"summaries"`
}

func load(t *testing.T) vectors {
	t.Helper()
	raw, err := os.ReadFile("../../web/src/lib/statLevel.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var v vectors
	if err := json.Unmarshal(raw, &v); err != nil {
		t.Fatal(err)
	}
	return v
}

var j = opsync.JSONOf

func noon(date string) float64 {
	d, _ := time.Parse(time.DateOnly, date)
	return float64(d.Add(12 * time.Hour).UnixMilli())
}

func nullable(set bool, v any) json.RawMessage {
	if set {
		return j(v)
	}
	return j(nil)
}

func taskOf(v vTask) opsync.Entity {
	if v.RecordOf != "" {
		done := v.Mark != "open"
		due := v.Date
		if v.Due != "" {
			due = v.Due
		}
		return opsync.Entity{"id": j(opsync.OccurrenceID(v.RecordOf, v.Date)), "title": j(""), "series_id": j(v.RecordOf), "occurrence_date": j(v.Date),
			"due": j(map[string]string{"date": due}), "parent_id": j(nil), "project_id": nullable(v.ProjectID != "", v.ProjectID), "labels": j(nonNil(v.Labels)), "completed_at": nullable(done, noon(v.Date)), "deleted_at": j(nil),
			"skipped": j(v.Mark == "skipped" || v.Mark == "failed"), "failed": j(v.Mark == "failed"), "slipped": j(v.Mark == "slipped"), "tiny": j(v.Mark == "tiny")}
	}
	labels := nonNil(v.Labels)
	return opsync.Entity{"id": j(v.ID), "title": j(v.Title), "habit": j(v.Habit), "habit_mode": j(v.HabitMode), "habit_activity": j(v.HabitActivity), "habit_step": j(v.HabitStep),
		"habit_amount": j(v.HabitAmount), "recurrence": nullable(v.Recurrence != "", v.Recurrence), "due": nullable(v.Due != "", map[string]string{"date": v.Due}),
		"completed_at": nullable(v.Completed != "", noon(v.Completed)), "deleted_at": nullable(v.Deleted, 1), "project_id": nullable(v.ProjectID != "", v.ProjectID),
		"labels": j(labels), "series_id": j(nil), "parent_id": nullable(v.ParentID != "", v.ParentID),
		"skipped": j(v.Mark == "skipped" || v.Mark == "failed"), "failed": j(v.Mark == "failed"), "tiny": j(v.Mark == "tiny")}
}

func nonNil(labels []string) []string {
	if labels == nil {
		return []string{}
	}
	return labels
}

func utcDay(ms float64) string { return time.UnixMilli(int64(ms)).UTC().Format(time.DateOnly) }

// stats 2.2: levels and bands match the vectors web/src/lib/statLevel.test.ts reads.
func TestLevelVectors(t *testing.T) {
	v := load(t)
	for _, c := range v.Levels {
		got := map[string]float64{}
		for _, l := range LevelsSet(c.Baseline, c.Lasts, c.From, c.Today, c.Points, c.Sets) {
			got[l.Date] = l.Level
		}
		for d, want := range c.Levels {
			if math.Abs(got[d]-want) > 1e-6 {
				t.Errorf("%s: %s = %v, want %v", c.Name, d, got[d], want)
			}
		}
	}
	for _, c := range v.Bands {
		stat := opsync.Entity{}
		if len(c.Bounds) == 4 {
			stat = opsync.Entity{"band_bad": j(c.Bounds[0]), "band_ok": j(c.Bounds[1]), "band_good": j(c.Bounds[2]), "band_excellent": j(c.Bounds[3])}
		}
		if got := BandOf(c.Level, stat); got != c.Band {
			t.Errorf("%s: %s, want %s", c.Name, got, c.Band)
		}
	}
}

// stats 2.3: each day's points from the data match the vectors.
func TestPointVectors(t *testing.T) {
	v := load(t)
	ws := 1
	for _, c := range v.Points {
		d := Data{WeekStart: &ws, Readings: map[string][]measures.Reading{}, DayOf: utcDay}
		for _, x := range c.Tasks {
			d.Tasks = append(d.Tasks, taskOf(x))
		}
		for i, x := range c.Tallies {
			d.Tallies = append(d.Tallies, opsync.Entity{"id": j(fmt.Sprint("t", i)), "series_id": j(x.SeriesID), "date": j(x.Date), "device": j("phone"), "count": j(x.Count), "deleted_at": j(nil)})
		}
		for _, p := range c.Projects {
			d.Projects = append(d.Projects, opsync.Entity{"id": j(p.ID), "parent_id": nullable(p.ParentID != "", p.ParentID), "deleted_at": nullable(p.Deleted, 1)})
		}
		for _, l := range c.Labels {
			d.Labels = append(d.Labels, opsync.Entity{"id": j(l.ID), "deleted_at": j(nil)})
		}
		for _, m := range c.Measures {
			d.Measures = append(d.Measures, opsync.Entity{"id": j(m.ID), "kind": j(m.Kind), "deleted_at": j(nil)})
		}
		for i, r := range c.Readings {
			d.Readings[r.MeasureID] = append(d.Readings[r.MeasureID], measures.Reading{ID: fmt.Sprint("r", i), Date: r.Date, Value: r.Value, CreatedAt: int64(i + 1)})
		}
		var effects []opsync.Entity
		for i, e := range c.Effects {
			stat := e.Stat
			if stat == "" {
				stat = "s"
			}
			effects = append(effects, opsync.Entity{"id": j(fmt.Sprint("e", i)), "source_kind": j(e.SourceKind), "source_id": j(e.SourceID), "target_kind": j("stat"),
				"target_id": j(stat), "trigger": j(e.Trigger), "amount": j(e.Amount), "threshold": j(e.Threshold), "cap": nullable(e.Cap != nil, e.Cap),
				"position": j(i), "created_at": j(i), "deleted_at": nullable(e.Deleted, 1)})
		}
		got := Daily(Points("s", effects, d, c.From, c.Today))
		if len(got) != len(c.Points) {
			t.Errorf("%s: points %v, want %v", c.Name, got, c.Points)
			continue
		}
		for day, want := range c.Points {
			if math.Abs(got[day]-want) > 1e-9 {
				t.Errorf("%s: %s = %v, want %v", c.Name, day, got[day], want)
			}
		}
		if c.Level != nil {
			ls := Levels(50, "weeks", c.From, c.Today, got)
			if l := ls[len(ls)-1].Level; math.Abs(l-*c.Level) > 1e-9 {
				t.Errorf("%s: level %v, want %v", c.Name, l, *c.Level)
			}
		}
	}
}

// stats 2.4: the summary over a period matches the vectors.
func TestSummaryVectors(t *testing.T) {
	for _, c := range load(t).Summaries {
		levels := Levels(c.Baseline, c.Lasts, c.From, c.Today, c.Points)
		parts := map[string][]Part{}
		for d, n := range c.Points {
			if d >= c.From {
				parts[d] = []Part{{EffectID: "e", Points: n, Count: 1}}
			}
		}
		s := Summarize(opsync.Entity{"baseline": j(c.Baseline)}, levels, parts, c.Weeks, c.Today)
		var moved []string
		for _, m := range s.Moved {
			moved = append(moved, m.Date)
		}
		if math.Abs(s.Level-c.Level) > 1e-9 || s.Band != c.Band || math.Abs(s.Change-c.Change) > 1e-9 || math.Abs(s.Drift-c.Drift) > 1e-9 || !slices.Equal(moved, c.Moved) || len(s.Spark) != c.SparkDays {
			t.Errorf("%s: %+v", c.Name, s)
		}
	}
}

// Two years of daily logs on one effect stays quick: the work is linear in days.
func TestTwoYearsIsQuick(t *testing.T) {
	ws := 1
	from, today := "2025-01-01", "2026-12-31"
	d := Data{WeekStart: &ws, DayOf: utcDay, Tasks: []opsync.Entity{{"id": j("pizza"), "title": j("Pizza"), "habit": j(true), "habit_activity": j(true),
		"habit_step": j(1), "completed_at": j(nil), "deleted_at": j(nil), "series_id": j(nil)}}}
	for day := from; day <= today; day = habits.AddDays(day, 1) {
		d.Tallies = append(d.Tallies, opsync.Entity{"id": j(day), "series_id": j("pizza"), "date": j(day), "count": j(1), "deleted_at": j(nil)})
	}
	effects := []opsync.Entity{{"id": j("e"), "source_kind": j("activity"), "source_id": j("pizza"), "target_kind": j("stat"), "target_id": j("s"),
		"trigger": j(""), "amount": j(-0.5), "cap": j(nil), "deleted_at": j(nil)}}
	start := time.Now()
	levels := Levels(50, "weeks", from, today, Daily(Points("s", effects, d, from, today)))
	if len(levels) != 730 || levels[len(levels)-1].Level >= 50 {
		t.Fatalf("levels = %d, last %v", len(levels), levels[len(levels)-1])
	}
	if took := time.Since(start); took > 500*time.Millisecond {
		t.Fatalf("two years took %v", took)
	}
}
