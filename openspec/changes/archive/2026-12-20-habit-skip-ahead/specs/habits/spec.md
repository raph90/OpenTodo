## MODIFIED Requirements

### Requirement: Skip a day
While Habits is on, a habit's row menu, the phone row's sheet, the calendar block's menu and the habit page's log row (as **Skip**) SHALL offer **Skip this day** when its current occurrence is due today or earlier and is not kept, unless the habit has an amount. For a habit without a target it SHALL skip the current occurrence exactly as Skip does in a repeating task's menu, keeping the streak, with one Undo, offline too. For a habit with a target it SHALL record today as skipped and leave the series where it stands, since the habit is offered every day until its period is met, with one Undo, offline too. A habit made of instances SHALL offer **Skip next** and **Skip this instance** on the same terms. The calendar block of a habit whose current occurrence is on a day after today SHALL offer only **Skip this day** and **Mark as failed**, which SHALL skip that occurrence on its own day, failed for the second, as on a projected habit day, a target habit too, and SHALL leave today untouched.

#### Scenario: A rest day
- **WHEN** the person chooses Skip this day on Run on a Wednesday
- **THEN** Wednesday reads skipped, Run's streak holds, and Run is due on Friday

#### Scenario: A target habit
- **WHEN** the person opens Gym's menu, "3 times a week", and chooses Skip this day
- **THEN** today reads skipped and Gym is still offered tomorrow

#### Scenario: Skipping tomorrow from the calendar
- **WHEN** Gym, "4 times a week", stands on tomorrow at 8 am, and the person right-clicks its block in the Week and chooses Skip this day
- **THEN** tomorrow reads skipped, Gym's block leaves tomorrow for its next date, and today's record is unchanged
