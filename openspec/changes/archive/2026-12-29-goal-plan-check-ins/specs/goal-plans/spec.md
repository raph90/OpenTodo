## ADDED Requirements

### Requirement: Habit check-ins on a plan
A planned habit check-in SHALL show its day's mark on a goal's plan and on the Plan tab, as the habit's own screens draw it: done, tiny version, skipped, failed, or open. A failed check-in SHALL show the red cross and a skipped one the horizontal line, as on Habits, and an open check-in whose day has passed the missed mark; no word SHALL stand beside a planned row, the mark saying it. A planned check-in's menu SHALL offer Done, Tiny version, Skipped and Failed, the day's current one checked, choosing the checked one again reopening the check-in, and Note…, which opens the day's note as Habits does. An avoidance habit's check-in SHALL offer Slipped and Skipped instead of the four. Each choice SHALL be one undoable change to that day's occurrence record, and SHALL show on Today and Habits as if made there. Logging a day that has an open planned check-in, from Today, Habits, the assistant, the API or the command line, SHALL write that check-in, never a later day's. Right-clicking any planned row SHALL open its menu.

#### Scenario: Failed on Today
- **WHEN** Gym is planned for today and the user marks it failed on Today
- **THEN** the plan shows Gym with the failed mark (red, with a cross) and no word beside it, and the week's score counts it as missed

#### Scenario: Logged by the assistant
- **WHEN** Gym is planned for today and tomorrow and the assistant logs today's Gym as failed
- **THEN** today's planned Gym is failed and tomorrow's stays open on the plan

#### Scenario: Fail from the plan
- **WHEN** the user right-clicks Gym on the plan and chooses Failed
- **THEN** Gym shows the failed mark, Habits shows today failed, and Undo opens it again

#### Scenario: Tiny version
- **WHEN** the user chooses Tiny version on a planned check-in
- **THEN** the plan shows the tiny mark and counts it as kept

#### Scenario: A note on the day
- **WHEN** the user chooses Note… on a failed check-in and writes "Knee hurt"
- **THEN** the day's note on Habits reads "Knee hurt"

#### Scenario: Reopen
- **WHEN** a check-in is skipped and the user chooses Skipped again
- **THEN** the check-in is open and no longer counted as missed while its day has not passed
