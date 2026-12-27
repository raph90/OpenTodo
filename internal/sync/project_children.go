package sync

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"slices"
	"strings"
)

// ProjectRow is one scope's record of a project, for the project-dates rule:
// its dates, parent and tombstone, and whether the reader's own scopes hold it.
type ProjectRow struct {
	Entity
	// Mine: in a scope userID reads (their own or a shared project's). Data
	// written before entity-id-ownership can hold the same id in several
	// scopes; only the reader's copy takes the reader's view of it.
	Mine  bool
	scope string
}

// ProjectChildren lists the live sub-projects of parentID in every scope,
// whoever can see them (OpenSpec change project-dates): the rule that a
// parent's dates hold its sub-projects' must see a private sub-project of a
// shared parent too. Callers name a child only when the user can see it.
// A parent_id is compared decoded, so an escaped id ("p") still matches.
func (s *Service) ProjectChildren(ctx context.Context, userID, parentID string) ([]ProjectRow, error) {
	all, err := s.projectDateRows(ctx, userID, `entity_id IN (SELECT entity_id FROM scope_fields WHERE entity = 'project' AND field = 'parent_id' AND json_valid(value) AND json_extract(value, '$') = ?)`, parentID)
	if err != nil {
		return nil, err
	}
	out := all[:0]
	for _, r := range all {
		// A row moved away since (its parent_id changed) is not a child.
		var p string
		if json.Unmarshal(r.Entity["parent_id"], &p) != nil || p != parentID {
			continue
		}
		// Nor is one whose owner can no longer see the parent (a member removed since, PR #159
		// review): the edge is not followed, as the hierarchy's own walk does (ownerSeesParent).
		var id string
		_ = json.Unmarshal(r.Entity["id"], &id)
		if ok, err := ownerHoldsParent(ctx, s.reader(), strings.TrimPrefix(r.scope, "user:"), id, parentID); err != nil {
			return nil, err
		} else if !ok {
			continue
		}
		out = append(out, r)
	}
	return out, nil
}

// ProjectDates is one live project's dates and parent in any scope, or nil
// (project-dates): a parent bounds its sub-projects whoever can see it. With
// copies in several scopes, the first scope's is read.
func (s *Service) ProjectDates(ctx context.Context, id string) (Entity, error) {
	all, err := s.projectDateRows(ctx, "", `entity_id = ?`, id)
	if err != nil || len(all) == 0 {
		return nil, err
	}
	return all[0].Entity, nil
}

// projectDateRows reads the live projects matching where, one record per
// scope (fields never mix across scopes): dates, sector, parent and tombstone only.
func (s *Service) projectDateRows(ctx context.Context, userID, where string, arg any) ([]ProjectRow, error) {
	var mine []string
	if userID != "" {
		acc, err := loadAccess(ctx, s.reader(), userID)
		if err != nil {
			return nil, err
		}
		mine = acc.scopes()
	}
	rows, err := s.reader().QueryContext(ctx, `SELECT scope_id, entity_id, field, value FROM scope_fields
		WHERE entity = 'project' AND field IN ('start_date', 'deadline', 'sector', 'deleted_at', 'parent_id') AND `+where+` ORDER BY scope_id`, arg)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	byKey := map[string]*ProjectRow{}
	var order []string
	for rows.Next() {
		var scope, id, field, value string
		if err := rows.Scan(&scope, &id, &field, &value); err != nil {
			return nil, err
		}
		key := scope + "\x00" + id
		r, ok := byKey[key]
		if !ok {
			r = &ProjectRow{Entity: Entity{"id": json.RawMessage(QuoteJSON(id))}, Mine: slices.Contains(mine, scope), scope: scope}
			byKey[key] = r
			order = append(order, key)
		}
		r.Entity[field] = json.RawMessage(value)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	out := make([]ProjectRow, 0, len(order))
	for _, k := range order {
		if r := byKey[k]; !r.Deleted() {
			out = append(out, *r)
		}
	}
	return out, nil
}

// ownerHoldsParent is ownerSeesParent, except that an unshared parent its owner
// has trashed still counts: restoring it keeps its dates, which must still hold
// its live sub-projects (PR #168 review). The removed-member filter is unchanged.
func ownerHoldsParent(ctx context.Context, q querier, actorID, child, parent string) (bool, error) {
	if ok, err := ownerSeesParent(ctx, q, actorID, child, parent); ok || err != nil {
		return ok, err
	}
	owner := actorID
	if err := q.QueryRowContext(ctx, `SELECT owner_id FROM project_scopes WHERE project_id = ?`, child).Scan(&owner); err != nil && !errors.Is(err, sql.ErrNoRows) {
		return false, err
	}
	var shared int
	if err := q.QueryRowContext(ctx, `SELECT COUNT(*) FROM project_scopes WHERE project_id = ?`, parent).Scan(&shared); err != nil || shared > 0 {
		return false, err
	}
	var n int
	err := q.QueryRowContext(ctx, `SELECT COUNT(*) FROM scope_fields WHERE scope_id = ? AND entity = 'project' AND entity_id = ?`, PersonalScope(owner), parent).Scan(&n)
	return n > 0, err
}
