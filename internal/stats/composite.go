package stats

import (
	"maps"
	"math"
	"slices"
)

type Member struct {
	Weight float64
	Levels []Level
}

// CompositeLevels excludes an absent member's weight on each day independently.
func CompositeLevels(members []Member) []Level {
	sums := map[string]float64{}
	weights := map[string]float64{}
	for _, m := range members {
		if !(m.Weight > 0) {
			continue
		}
		for _, l := range m.Levels {
			sums[l.Date] += min(100, l.Level) * m.Weight
			weights[l.Date] += m.Weight
		}
	}
	out := make([]Level, 0, len(sums))
	for _, d := range slices.Sorted(maps.Keys(sums)) {
		out = append(out, Level{Date: d, Level: sums[d] / weights[d]})
	}
	return out
}

type Contribution struct {
	Kind, Source, Stat string
	Count, Points      float64
}
type Attribution struct {
	Parts        []Contribution
	Drift, Other float64
}

// Whole matches JavaScript Math.round, including negative ties.
func Whole(x float64) float64 { return math.Floor(x + .5) }

func Breakdown(change float64, parts []Contribution, drift float64) Attribution {
	a := Attribution{Drift: drift, Other: Whole(change) - Whole(drift)}
	seen := map[[3]string]int{}
	for _, p := range parts {
		key := [3]string{p.Kind, p.Source, p.Stat}
		if i, ok := seen[key]; ok {
			a.Parts[i].Count += p.Count
			a.Parts[i].Points += p.Points
		} else {
			seen[key] = len(a.Parts)
			a.Parts = append(a.Parts, p)
		}
	}
	for _, p := range a.Parts {
		a.Other -= Whole(p.Points)
	}
	return a
}
