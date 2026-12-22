package sync

import (
	"context"
	"encoding/json"
)

// ProjectChildren lists the live sub-projects of parentID in every scope,
// whoever can see them, with only their dates and parent (OpenSpec change
// project-dates): the rule that a parent's dates hold its sub-projects' must
// see a private sub-project of a shared parent too. Callers name a child only
// when the user can see it.
func (s *Service) ProjectChildren(ctx context.Context, parentID string) ([]Entity, error) {
	all, err := s.projectDateRows(ctx, `entity_id IN (SELECT entity_id FROM scope_fields WHERE entity = 'project' AND field = 'parent_id' AND value = ?)`, QuoteJSON(parentID))
	if err != nil {
		return nil, err
	}
	out := all[:0]
	for _, e := range all {
		// A row moved away since (its parent_id changed) is not a child.
		if string(e["parent_id"]) == QuoteJSON(parentID) {
			out = append(out, e)
		}
	}
	return out, nil
}

// ProjectDates is one live project's dates and parent in any scope, or nil
// (project-dates): a parent bounds its sub-projects whoever can see it.
func (s *Service) ProjectDates(ctx context.Context, id string) (Entity, error) {
	all, err := s.projectDateRows(ctx, `entity_id = ?`, id)
	if err != nil || len(all) == 0 {
		return nil, err
	}
	return all[0], nil
}

// projectDateRows reads the live projects matching where: dates, parent and tombstone only.
func (s *Service) projectDateRows(ctx context.Context, where string, arg any) ([]Entity, error) {
	rows, err := s.reader().QueryContext(ctx, `SELECT scope_id, entity_id, field, value FROM scope_fields
		WHERE entity = 'project' AND field IN ('start_date', 'deadline', 'deleted_at', 'parent_id') AND `+where+` ORDER BY scope_id`, arg)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	byID := map[string]Entity{}
	var order []string
	for rows.Next() {
		// One record per scope: data written before entity-id-ownership can hold the
		// same id in two accounts, and their fields must never mix.
		var scope, id, field, value string
		if err := rows.Scan(&scope, &id, &field, &value); err != nil {
			return nil, err
		}
		key := scope + "\x00" + id
		e, ok := byID[key]
		if !ok {
			e = Entity{"id": json.RawMessage(QuoteJSON(id))}
			byID[key] = e
			order = append(order, key)
		}
		e[field] = json.RawMessage(value)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	out := make([]Entity, 0, len(order))
	for _, id := range order {
		if e := byID[id]; !e.Deleted() {
			out = append(out, e)
		}
	}
	return out, nil
}
