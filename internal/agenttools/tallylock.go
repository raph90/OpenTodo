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
var tallyTools = map[string]bool{"log_habit": true, "log_activity": true, "complete_tasks": true}

// LockTallies holds the tally lock until the returned func runs: REST holds it
// across planning and applying a write (as write does for MCP).
func (r *Registry) LockTallies() func() { return r.tallies.lock() }
