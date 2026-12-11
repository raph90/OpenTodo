package sync

// Habit records: tallies (OpenSpec change `habit-targets`, design D2) and instances
// (change `habit-times`, D2). A tally is one
// device's count toward one day of an amount habit: an entity in the op log
// that lives in the scope of its habit series (the day's occurrence record
// may not exist yet: it is written when the day is done).
//
//   - creating needs a series the submitter can see and a role that may edit
//     tasks there, and the batch must name the series;
//   - series_id, date and device never change after creation;
//   - ops for a tally whose series was purged are discarded like comments'.
//
// An instance (one time of one day of a habit) follows the same rules with the key
// series_id, date and time. A tally's id is NameID(series_id:date:device), so a device
// writes only its own row; the server does not check the id, it keeps the key fixed.

// habitRecordState is what the resolver learned about one habit record id.
type habitRecordState struct {
	found bool   // stored before this batch
	scope string // the stored record's scope ("" when invisible to the submitter)
	key   habitRecordKey
}

// habitRecordKey is what never changes on a record: its series, date and third key field
// (a tally's device, an instance's time).
type habitRecordKey [3]string

// recordKeyFields: the fields that never change on each habit record kind, in key order.
var recordKeyFields = map[string]map[string]int{
	"habit_tally":    {"series_id": 0, "date": 1, "device": 2},
	"habit_instance": {"series_id": 0, "date": 1, "time": 2},
}

// recordThird is the name of the third key field per record kind.
var recordThird = map[string]string{"habit_tally": "device", "habit_instance": "time"}

func recordCacheKey(entity, id string) string { return entity + "\x00" + id }

// noteRecord collects the key fields of records created in a batch.
func (r *resolver) noteRecord(op Op) {
	i, ok := recordKeyFields[op.Entity][op.Field]
	if !ok {
		return
	}
	k := recordCacheKey(op.Entity, op.EntityID)
	b := r.batchRecord[k]
	if b == nil {
		b = &habitRecordKey{}
		r.batchRecord[k] = b
	}
	b[i] = string(op.Value)
}

// keyChanged reports an op that would change a field of key.
func keyChanged(op Op, key habitRecordKey) bool {
	i, ok := recordKeyFields[op.Entity][op.Field]
	return ok && string(op.Value) != key[i]
}

// record looks a habit record up in every scope, once per batch.
func (r *resolver) record(entity, id string) (*habitRecordState, error) {
	ck := recordCacheKey(entity, id)
	if st, ok := r.records[ck]; ok {
		return st, nil
	}
	st := &habitRecordState{}
	found, scope, _, _, err := r.pairHome(entity, id, "series_id", recordThird[entity])
	if err != nil {
		return nil, err
	}
	st.found, st.scope = found, scope
	if scope != "" {
		rows, err := r.tx.QueryContext(r.ctx, `SELECT field, value FROM scope_fields WHERE scope_id = ? AND entity = ? AND entity_id = ? AND field IN ('series_id','date',?)`, scope, entity, id, recordThird[entity])
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		for rows.Next() {
			var f, v string
			if err := rows.Scan(&f, &v); err != nil {
				return nil, err
			}
			st.key[recordKeyFields[entity][f]] = v
		}
		if err := rows.Err(); err != nil {
			return nil, err
		}
	}
	r.records[ck] = st
	return st, nil
}

// resolveRecord places a habit record op in its habit's scope.
func (r *resolver) resolveRecord(op Op) (scope, reason string, err error) {
	st, err := r.record(op.Entity, op.EntityID)
	if err != nil {
		return "", "", err
	}
	if st.found {
		if st.scope == "" {
			return "", ReasonForbidden, nil
		}
		if keyChanged(op, st.key) {
			return "", ReasonForbidden, nil
		}
		if !CanWrite(r.acc.roleIn(st.scope), "task", "completed_at") {
			return "", ReasonForbidden, nil
		}
		return st.scope, "", nil
	}
	b := r.batchRecord[recordCacheKey(op.Entity, op.EntityID)]
	if b == nil || StringOf([]byte(b[0])) == "" || keyChanged(op, *b) {
		return "", ReasonForbidden, nil
	}
	series := StringOf([]byte(b[0]))
	scope, reason, err = r.newChildScope(series)
	if err != nil || reason != "" {
		return "", reason, err
	}
	if !CanWrite(r.acc.roleIn(scope), "task", "completed_at") {
		return "", ReasonForbidden, nil
	}
	return scope, "", nil
}
