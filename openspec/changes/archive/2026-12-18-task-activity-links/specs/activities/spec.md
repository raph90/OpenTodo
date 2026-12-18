## ADDED Requirements

### Requirement: Activities linked to tasks
A person SHALL be able to mark a task privately as an instance of an activity. Completing it SHALL add one usual serving on the logical day of completion, once per completed occurrence for a repeating task. Reopening or undoing completion SHALL remove only that completion’s generated entry. Logging an activity SHALL NOT complete tasks. Linking SHALL NOT backfill history.

Linking and completion SHALL work offline. Devices SHALL converge on the same links and count a completion once even after offline retries. Web and Go writes SHALL respect caller permissions. A collaborator SHALL NOT see the private link or generate a log for someone else.

#### Scenario: Complete a repeating task
- **WHEN** a person completes two different occurrences today and undoes the second
- **THEN** one serving remains for the first occurrence today

#### Scenario: Reopen after an independent log
- **WHEN** a person reopens a task after completing it and separately logging the same activity
- **THEN** only the separate log remains and recording another serving leaves the task open

#### Scenario: Two devices complete the same task
- **WHEN** the same person completes one linked task on two devices offline and syncs
- **THEN** both devices show one generated serving

#### Scenario: A task also completes a habit
- **WHEN** a task adds a serving to an activity linked to a habit
- **THEN** the log SHALL complete the full day only if “Also check in this habit” is enabled, without adding another serving
- **AND** Undo SHALL restore prior habit progress and leave independent logs alone
