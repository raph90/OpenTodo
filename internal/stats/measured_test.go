package stats

import (
	"encoding/json"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"math"
	"testing"
)

type measuredCase struct {
	Name, Today, Read, Fade, Event string
	Zero, Hundred, Drift           float64
	Values                         map[string]float64
	Holds                          []string
	Value, Level                   *float64
}

func TestMeasuredVectors(t *testing.T) {
	for _, v := range load(t).Measured {
		t.Run(v.Name, func(t *testing.T) {
			raw, _ := json.Marshal(map[string]any{"zero": v.Zero, "hundred": v.Hundred, "fade": v.Fade})
			var s opsync.Entity
			if err := json.Unmarshal(raw, &s); err != nil {
				t.Fatal(err)
			}
			holds := map[string][]string{}
			for _, d := range v.Holds {
				holds[d] = []string{"gym"}
			}
			days := MeasuredLevels(s, v.Read, v.Values, holds, v.Today)
			sum := MeasuredSummary(s, days, 4, v.Today)
			if v.Level == nil {
				if len(days) != 0 || sum.Band != "" {
					t.Fatal(sum)
				}
				return
			}
			last := days[len(days)-1]
			if math.Abs(last.Value-*v.Value) > 1e-6 || math.Abs(sum.Level-*v.Level) > 1e-6 || math.Abs(sum.Drift-v.Drift) > 1e-6 || last.Event != v.Event {
				t.Fatal(last, sum)
			}
		})
	}
}

func TestCompositeVectors(t *testing.T) {
	v := load(t)
	for _, x := range v.Composite {
		var members []Member
		for i, l := range x.Levels {
			m := Member{Weight: x.Weights[i]}
			if l != nil {
				m.Levels = []Level{{Date: "2026-01-01", Level: *l}}
			}
			members = append(members, m)
		}
		levels := CompositeLevels(members)
		if x.Level == nil && len(levels) != 0 || x.Level != nil && (len(levels) != 1 || levels[0].Level != *x.Level) {
			t.Fatal(x.Name, levels)
		}
	}
	for _, x := range v.Breakdown {
		var parts []Contribution
		for i, n := range x.Points {
			parts = append(parts, Contribution{Source: string(rune('a' + i)), Points: n})
		}
		if got := Breakdown(x.Change, parts, x.Drift); got.Other != x.Other {
			t.Fatal(x.Name, got)
		}
	}
}
