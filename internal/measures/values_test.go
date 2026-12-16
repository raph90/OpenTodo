package measures

import (
	"encoding/json"
	"os"
	"testing"
)

// The shared vectors of web/src/lib/measures.vectors.json, run in place: the
// English cases of format and parse (the web formats for any locale).
type vectorFile struct {
	Values []struct {
		Name     string    `json:"name"`
		Kind     string    `json:"kind"`
		Date     string    `json:"date"`
		Readings []Reading `json:"readings"`
		Expect   *float64  `json:"expect"`
	} `json:"values"`
	Format []struct {
		Name, Format, Unit, Locale, Expect string
		Places                             float64
		Value                              float64
	} `json:"format"`
	Parse []struct {
		Name, Format, Unit, Text, Locale string
		Expect                           *float64
	} `json:"parse"`
}

func loadVectors(t *testing.T) vectorFile {
	t.Helper()
	b, err := os.ReadFile("../../web/src/lib/measures.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var v vectorFile
	if err := json.Unmarshal(b, &v); err != nil {
		t.Fatal(err)
	}
	if len(v.Values) == 0 || len(v.Format) == 0 || len(v.Parse) == 0 {
		t.Fatal("no cases")
	}
	return v
}

func TestValueVectors(t *testing.T) {
	for _, c := range loadVectors(t).Values {
		t.Run(c.Name, func(t *testing.T) {
			for i := range c.Readings {
				if c.Readings[i].CreatedAt == 0 {
					c.Readings[i].CreatedAt = int64(i)
				}
			}
			Sort(c.Readings)
			got, ok := ValueAt(c.Kind, c.Readings, c.Date)
			if c.Expect == nil {
				if ok {
					t.Fatalf("got %v, want nothing", got)
				}
				return
			}
			if !ok || got != *c.Expect {
				t.Fatalf("got %v (%v), want %v", got, ok, *c.Expect)
			}
		})
	}
}

func TestFormatVectors(t *testing.T) {
	for _, c := range loadVectors(t).Format {
		if c.Locale != "en" {
			continue
		}
		t.Run(c.Name, func(t *testing.T) {
			if got := Format(c.Format, c.Unit, c.Places, c.Value); got != c.Expect {
				t.Fatalf("got %q, want %q", got, c.Expect)
			}
		})
	}
}

func TestParseVectors(t *testing.T) {
	for _, c := range loadVectors(t).Parse {
		if c.Locale != "en" {
			continue
		}
		t.Run(c.Name, func(t *testing.T) {
			got, ok := Parse(c.Format, c.Unit, c.Text)
			if c.Expect == nil {
				if ok {
					t.Fatalf("got %v, want refused", got)
				}
				return
			}
			if !ok || got != *c.Expect {
				t.Fatalf("got %v (%v), want %v", got, ok, *c.Expect)
			}
		})
	}
}
