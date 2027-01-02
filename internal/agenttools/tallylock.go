package agenttools

import "sync"

// tallyLock serialises the calls that read a daily tally and write it back.
// Two logs could both read N and write N+1, or two task completions could
// each fill the same linked goal on different devices.
// It is one lock for the whole server, not one per account:
// editors of a shared habit are different accounts writing the same server
// tally (PR #80 review), and a log is one short write. The server's tallies
// (device "server" or "token:<id>") are written only in this process, so a
// lock here is enough; each other device writes its own tally.
type tallyLock struct{ mu sync.Mutex }

func (l *tallyLock) lock() func() {
	l.mu.Lock()
	return l.mu.Unlock
}

// tallyTools are the write tools that read a tally and write it back.
var tallyTools = map[string]bool{"log_habit": true, "log_activity": true, "complete_tasks": true,
	// A log corrected or removed bumps its log_revision from the one read (PR 209 review).
	"update_activity_log": true, "remove_activity_log": true,
	// A link reviews both activities' logs and the links between them, then writes
	// (PR 217 review): two reciprocal calls must not both pass the loop check.
	"link_activities": true}

// projectDatesLock serialises the writes that check a project's dates against
// its parent and sub-projects and then write them (OpenSpec change
// project-dates): two edits that each pass alone (a start moved past the
// deadline another edit moved in) must not both land. One lock for the
// server, as for tallies: parents and sub-projects can belong to different
// accounts, and a write is short. Sync from devices is not held: a clash that
// arrives that way is kept and flagged.
type projectDatesLock struct{ mu sync.Mutex }

func (l *projectDatesLock) lock() func() {
	l.mu.Lock()
	return l.mu.Unlock
}

// projectTools are the write tools that check project dates.
var projectTools = map[string]bool{"create_project": true, "update_project": true}

// LockProjectDates holds the project-dates lock until the returned func runs:
// REST holds it across checking and applying a project write.
func (r *Registry) LockProjectDates() func() { return r.projectDates.lock() }

// LockTallies holds the tally lock until the returned func runs: REST holds it
// across planning and applying a write (as write does for MCP).
func (r *Registry) LockTallies() func() { return r.tallies.lock() }
