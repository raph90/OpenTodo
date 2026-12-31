package viewopts

import (
	"encoding/json"
	"errors"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

var ErrCard = errors.New("invalid card or item unavailable")

// CheckCards checks the proposed references, not names or copied task data.
// Existing unavailable targets can still be reordered or removed.
func CheckCards(value, before json.RawMessage, panels []string, lookup func(string) (opsync.Entity, error)) error {
	var cards, old []string
	if json.Unmarshal(value, &cards) != nil || cards == nil || len(cards) > 100 {
		return ErrCard
	}
	_ = json.Unmarshal(before, &old)
	seen := map[string]bool{}
	for _, ref := range cards {
		parts := strings.SplitN(ref, ":", 4)
		if len(parts) != 4 || strings.TrimSpace(parts[0]) == "" || strings.TrimSpace(parts[3]) == "" {
			return ErrCard
		}
		key, action, kind, id := parts[0], parts[1], parts[2], parts[3]
		if key == "panel" {
			if action != "log" || !slices.Contains(panels, "activity:"+id) {
				return ErrCard
			}
			key = ref
		}
		if seen[key] || !(kind == "activity" && (action == "open" || action == "log") ||
			kind == "habit" && (action == "open" || action == "check")) {
			return ErrCard
		}
		seen[key] = true
		if slices.Contains(old, ref) {
			continue
		}
		task, err := lookup(id)
		if err != nil {
			return err
		}
		if task == nil || kind == "activity" && !habits.IsListedActivity(task) ||
			kind == "habit" && (!habits.IsOpen(task) || habits.IsGraduated(task)) {
			return ErrCard
		}
	}
	return nil
}

func HasCards(value json.RawMessage) bool {
	var cards []string
	return json.Unmarshal(value, &cards) == nil && len(cards) > 0
}
