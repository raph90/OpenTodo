## MODIFIED Requirements

### Requirement: A habit's weekly and monthly circles
A linked habit done n times a week SHALL show n circles on each week's heading inside the goal's dates, and one done n times a month n circles on each month's heading. Check-ins in the period SHALL fill circles in day order, each with its day under it: a week's circle its weekday's letter, a month's its day of the month. An open check-in already on a day of the period SHALL be a placed circle, showing its day's letter, whether this goal's plan, another goal's plan or the Calendar put it there, and the habit SHALL show on that day; a check-in on another day SHALL fill a circle too, and a placed circle left open SHALL stay pending until the period ends. Dragging an empty circle onto a day of its period SHALL plan that day's check-in, as one undoable change.

#### Scenario: Three a week
- **WHEN** Swim is linked and done 3 times a week, and this week it was done on Monday and Thursday
- **THEN** the week's heading shows two filled circles marked M and T and one empty circle

#### Scenario: Placing a circle
- **WHEN** the user drags the empty circle onto Wednesday
- **THEN** Wednesday shows Swim, and the circle shows W

#### Scenario: Scheduled for another goal
- **WHEN** Lift, 4 times a week, is linked to two goals, and the first goal's plan put Monday's check-in on the Calendar
- **THEN** the second goal's week also shows a circle marked M
