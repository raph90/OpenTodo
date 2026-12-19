# Spec Delta

## ADDED Requirements

### Requirement: Direct activity logs share one daily fill
With “Also check in this habit” enabled, direct additions offline SHALL each keep their activity entry. After sync in either order, all devices SHALL count the missing amount towards the linked habit's goal only once per day. Manual increments SHALL stay independent. Undo SHALL remove only the chosen log and reverse its fill only when no other contribution still supports it.

#### Scenario: Two offline additions
- **WHEN** two devices start with one of three steps recorded manually and each logs the activity offline for that day
- **THEN** each sees three steps immediately and both converge on two logs and three steps, not five, even after replay

#### Scenario: Undo one addition after sync
- **WHEN** the owner undoes one of those additions after sync
- **THEN** the other entry remains and the habit still shows three steps

#### Scenario: Undo the winning addition first
- **WHEN** the device whose completion won sync undoes its addition, changes the deadline and syncs before the other device undoes the remaining addition
- **THEN** the final Undo clears the retained completion and restores the due date without moving the new deadline or losing manual steps

#### Scenario: The winning device edited the deadline before checking in
- **WHEN** the other device undoes the last contribution after sync
- **THEN** the habit returns to the deadline the winning device saw before its check-in

#### Scenario: Independent withdrawals reach a device without Undo history
- **WHEN** two devices each undo their own addition offline after sharing the fill and a device without either Undo entry syncs both withdrawals
- **THEN** it restores the occurrence and series dates from the winning check-in, preserving later edits

#### Scenario: Undo a shared check-in on a moved or overdue habit
- **WHEN** two offline additions complete a moved open occurrence or advance an overdue habit and the owner undoes the winning addition first
- **THEN** the final Undo reopens the moved occurrence or restores the original due date, start and deadline only where the completion still owns the field

#### Scenario: Backdated additions on an unscheduled day
- **WHEN** two devices log an activity for a past day the linked amount habit was not scheduled
- **THEN** sync keeps both entries without creating a check-in or logging an extra serving

#### Scenario: Independent progress is not capped
- **WHEN** a direct addition fills the two remaining steps, the owner manually adds another step and then undoes the direct addition
- **THEN** the total reaches four before Undo and both manual steps remain afterwards

#### Scenario: Undo before the other device syncs
- **WHEN** two devices log offline and one undoes its addition before sync
- **THEN** the surviving log keeps the habit filled once without an extra activity entry

#### Scenario: Replay a backfill on an overdue habit
- **WHEN** an offline Undo removes the shared record for a backfill that did not move the series
- **THEN** sync restores the surviving check-in without advancing the series

#### Scenario: Another device adds a log after syncing the check-in
- **WHEN** the first device undoes its addition and the second device then undoes the remaining log
- **THEN** the second device restores the original check-in state and series dates without a local copy of the first Undo entry

#### Scenario: Undo in either order
- **WHEN** two consecutive additions support a fill and the owner undoes both in either order
- **THEN** only the last Undo removes the fill, even if Set total raised the activity total

#### Scenario: Manual correction
- **WHEN** the owner subtracts from a linked fill
- **THEN** undoing the subtraction restores the amount and completion, while undoing the original log instead leaves the correction intact and removes the log
