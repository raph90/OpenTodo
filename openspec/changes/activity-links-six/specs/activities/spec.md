# Spec Delta

## ADDED Requirements

### Requirement: REST actions preserve the original linked day
REST writes SHALL commit the source and its generated changes together. Offline clients SHALL retain their local data until sync and converge on the same servings and habit days after sync. Manual logs SHALL remain independent.

#### Scenario: Backdated recurring completion
- **WHEN** a recurring task occurrence completes through REST with a past completion timestamp
- **THEN** the generated serving and opted-in habit check-ins use the logical day of that timestamp in the user's time zone with their day start

#### Scenario: Delete, reopen or reset
- **WHEN** an occurrence is deleted, a final habit day reopens tomorrow, or a checklist reset reopens children
- **THEN** each affected completion loses its own serving, using the final habit's due date when no occurrence date exists

### Requirement: An overdue habit checks in on the activity day
An opted-in habit SHALL record a reverse check-in only on the activity day. Offline and online logs SHALL converge on that same day after sync.

#### Scenario: An older due date remains outstanding
- **WHEN** an activity checks in a plain habit and an amount habit due yesterday
- **THEN** both record today's activity on today's occurrence and the amount counts today, not yesterday

### Requirement: Shared progress survives corrections and history expiry
Devices SHALL reconcile corrected progress and local Undo or Redo offline, then converge after sync. They SHALL retain each active serving's accepted or declined habit days independently of Undo history. They SHALL preserve unrelated manual logs.

#### Scenario: Correct a split day
- **WHEN** two devices meet a goal together and a correction drops the total below it
- **THEN** both retract the generated serving and reopen the occurrence or final series even after unlinking
- **AND** restoring progress cannot restore a serving on an inactive link

#### Scenario: Link changes and history expiry
- **WHEN** two tasks contribute and one completion is undone after link changes or expiry of the other's history
- **THEN** the remaining serving keeps a check-in only for days it accepted at completion

#### Scenario: Upgrade on the last day
- **WHEN** a task completed before upgrade lacks a recorded check-in date, a second task contributes after upgrade and both are undone in order
- **THEN** the original serving identifies the day and the final habit reopens

### Requirement: Moving a serving keeps its source
Activity History SHALL preserve a generated log's source through date changes and Undo offline. Synced devices SHALL converge on the same remaining logs.

#### Scenario: Take back the source
- **WHEN** a generated log moves and the original task reopens or habit check-in is taken back
- **THEN** the moved log disappears without affecting manual logs
- **AND** Undo restores the moved entry once and undoing the move restores its original date
