package measures

import (
	"math"
	"regexp"
	"strconv"
	"strings"
)

var currency = regexp.MustCompile(`^(?:[A-Z]{0,3}[$£€¥₹₩₽₺₪₫฿₴₦₱₲₵₡]|[A-Z]{0,2}\$)$`)

// UnitLeads reports whether a unit is written before the number: a currency
// symbol (£, $, €, A$…).
func UnitLeads(unit string) bool { return currency.MatchString(strings.TrimSpace(unit)) }

// Places clamps a measure's decimal places to 0–3.
func Places(n float64) int {
	if math.IsNaN(n) || math.IsInf(n, 0) {
		return 1
	}
	return int(math.Min(3, math.Max(0, math.Round(n))))
}

// Format shows a value as the measure does, in English: 81.7 kg, £3,170.50,
// 7h 20m, 40%. The web formats for the owner's language and region.
func Format(format, unit string, places float64, value float64) string {
	sign := ""
	if value < 0 {
		sign = "−"
	}
	abs := math.Abs(value)
	switch format {
	case FormatDuration:
		return sign + Minutes(abs)
	case FormatPercent:
		return sign + group(strconv.FormatFloat(math.Round(abs), 'f', 0, 64)) + "%"
	}
	s := halfExpand(abs, Places(places))
	whole, frac, _ := strings.Cut(s, ".")
	n := group(whole)
	if frac != "" {
		n += "." + frac
	}
	unit = strings.TrimSpace(unit)
	switch {
	case unit == "":
		return sign + n
	case UnitLeads(unit):
		return sign + unit + n
	default:
		return sign + n + " " + unit
	}
}

func group(digits string) string {
	var b strings.Builder
	for i, r := range digits {
		if i > 0 && (len(digits)-i)%3 == 0 {
			b.WriteByte(',')
		}
		b.WriteRune(r)
	}
	return b.String()
}

// Minutes shows a duration as the app does: 45m, 1h, 7h 20m.
func Minutes(minutes float64) string {
	total := int(math.Max(0, math.Round(minutes)))
	h, m := total/60, total%60
	switch {
	case h == 0:
		return strconv.Itoa(m) + "m"
	case m == 0:
		return strconv.Itoa(h) + "h"
	default:
		return strconv.Itoa(h) + "h " + strconv.Itoa(m) + "m"
	}
}

var (
	clockForm = regexp.MustCompile(`^(\d{1,3}):([0-5]\d)$`)
	hmForm    = regexp.MustCompile(`^(?:(\d+(?:\.\d+)?)(?:h|hr|hrs|hour|hours))?(?:(\d+)(?:m|min|mins|minutes?)?)?$`)
	plainNum  = regexp.MustCompile(`^\d+(?:\.\d+)?$|^\.\d+$`)
)

// Parse reads a typed value in the measure's terms, in English (a point as
// decimal separator, commas grouping): 81.6, 81.6 kg, £3,170.50, 40%, and for
// a duration 7h 20m, 7h20m, 1:30, 90m, 1.5h or bare minutes, in minutes. ok is
// false when it cannot be read.
func Parse(format, unit, text string) (float64, bool) {
	s := strings.TrimSpace(text)
	neg := false
	if rest, cut := strings.CutPrefix(s, "-"); cut {
		neg, s = true, strings.TrimSpace(rest)
	} else if rest, cut := strings.CutPrefix(s, "−"); cut {
		neg, s = true, strings.TrimSpace(rest)
	}
	if s == "" {
		return 0, false
	}
	var n float64
	var ok bool
	if format == FormatDuration {
		n, ok = parseDuration(s)
	} else {
		if format == FormatPercent {
			s = strings.TrimSpace(strings.TrimSuffix(s, "%"))
		}
		if u := strings.TrimSpace(unit); u != "" {
			if len(s) >= len(u) && strings.EqualFold(s[:len(u)], u) {
				s = strings.TrimSpace(s[len(u):])
			}
			if len(s) >= len(u) && strings.EqualFold(s[len(s)-len(u):], u) {
				s = strings.TrimSpace(s[:len(s)-len(u)])
			}
		}
		s = strings.NewReplacer(",", "", " ", "", "'", "").Replace(s)
		if plainNum.MatchString(s) {
			n, ok = mustFloat(s), true
		}
	}
	if !ok {
		return 0, false
	}
	if neg {
		n = -n
	}
	return n, true
}

func parseDuration(text string) (float64, bool) {
	s := strings.ToLower(strings.Join(strings.Fields(text), ""))
	if m := clockForm.FindStringSubmatch(s); m != nil {
		return mustFloat(m[1])*60 + mustFloat(m[2]), true
	}
	if plainNum.MatchString(s) {
		return mustFloat(s), true
	}
	m := hmForm.FindStringSubmatch(s)
	if m == nil || (m[1] == "" && m[2] == "") {
		return 0, false
	}
	mins := 0.0
	if m[1] != "" {
		mins += math.Round(mustFloat(m[1]) * 60)
	}
	if m[2] != "" {
		mins += mustFloat(m[2])
	}
	return mins, true
}

func mustFloat(s string) float64 {
	f, _ := strconv.ParseFloat(s, 64)
	return f
}

// halfExpand writes v with n decimals, a half rounded away from zero, as the
// web's Intl.NumberFormat does (strconv rounds a half to even: 1.25 → "1.2").
// Like Intl it rounds the shortest decimal that reads back as v, so 9.95
// shows as 10.0 in both.
func halfExpand(v float64, n int) string {
	whole, frac, _ := strings.Cut(strconv.FormatFloat(v, 'f', -1, 64), ".")
	frac += strings.Repeat("0", n+1)
	digits := []byte(whole + frac[:n])
	if frac[n] >= '5' {
		i := len(digits) - 1
		for ; i >= 0 && digits[i] == '9'; i-- {
			digits[i] = '0'
		}
		if i < 0 {
			digits = append([]byte{'1'}, digits...)
			whole += "0"
		} else {
			digits[i]++
		}
	}
	w := len(digits) - n
	if n == 0 {
		return string(digits)
	}
	return string(digits[:w]) + "." + string(digits[w:])
}
