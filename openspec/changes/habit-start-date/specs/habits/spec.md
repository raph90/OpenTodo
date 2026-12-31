## ADDED Requirements

### Requirement: Explicit start of habit history
An editor SHALL be able to set or clear an optional "Start date" when creating, converting or editing a habit. A date through logical today SHALL extend history back to the first scheduled day on or after that date. It SHALL never hide earlier records or the current occurrence. With no explicit date the existing earliest-record or current-occurrence rule SHALL apply. Changing only the start SHALL preserve creation time, task start, recurrence, due date, reminders and all records. It SHALL work offline with Undo. Concurrent start edits SHALL converge by last writer on that field without discarding independent check-ins.

#### Scenario: History without invented records
- **WHEN** a daily build habit due today gets a start date three days ago
- **THEN** the previous three days are available as missed, today stays due and no completion or activity is written

#### Scenario: A non-daily schedule
- **WHEN** a Monday and Friday habit due Friday gets a start date on the previous Sunday
- **THEN** Monday becomes editable, Sunday and Tuesday stay blank and Friday remains due

#### Scenario: Earlier evidence wins
- **WHEN** one device clears or shortens the start while another records an earlier eligible day offline
- **THEN** both devices retain the earlier record after sync and show history at least as far back as that record

#### Scenario: Unchanged by upgrade
- **WHEN** a device opens an existing habit without the field or saves only its title
- **THEN** its history retains the old boundary and no explicit start is inferred or saved

### Requirement: Backfill across habit surfaces
Newly eligible past days SHALL follow the existing rules for their habit type, including amounts, targets, instances and avoidance. The history grid, board, phone, numbers and existing logging interfaces SHALL agree on eligibility. Backfilling a day before the current occurrence SHALL use the owning schedule piece and leave the current occurrence untouched. Split boundaries and graduation gaps SHALL still apply. Only a full check-in SHALL confirm a day for a linked rolling stat. Offline changes SHALL update local results immediately and converge through the same dated records after sync. Server reads SHALL reflect only synced data.

#### Scenario: Confirm an earlier log
- **WHEN** an owner extends a daily habit to yesterday and marks yesterday Done in month history
- **THEN** yesterday's existing activity counts once, today is not confirmed and Undo removes the confirmation without deleting the activity

#### Scenario: Avoidance backfill
- **WHEN** an owner extends an avoidance habit to Monday and logs a slip on Tuesday
- **THEN** scheduled Monday reads clean, Tuesday breaks the streak and the series anchor stays unchanged

#### Scenario: A resumed series
- **WHEN** the start moves to before the first piece of a resumed habit
- **THEN** earlier dates use the first piece's rule, the graduation gap stays blank and records on later pieces keep their dates

### Requirement: Start date through existing integrations
Existing authorized task creates and edits, including MCP, SHALL accept the optional habit history date and permit clearing it. Habit reads SHALL expose the saved setting separately from the current date. Existing permissions SHALL apply. Devices SHALL support offline edits; connected interfaces SHALL see the converged setting after sync. Invalid inputs SHALL fail without partial writes.

#### Scenario: Invalid or unauthorized edit
- **WHEN** a writer sends a malformed or future start, or a read-only caller attempts a write
- **THEN** the existing interface reports invalid input or denies the write respectively and leaves the habit unchanged

#### Scenario: Sync then backfill
- **WHEN** a device extends the start offline and syncs before an authorized client uses the habit log route
- **THEN** the client can record a newly eligible scheduled day but an earlier unrecorded date outside history still fails with invalid input
