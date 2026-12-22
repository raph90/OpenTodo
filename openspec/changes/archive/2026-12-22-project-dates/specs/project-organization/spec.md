## ADDED Requirements

### Requirement: Project dates
A project SHALL have an optional start date and an optional deadline, floating calendar dates stored as the additive op fields `start_date` and `deadline` (absent or null means unset). The start SHALL be on or before the deadline. A sub-project's dates SHALL sit inside its parent's: its start, or its deadline when it has no start, SHALL be on or after the parent's start, and its deadline, or its start when it has no deadline, SHALL be on or before the parent's deadline; an unset side of the parent sets no bound and an undated project always fits. The app, the REST API and the MCP tools SHALL refuse a write that breaks the rule, for the project or any of its sub-projects, and say why. The rule SHALL count relatives the person cannot see (a private sub-project of a shared parent) without naming them: for a shared project the app SHALL ask the server with `POST /api/v1/projects/{id}/dates-check` (start_date and deadline in, `{problem}` out: null when they fit, else the reason; 403 for a role that may not change the dates, 404 for a project the caller cannot open) before it writes, and SHALL write when the server cannot be reached. A change of dates in the app SHALL write only the dates the person changed, merged onto the stored ones when saved, and SHALL be one step of undo history; an undo or redo of it that would break the rule against the dates stored then SHALL be skipped and named. Sync SHALL keep dates as they arrive; a sub-project whose stored dates fall outside its parent's SHALL be flagged on its page and SHALL NOT be changed. "Dates…" in the project menu SHALL edit them for those who may change the project, and the project header SHALL show them.

#### Scenario: Set a project's dates
- **WHEN** the owner sets a start of 1 January and a deadline of 31 March in Dates…
- **THEN** the dates are written as one operation and the header reads them

#### Scenario: A sub-project outside its parent
- **WHEN** a sub-project's deadline is set after its parent's deadline
- **THEN** the write is refused with the parent's dates in the reason, and nothing is written

#### Scenario: Shrinking a parent past a sub-project
- **WHEN** a parent's deadline is moved before a sub-project's deadline
- **THEN** the write is refused naming the sub-project

#### Scenario: Undated parent
- **WHEN** a sub-project of a parent without dates gets any dates
- **THEN** the write is accepted

#### Scenario: Start after deadline
- **WHEN** a start later than the deadline is written
- **THEN** the write is refused

#### Scenario: Synced violation
- **WHEN** a device receives dates that put a sub-project outside its parent's
- **THEN** the dates are kept and the sub-project's header shows "Outside its parent's dates"

#### Scenario: Project synced before dates existed
- **WHEN** a device holds a project row received before the date fields existed
- **THEN** the project reads as undated, and no operation is written
