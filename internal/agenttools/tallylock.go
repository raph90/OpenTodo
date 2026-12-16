package agenttools

import "sync"

// tallyLocks serialises, per account, the calls that read a daily tally and
// write it back (log_habit, log_activity): two at once would both read N and
// write N+1 (PR #78 review). The server's tallies (device "server" or
// "token:<id>") are written only in this process, so a lock here is enough;
// each other device writes its own tally.
type tallyLocks struct {
	mu    sync.Mutex
	users map[string]*sync.Mutex
}

func (l *tallyLocks) lock(userID string) func() {
	l.mu.Lock()
	if l.users == nil {
		l.users = map[string]*sync.Mutex{}
	}
	m, ok := l.users[userID]
	if !ok {
		m = &sync.Mutex{}
		l.users[userID] = m
	}
	l.mu.Unlock()
	m.Lock()
	return m.Unlock
}

// tallyTools are the write tools that read a tally and write it back.
var tallyTools = map[string]bool{"log_habit": true, "log_activity": true}

// LockTallies holds the account's tally lock until the returned func runs:
// REST holds it across planning and applying a log (as write does for MCP).
func (r *Registry) LockTallies(userID string) func() { return r.tallies.lock(userID) }
