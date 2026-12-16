package sync

import (
	"context"
	"encoding/json"
	"strings"
)

// PersonalOwnersWith lists the accounts whose personal scope holds an entity
// of kind entity whose field holds value (the stored JSON text), such as the
// owners of an automatic measure (OpenSpec change measures, D4). Deleted
// entities are not left out: the caller reads each owner's rows.
func (s *Service) PersonalOwnersWith(ctx context.Context, entity, field string, value json.RawMessage) ([]string, error) {
	rows, err := s.reader().QueryContext(ctx, `SELECT DISTINCT scope_id FROM scope_fields
		WHERE entity = ? AND field = ? AND value = ? AND scope_id LIKE 'user:%'`, entity, field, string(value))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var scope string
		if err := rows.Scan(&scope); err != nil {
			return nil, err
		}
		out = append(out, strings.TrimPrefix(scope, "user:"))
	}
	return out, rows.Err()
}
