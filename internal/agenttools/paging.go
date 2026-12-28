package agenttools

// Keyset paging of the list tools: an opaque cursor of the last item's sort key and id.

import (
	"encoding/base64"
	"encoding/json"
	"sort"
)

type keyed[T any] struct {
	key, id string
	v       T
}

type cursorData struct {
	K string `json:"k"`
	I string `json:"i"`
}

func encodeCursor(key, id string) string {
	b, _ := json.Marshal(cursorData{K: key, I: id})
	return base64.RawURLEncoding.EncodeToString(b)
}

func decodeCursor(c string) (cursorData, error) {
	var d cursorData
	b, err := base64.RawURLEncoding.DecodeString(c)
	if err != nil || json.Unmarshal(b, &d) != nil || d.I == "" {
		return d, argErr("cursor: invalid cursor")
	}
	return d, nil
}

// page sorts items by (key, id) and returns at most limit of them after the
// cursor, with the cursor of the next page ("" when this is the last).
func page[T any](items []keyed[T], cursor string, limit int) ([]T, string, error) {
	sort.Slice(items, func(i, j int) bool {
		if items[i].key != items[j].key {
			return items[i].key < items[j].key
		}
		return items[i].id < items[j].id
	})
	start := 0
	if cursor != "" {
		c, err := decodeCursor(cursor)
		if err != nil {
			return nil, "", err
		}
		start = sort.Search(len(items), func(i int) bool {
			if items[i].key != c.K {
				return items[i].key > c.K
			}
			return items[i].id > c.I
		})
	}
	end := min(start+limit, len(items))
	out := make([]T, 0, end-start)
	for _, it := range items[start:end] {
		out = append(out, it.v)
	}
	next := ""
	if end < len(items) && end > start {
		last := items[end-1]
		next = encodeCursor(last.key, last.id)
	}
	return out, next, nil
}

// ---- argument parsing ----
