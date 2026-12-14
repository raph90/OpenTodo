# Spec Delta

## REMOVED Requirements

### Requirement: Skip this day
**Reason**: It withheld Skip from habits with a target, which people skip like any other, and goals now count a skipped day.
**Migration**: Replaced by "Skip a day" below, which offers it for a target habit too.

## ADDED Requirements

### Requirement: Skip a day
While Habits is on, a habit's row menu, the phone row's sheet, the calendar block's menu and the habit page's log row (as **Skip**) SHALL offer **Skip this day** when its current occurrence is due today or earlier and is not kept, unless the habit has an amount. For a habit without a target it SHALL skip the current occurrence exactly as Skip does in a repeating task's menu, keeping the streak, with one Undo, offline too. For a habit with a target it SHALL record today as skipped and leave the series where it stands, since the habit is offered every day until its period is met, with one Undo, offline too. A habit made of instances SHALL offer **Skip next** and **Skip this instance** on the same terms.

#### Scenario: A rest day
- **WHEN** the person chooses Skip this day on Run on a Wednesday
- **THEN** Wednesday reads skipped, Run's streak holds, and Run is due on Friday

#### Scenario: A target habit
- **WHEN** the person opens Gym's menu, "3 times a week", and chooses Skip this day
- **THEN** today reads skipped and Gym is still offered tomorrow

### Requirement: Clearing today brings the habit back
Clear on today in a habit's history or on the Habits board SHALL remove today's record and, when the habit's current occurrence is on a later day and no later day has a record, SHALL move the habit back to today, as taking a check-in back does, in the same batch with one Undo. Clear on an earlier day SHALL leave the habit where it stands.

#### Scenario: Cleared after a check-in
- **WHEN** Charge your car was checked in today, which moved it to tomorrow, and the person clears today in its history
- **THEN** today is due again and Skip this day is offered
