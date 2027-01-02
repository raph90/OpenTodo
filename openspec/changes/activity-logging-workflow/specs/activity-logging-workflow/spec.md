## Purpose

Keep activity history, habit outcomes and rolling readings consistent when people record or correct a day from different places.

## ADDED Requirements

### Requirement: Dated logging and confirmation are separate
The activity "+" in lists and search and each "Log activity" card SHALL open the same dialog with the usual amount, logical today, an editable day through today and an optional note. Opening or cancelling SHALL write nothing. One submission SHALL add one entry with Undo, without navigation. Habit check-ins SHALL use the usual controls for the displayed eligible date. Distinct offline logs SHALL survive sync exactly once.

#### Scenario: Record from a search result
- **WHEN** the owner activates "+" beside a match with the keyboard or a pointer
- **THEN** the dialog opens without adding a serving, while Enter in the search field still logs the first match immediately

#### Scenario: Yesterday's meal
- **WHEN** someone chooses yesterday in a card's logging dialog and saves
- **THEN** yesterday gains the entry, today does not and no confirmation is inferred from the stat's choice of habit

#### Scenario: Finish recording
- **WHEN** the owner checks in "Log nutrition" for a displayed eligible date in a saved view or dashboard
- **THEN** that date's normal habit state updates in place, including on other devices after sync, and Undo of the check-in preserves independent logs

### Requirement: Compose cards in existing views and dashboards
The existing editors SHALL allow adding, configuring, reordering and removing individual cards. Each card SHALL offer actions appropriate to its item: open details, log an activity or check in a habit. Existing cards SHALL open details unless explicitly changed. An action card SHALL retain separate access to details. Configuring or removing a card SHALL NOT log, complete or delete its item. Card choices and order SHALL work offline and converge as one configuration per view after sync. A missing or inaccessible target SHALL expose neither its name nor value and SHALL offer no action on the target.

#### Scenario: No filter required
- **WHEN** someone saves a view with only eight activity cards and one habit card
- **THEN** it opens without a task query, unrelated tasks or an empty-results warning

#### Scenario: Alongside tasks
- **WHEN** someone adds a habit card to a saved view with a filter
- **THEN** the query and task count still describe only the matching tasks and the card remains available even with no matches

#### Scenario: Mixed dashboard
- **WHEN** a dashboard has six panels including a stat and a task list
- **THEN** the owner can still add eight activity actions and one habit action, and the original panels retain their order and behavior

#### Scenario: Different uses of one activity
- **WHEN** one view uses an activity to open details and another uses it to log
- **THEN** each honors its own selection after sync and opening details from either view writes nothing

### Requirement: A scheduled day has one outcome
An earlier habit start SHALL permit backfill without fabricating check-ins. For avoidance habits, unmarked scheduled days through today SHALL be clean, never overdue. A slip or legacy failure SHALL count against the habit once, never as an excused skip or completion. An ordinary skip SHALL be neutral. Build habits SHALL retain their existing outcomes. Corrections SHALL work offline and converge to a single outcome per occurrence across history, streaks, strength, goals, trends and stat effects.

#### Scenario: Legacy failure
- **WHEN** an avoidance habit has a historical failure stored as both failed and skipped
- **THEN** it breaks the streak like a slip, produces no completion serving and counts once for a configured failure effect

#### Scenario: Excused absence
- **WHEN** the owner replaces a slip with a skip offline
- **THEN** the day neither extends nor breaks the streak and the penalty disappears on every device after sync

### Requirement: Private activity contributions
An owner SHALL be able to link one activity to others. Each positive source entry SHALL contribute a fixed positive amount per log by default, or a positive amount per specified quantity, on the source date. Linked entries SHALL identify their source in history, count in totals and scores, and never trigger another link. Self-links, duplicate pairs and cycles SHALL be refused. Links, matches and corrections SHALL work offline and converge without duplicating contributions or exposing private data.

#### Scenario: Fixed and proportional
- **WHEN** a person logs 150 g once with a fixed link of one occasion and another link of 4 units per 50 g
- **THEN** the targets gain one occasion and 12 units respectively; correcting the amount to 50 g leaves one occasion and 4 units

#### Scenario: Independent logs and retries
- **WHEN** two devices log separate entries offline and sync the changes twice
- **THEN** each entry contributes once; moving or undoing one changes only its own contributions

### Requirement: Review historical overlap
Before applying a link to history the owner SHALL see proposed contributions by date and be able to match existing target entries instead of adding duplicates. Cancel SHALL preserve history and settings. Matches SHALL never overwrite or transfer ownership of original entries. The preview SHALL work offline, require review again if local inputs change before acceptance and flag newly discovered historical overlaps after sync. Devices SHALL converge on the same matches and totals.

#### Scenario: Already counted
- **WHEN** the owner matches an earlier cake log to an existing sugar entry for that date and accepts the preview
- **THEN** the sugar entry counts once and remains intact after removing the link or undoing the cake log

#### Scenario: An unmatched log
- **WHEN** the owner accepts a historical cake log without an existing sugar entry
- **THEN** a linked sugar occasion appears on that date without confirming the day

### Requirement: Explain the reading independently of point changes
The breakdown of an activity stat SHALL show dated amounts, which dates counted, coverage, rate calculation and score even for a first or unchanged reading. It SHALL distinguish a confirmed zero from an excluded day and no reading. It SHALL work offline, update on correction and converge after sync without changing the calculation or inventing points.

#### Scenario: First weekly rate
- **WHEN** the only confirmed date in a 14-day window has two occasions and six per week scores zero
- **THEN** the breakdown shows two actual occasions, one of 14 days counted, a rate of 2 divided by 1 times 7, and a score of zero even though the change is zero
