## Context
An early check-in belongs to the scheduled date. A later series date can also leave an open record behind.
## Goals / Non-Goals
Allow a correction without changing the new schedule. No new future check-ins.
## Decisions
Expose saved future dates in the month grid. Restrict their existing day menu to Clear and use the same undoable operations. Exclude unmarked future dates from history in Go and TypeScript. No schema, dependency, chrome, property, navigation, scroll or shortcut changes.
## Risks / Trade-offs
Removing an occurrence can leave a scheduled date visible. Test saved and projected dates separately.
