# Spec Delta

## MODIFIED Requirements

### Requirement: Logging an activity
The owner SHALL be able to log an activity on any day up to today: the usual serving in one action, or an amount they give. An amount SHALL be greater than zero.

**Where:**
- On the Activities tab, activating an activity row SHALL open its page without logging. A separate “+” button SHALL log exactly one usual serving without navigating. Both actions SHALL work by touch, mouse and keyboard.
- On the Habits screen, the activity chips SHALL offer the same two actions. The chip row SHALL scroll sideways, and it SHALL be absent when there are no activities.
- A long press, right-click or the context-menu key on an activity row or chip SHALL ask for an amount and a day without also opening the page or logging a serving.
- "Log activity…" in the command menu SHALL take a name and an optional amount, optionally followed by the unit (`choc 45`, `choc 45g`, `takeaway`).

**Undo.** Every log SHALL show a toast with Undo. Undo SHALL take back that log's amount.

**Totals.** A day's total for an activity SHALL be the sum of every amount logged for that day, on every device. The owner SHALL be able to change or clear a day's total; a total SHALL never go below zero.

**Offline and sync.**
- Logging SHALL work offline.
- Logs from two devices on the same day SHALL both count once they sync, and SHALL never overwrite each other.

**Name matching.** A name SHALL match an activity whose name, ignoring case, equals it, starts with it, or has a word starting with it. An exact match SHALL win. Otherwise exactly one match logs it; more than one SHALL be refused, naming the matches; none SHALL be refused saying so.

#### Scenario: Open from either screen
- **WHEN** the owner selects Coffee on the Activities tab or its chip on the Habits screen
- **THEN** the Coffee page opens and its history is unchanged

#### Scenario: Keyboard logging
- **WHEN** the owner focuses the Coffee chip’s “+” and presses Space
- **THEN** the Habits screen stays open and today’s Coffee total increases by one usual serving

#### Scenario: One tap
- **WHEN** the owner taps “+” beside Chocolate (usual serving 20 g) on the Activities tab
- **THEN** 20 g is logged for today, today's total shows 20 g and a toast offers Undo

#### Scenario: An amount by name
- **WHEN** the owner runs "Log activity…" with `choc 45`
- **THEN** 45 g of Chocolate is logged for today

#### Scenario: An ambiguous name
- **WHEN** the owner has Chocolate and Chores and logs `ch 1`
- **THEN** nothing is logged and the message names Chocolate and Chores

#### Scenario: Two devices offline
- **WHEN** a phone logs 20 g of Chocolate and a laptop logs 45 g for the same day while both are offline, and both then sync
- **THEN** the day's total is 65 g on both

#### Scenario: Undo
- **WHEN** the owner logs a Takeaway and taps Undo
- **THEN** today's Takeaway total is what it was before

#### Scenario: Zero refused
- **WHEN** the owner logs Chocolate with amount 0
- **THEN** nothing is logged and the field says the amount must be more than zero
