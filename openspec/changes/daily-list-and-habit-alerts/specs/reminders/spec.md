## ADDED Requirements

### Requirement: Quiet settled habit days
After a habit day is completed, failed or skipped, remaining reminders for that day SHALL be suppressed by the local watcher, phone schedule and server push once each knows the outcome. Reconciliation SHALL cancel pending local alerts offline and converge as outcome records sync. Other days and unfinished instances SHALL remain eligible. A cleared or deleted outcome SHALL not silence future eligible firings.

#### Scenario: Whole day settled
- **WHEN** a habit day is completed before a second reminder
- **THEN** the later alert is omitted and the next open day still reminds

#### Scenario: Partial completion
- **WHEN** only the first time of a habit is done and a later check-in remains open
- **THEN** the later reminder is retained until the whole day is settled

#### Scenario: Phone sync
- **WHEN** a skipped or failed occurrence syncs before an alert fires on the phone
- **THEN** the next schedule omits that alert without deleting the recurring reminder
