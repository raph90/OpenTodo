## MODIFIED Requirements

### Requirement: Effects on a stat
An effect SHALL be able to target a stat. Its amount SHALL be the points it adds, or takes when negative. Its source SHALL be one of:

| Source | Trigger | Points on a day |
|---|---|---|
| An activity | none | amount logged that day ÷ usual serving × points |
| A habit | done | points for a done day. For an amount habit: × that day's amount ÷ its daily target, so half the target gives half the points |
| A habit | tiny | points for a tiny day. With no tiny effect, a tiny day SHALL get half of done's points |
| A habit | failed | points on the date explicitly marked failed, or on an unattended due day itself once that day is over. A skip is excused. |
| A task | none | points on the day it is completed |
| A label or a project | done | points for each of its tasks completed that day |
| A label or a project | overdue | points for each of its open tasks that is overdue that day |
| A measure | over or under, with a threshold | points on each day its value is over (or under) the threshold |

Rules:
- A skipped habit day SHALL never move a stat.
- A project's tasks SHALL include those of its sub-projects.
- A task's overdue days SHALL be read from its current due date: moving a late task's date changes which past days it was overdue on.
- A measure's value on a day SHALL be its value at the end of that day, as the measure's page shows it.
- **Daily cap:** an effect MAY have a cap. Its points on a day SHALL then stop at the cap, in either direction.
- Points SHALL count on the owner's logical day (their day start), as habits and activities do.
- An effect whose source is deleted or in the Trash SHALL do nothing. Restoring the source SHALL bring its points back, including past days.
- Adding or removing an effect SHALL change the level as if it had always been there (or never had), from the day the stat was made.

**Offline and sync.** Adding, editing and removing an effect SHALL be ops. Two devices adding effects to one stat offline SHALL keep both.

#### Scenario: Chocolate by the gram
- **WHEN** Nutrition (baseline 50) has "Chocolate −1" and Chocolate's usual serving is 20 g, and the owner logs 45 g
- **THEN** Nutrition takes −2.25 and reads 47.75

#### Scenario: A missed call
- **WHEN** Family has "Call mum, failed −2" and Call mum is due on Sunday, and Sunday ends with no call
- **THEN** once Sunday is over, Family takes −2 on Sunday

#### Scenario: A skipped day
- **WHEN** the owner skips Sunday's Call mum
- **THEN** Family does not move

#### Scenario: A daily cap
- **WHEN** Organisation has "#admin done +2, cap +8", and the owner completes 20 #admin tasks in one afternoon
- **THEN** Organisation takes +8 that day

#### Scenario: Overdue tasks
- **WHEN** Organisation has "#admin overdue −1, cap −5", and three #admin tasks are overdue all of Tuesday
- **THEN** Organisation takes −3 on Tuesday

#### Scenario: A measure threshold
- **WHEN** Organisation has "Inbox over 20: −3", and the Inbox measure reads 23 on Wednesday
- **THEN** Organisation takes −3 on Wednesday

#### Scenario: An amount habit
- **WHEN** Hydration has "Water, done +4" and Water's daily target is 8 glasses, and the owner drinks 4 glasses
- **THEN** Hydration takes +2 that day

#### Scenario: A trashed task
- **WHEN** Focus has "Write the report +5", the task was completed on Monday, and the owner then moves it to the Trash
- **THEN** Focus no longer has Monday's +5

### Requirement: Immediate failed habit effects
A habit effect labelled failed SHALL apply once on the date explicitly marked failed. An unmarked missed day SHALL apply on that day, once it is over; today SHALL not be charged before it ends. Skips SHALL have no effect.

#### Scenario: Immediate failed habit effects
- **WHEN** a habit with a −2 failure effect is marked failed today
- **THEN** the stat loses two points today and undoing the mark removes that penalty.

#### Scenario: A missed day is charged on that day
- **WHEN** a daily habit with a −2 failure effect is left unticked on Saturday and ticked on Sunday
- **THEN** the stat's breakdown shows the failure under Saturday and only the done points under Sunday.
