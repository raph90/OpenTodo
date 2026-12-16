package measures

import (
	"encoding/json"
	"math"
	"os"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// activities 4.1: the amounts match the vectors web/src/lib/activities.test.ts reads.
func TestActivityVectors(t *testing.T) {
	raw, err := os.ReadFile("../../web/src/lib/activities.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var vs []struct {
		Name       string `json:"name"`
		Activities []struct {
			ID      string `json:"id"`
			Title   string `json:"title"`
			Deleted bool   `json:"deleted"`
		} `json:"activities"`
		Effects []struct {
			SourceID   string  `json:"source_id"`
			TargetKind string  `json:"target_kind"`
			TargetID   string  `json:"target_id"`
			Amount     float64 `json:"amount"`
			Deleted    bool    `json:"deleted"`
		} `json:"effects"`
		Tallies []struct {
			SeriesID string  `json:"series_id"`
			Date     string  `json:"date"`
			Device   string  `json:"device"`
			Count    float64 `json:"count"`
		} `json:"tallies"`
		Readings []Reading          `json:"readings"`
		Target   string             `json:"target"`
		Kind     string             `json:"kind"`
		Value    float64            `json:"value"`
		Days     map[string]float64 `json:"days"`
	}
	if err := json.Unmarshal(raw, &vs); err != nil {
		t.Fatal(err)
	}
	stamp := func(deleted bool) json.RawMessage {
		if deleted {
			return opsync.JSONOf(1)
		}
		return opsync.JSONOf(nil)
	}
	for _, v := range vs {
		var tasks, effects, tallies []opsync.Entity
		for _, a := range v.Activities {
			tasks = append(tasks, opsync.Entity{"id": opsync.JSONOf(a.ID), "title": opsync.JSONOf(a.Title), "habit": opsync.JSONOf(true),
				"habit_activity": opsync.JSONOf(true), "completed_at": opsync.JSONOf(nil), "deleted_at": stamp(a.Deleted), "series_id": opsync.JSONOf(nil)})
		}
		for i, e := range v.Effects {
			effects = append(effects, opsync.Entity{"id": opsync.JSONOf(string(rune('a' + i))), "source_kind": opsync.JSONOf("activity"), "source_id": opsync.JSONOf(e.SourceID),
				"target_kind": opsync.JSONOf(e.TargetKind), "target_id": opsync.JSONOf(e.TargetID), "amount": opsync.JSONOf(e.Amount),
				"position": opsync.JSONOf(i), "created_at": opsync.JSONOf(i), "deleted_at": stamp(e.Deleted)})
		}
		for _, x := range v.Tallies {
			tallies = append(tallies, opsync.Entity{"id": opsync.JSONOf(habits.TallyID(x.SeriesID, x.Date, x.Device)), "series_id": opsync.JSONOf(x.SeriesID),
				"date": opsync.JSONOf(x.Date), "device": opsync.JSONOf(x.Device), "count": opsync.JSONOf(x.Count), "deleted_at": opsync.JSONOf(nil)})
		}
		if v.Kind == "goal" {
			got := map[string]float64{}
			for d, parts := range ActivityAmounts("goal", v.Target, effects, tasks, tallies) {
				for _, p := range parts {
					got[d] += p.Amount
				}
			}
			if len(got) != len(v.Days) {
				t.Errorf("%s: days %v, want %v", v.Name, got, v.Days)
			}
			for d, want := range v.Days {
				if math.Abs(got[d]-want) > 1e-9 {
					t.Errorf("%s: %s = %v, want %v", v.Name, d, got[d], want)
				}
			}
			continue
		}
		rs := append(append([]Reading{}, v.Readings...), ActivityReadings(v.Target, effects, tasks, tallies)...)
		Sort(rs)
		if got, _ := ValueAt(KindCounted, rs, ""); math.Abs(got-v.Value) > 1e-9 {
			t.Errorf("%s: value %v, want %v", v.Name, got, v.Value)
		}
	}
}
