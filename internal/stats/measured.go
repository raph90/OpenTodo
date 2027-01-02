package stats

import (
	"maps"
	"math"
	"slices"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/measures"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// DailyValues folds sorted readings once. Same-day entries keep the last running value.
func DailyValues(kind string, readings []measures.Reading) map[string]float64 {
	out := map[string]float64{}
	var total float64
	for _, r := range readings {
		if kind == measures.KindCounted && r.Mode != measures.ModeSet {
			total += r.Value
		} else {
			total = r.Value
		}
		out[r.Date] = total
	}
	return out
}

// Holding actions reuse the completion rules of effort effects without awarding points.
func Holds(id string, effects []opsync.Entity, data Data, from, today string) ([]opsync.Entity, map[string][]string) {
	var normalized []opsync.Entity
	originals := byID(effects)
	for _, e := range effects {
		if !e.Bool("holds") || e.String("target_id") != id {
			continue
		}
		x := maps.Clone(e)
		switch e.String("source_kind") {
		case "project", "label", "habit":
			x["trigger"] = opsync.JSONOf("done")
		case "activity", "task":
			x["trigger"] = opsync.JSONOf("")
		default:
			continue
		}
		x["amount"], x["cap"] = opsync.JSONOf(1), opsync.JSONOf(nil)
		normalized = append(normalized, x)
	}
	live := Effects(id, normalized, data)
	days := map[string][]string{}
	if from != "" {
		data.Tallies = habits.EffectiveTallies(data.Tasks, effects, data.Tallies)
		for day, parts := range points(id, live, data, from, today) {
			for _, p := range parts {
				if p.Count > 0 {
					days[day] = append(days[day], p.EffectID)
				}
			}
		}
	}
	for i, e := range live {
		live[i] = originals[e.String("id")]
	}
	return live, days
}

type MeasuredDay struct {
	Level
	Value, Tested, Regained float64
	TestedOn, Event         string
	Holders                 []string
}

// RollingLevels mirrors statLevel.ts. A nil confirmation map means no habit is linked.
func RollingLevels(s opsync.Entity, amounts map[string]float64, confirmed map[string]bool, from, today string) ([]MeasuredDay, int) {
	span := int(s.Number("window_days"))
	if opsync.IsNull(s["window_days"]) {
		span = 14
	} else if span < 1 || float64(span) != s.Number("window_days") {
		return nil, 0
	}
	zero, hundred := s.Number("zero"), s.Number("hundred")
	if opsync.IsNull(s["zero"]) || opsync.IsNull(s["hundred"]) || zero == hundred || from == "" {
		return nil, 0
	}
	included := func(date string) bool {
		if confirmed != nil {
			return confirmed[date]
		}
		_, ok := amounts[date]
		return date < today || ok
	}
	var days []MeasuredDay
	var sum float64
	var count, index int
	for date := from; date <= today; date = habits.AddDays(date, 1) {
		if index >= span {
			expired := habits.AddDays(date, -span)
			if included(expired) {
				sum -= amounts[expired]
				count--
				if count == 0 {
					sum = 0
				}
			}
		}
		index++
		if included(date) {
			sum += amounts[date]
			count++
		}
		if count == 0 {
			continue
		}
		value := sum / float64(count)
		if s.String("rate_period") == "week" {
			value *= 7
		}
		level := max(0, 100*(value-zero)/(hundred-zero))
		days = append(days, MeasuredDay{Level: Level{Date: date, Level: level}, Value: value})
	}
	return days, count
}

func FirstReading(values map[string]float64, today string) string {
	var first string
	for date := range values {
		if date > today || first != "" && date >= first {
			continue
		}
		if _, err := time.Parse(time.DateOnly, date); err == nil {
			first = date
		}
	}
	return first
}

// MeasuredLevels mirrors statLevel.ts. A reading takes precedence over a hold.
func MeasuredLevels(s opsync.Entity, read string, values map[string]float64, holds map[string][]string, today string) []MeasuredDay {
	first := FirstReading(values, today)
	if first == "" || opsync.IsNull(s["zero"]) || opsync.IsNull(s["hundred"]) {
		return nil
	}
	zero, hundred := s.Number("zero"), s.Number("hundred")
	floor := zero
	if !opsync.IsNull(s["floor"]) {
		floor = s.Number("floor")
	}
	half := map[string]float64{"slow": 63, "fast": 14}[s.String("fade")]
	if half == 0 {
		half = 35
	}
	keep := math.Pow(.5, 1/half)
	var out []MeasuredDay
	var active, testedOn string
	var value, tested float64
	for date := first; date <= today; date = habits.AddDays(date, 1) {
		v, ok := values[date]
		day := MeasuredDay{Level: Level{Date: date}, Holders: holds[date]}
		if ok {
			day.Event = "reading"
		}
		switch {
		case read == "average":
			var sum, n float64
			for i := range 7 {
				if x, found := values[habits.AddDays(date, -i)]; found {
					sum += x
					n++
				}
			}
			if n > 0 {
				value = sum / n
			}
		case ok:
			value = v
			if read == "estimate" {
				active, tested, testedOn = date, v, date
			}
		case read == "latest":
		case len(day.Holders) > 0:
			active = date
			if value < tested {
				day.Regained = (tested - value) * .2
				value += day.Regained
				day.Event = "regain"
			}
		case active < habits.AddDays(date, -7):
			next := floor + (value-floor)*keep
			if next != value {
				day.Event = "fade"
			}
			value = next
		}
		day.Value, day.Tested, day.TestedOn = value, tested, testedOn
		if zero != hundred {
			day.Level.Level = max(0, 100*(value-zero)/(hundred-zero))
		}
		out = append(out, day)
	}
	return out
}

// MeasuredSummary retains the original reading and the amount regained for the timeline.
func MeasuredSummary(s opsync.Entity, days []MeasuredDay, weeks int, today string) Summary {
	sum := Summary{Spark: []float64{}, Moved: []Day{}}
	if len(days) == 0 {
		return sum
	}
	start := habits.AddDays(today, 1-7*weeks)
	before := habits.AddDays(start, -1)
	prior := days[0].Level.Level
	for i, x := range days {
		level := x.Level.Level
		if x.Date < start {
			continue
		}
		if len(sum.Spark) == 0 {
			prior = level
			if i > 0 && days[i-1].Date == before {
				prior = days[i-1].Level.Level
			}
		}
		sum.Level = level
		sum.Spark = append(sum.Spark, level)
		var delta float64
		if i > 0 {
			delta = level - days[i-1].Level.Level
		}
		switch x.Event {
		case "fade":
			sum.Drift += delta
		case "reading", "regain":
			value := x.Value
			if x.Event == "regain" {
				value = x.Regained
			}
			sum.Moved = append(sum.Moved, Day{Date: x.Date, Parts: []Part{}, Total: delta, Kind: x.Event, Value: &value, Holders: x.Holders})
		}
	}
	slices.Reverse(sum.Moved)
	sum.Band = BandOf(sum.Level, s)
	sum.Change = sum.Level - prior
	return sum
}
