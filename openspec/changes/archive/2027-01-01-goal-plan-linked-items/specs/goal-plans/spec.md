## MODIFIED Requirements

### Requirement: Goal plan
A goal with an end date SHALL have a Plan section on its page, below its progress figures, its chart and its linked items. The plan SHALL list one foldable week from the week of its earliest planned item or this week, whichever is earlier (the end date's week once the goal has ended), to the week holding the end date, by the user's week start, numbered from the plan's first week. Each week header SHALL read its number, its dates, and kept of counted with its score. When the weeks start in more than one month, or a linked habit is done a number of times a month, each month's weeks SHALL sit under a heading naming the month and year, with the month's kept of counted and score once anything in it counts; a week belongs to the month it starts in. The current week SHALL be open, and the fold state SHALL be remembered on the device. Under an open week every day SHALL be listed, empty days included. Items planned after the end date's week SHALL be listed in an "After the end date" group, and items with the plan tag but no due date in a "No day" group. A goal without an end date SHALL show no Plan section.

#### Scenario: Weeks to the end date
- **WHEN** a goal ends four weeks from today and nothing is planned or linked
- **THEN** its page shows its chart, its linked items, then Plan with four or five weeks, this week open with its seven days, and no score

#### Scenario: Months over a longer plan
- **WHEN** a goal ends eleven weeks from today
- **THEN** its weeks are grouped under a heading for each month they start in, in order

#### Scenario: One month
- **WHEN** every week of the plan starts in the same month and no linked habit is done a number of times a month
- **THEN** the plan shows no month heading

#### Scenario: No end date
- **WHEN** a goal has no end date
- **THEN** its page shows no Plan section

### Requirement: Planning items
The user SHALL plan a habit check-in, an activity or a task on a day of the plan. On a wide screen the page's Plan action SHALL open an "Add to plan" side panel with a find field and the Calendar planning list's "Plan from" picker, whose sources SHALL be Habits and Activities, then Undated, then Inbox, No date, Earlier, each project, label and saved view. Undated SHALL list the open tasks of the goal's linked projects, with their sub-projects, and linked labels that have no due date, no start date and no time sector. The panel SHALL list the chosen source: open habits, listed activities, or the source's open tasks as the Calendar lists them, without habits, check-ins, activities or tasks already on this plan. The choice SHALL be remembered on the device apart from the Calendar's, Habits until one is made. Dragging a row onto a day SHALL plan it. On a phone each day SHALL have a + opening the same picker. A planned item SHALL be an ordinary task carrying the goal in `plan_goal_id`, its day its due date; an item planned for a second goal SHALL stay on the first goal's plan and carry the other goals in `plan_goal_ids`, each goal once:
- a habit check-in: that day's occurrence record of the habit, open, written when the day has none;
- an activity: a new task titled as the activity, due that day, linked to the activity so completing it logs it;
- a task: the task itself, its due date set to that day.

Each plan SHALL be one undoable change. Planned items SHALL appear on Today, the Calendar, Upcoming and Habits as the tasks and check-ins they are, and a planned row on Today and Upcoming SHALL show, under its title, a flag and the names of its goals, comma separated, read as "For {goals}".

#### Scenario: Gym on Tuesday
- **WHEN** the user drags the habit Gym onto Tuesday of this week
- **THEN** Tuesday lists Gym, Habits shows Gym due on Tuesday, and on Tuesday Today shows Gym's check-in

#### Scenario: An activity planned
- **WHEN** the user plans the activity Salad on Thursday and completes it on Thursday
- **THEN** Thursday's item is kept and one Salad is logged on Thursday

#### Scenario: Undo a plan
- **WHEN** the user plans a task and chooses Undo
- **THEN** the task has its previous due date and is not in the plan

#### Scenario: Planning from a project
- **WHEN** the user opens Add to plan, chooses the project Fitness in Plan from, and drags its task "Book a PT session" onto Friday
- **THEN** the panel lists only Fitness's open tasks, and Friday lists "Book a PT session"

#### Scenario: Undated
- **WHEN** the goal is linked to the project Wedding, whose sub-project Venue holds "Call the florist" with no dates and "Book the band" due on Friday, and the user chooses Undated
- **THEN** the panel lists "Call the florist" and not "Book the band"

#### Scenario: One run for two goals
- **WHEN** the user plans the habit Run on Tuesday for Get fit and again on Tuesday for Sleep well
- **THEN** Tuesday's check-in is on both plans, and on Tuesday Today shows Run with "Get fit, Sleep well" under it

### Requirement: Kept, missed and the plan score
A planned item SHALL be kept when it is done (not skipped) on or before its day; a habit's check-in SHALL be kept when it is done, whenever it was ticked, since a check-in filled in later records its own day. It SHALL be missed when its day has passed and it is not kept, or when it is a skipped habit check-in outside the habit's away period. A skipped check-in inside the away period SHALL count as neither. Otherwise it SHALL be pending. Linked items SHALL count alike: a linked habit's day and a linked task on its do date as a planned item, a period's circle as kept when filled and missed when its period has ended unfilled, and a task from a time sector as kept when done and missed when its period has ended open. A start row and a project deadline SHALL NOT count. The plan score SHALL be kept ÷ (kept + missed), as a whole percentage, for each week and for the whole plan; a week's circles count in its week, a month's circles and month sector tasks in its month and the whole plan. It SHALL be absent while nothing is counted. The Plan header SHALL show the plan's score, and the goals list SHALL show it beside a goal's progress. An item on several plans SHALL count on each, and once on each. The score SHALL NOT change the goal's progress.

#### Scenario: Done early
- **WHEN** a task planned for Thursday is completed on Tuesday
- **THEN** it is kept

#### Scenario: Skipped is missed
- **WHEN** a planned check-in is skipped outside an away period
- **THEN** it is missed and the week's score falls

#### Scenario: Today does not count against
- **WHEN** an item planned for today is not done yet
- **THEN** it is pending and the score does not count it

#### Scenario: Counted on both plans
- **WHEN** Run on Tuesday is on two goals' plans and is done on Tuesday
- **THEN** it is kept on both plans

#### Scenario: A week's circles
- **WHEN** a linked habit is done 3 times a week and the week ended with 2 check-ins
- **THEN** the week counts 2 kept and 1 missed

## ADDED Requirements

### Requirement: Linked items on a plan
A goal's plan and the Plan tab SHALL show, between the goal's start date (the first day of the week it was made in, when it has none) and its end date, what the goal's links ask for, worked out when shown and not stored:
- a linked habit without a weekly or monthly target: its check-in on each of its scheduled days, drawn and judged as a planned check-in;
- a task of a linked project, of any of its live unarchived sub-projects, or carrying a linked label, not a habit or a check-in: a row on its due date with its tick; a row on its start date with a start icon in place of the tick, which opens the task; both rows when it has both dates.

An item on the plan by hand and through a link SHALL show once, as the planned item. A sub-goal's linked items SHALL show on its parents' plans. A linked item SHALL have no Remove from plan; moving a linked task SHALL set its due date. Outside the goal's dates only planned items SHALL show.

#### Scenario: A sub-project's task
- **WHEN** the goal Get ready for the wedding is linked to Wedding, and Wedding's sub-project Venue holds "Book the band" due on Friday and starting on Monday
- **THEN** the plan shows "Book the band" on Monday with a start icon and no tick, and on Friday with its tick

#### Scenario: Planned and linked
- **WHEN** the habit Gym is linked to the goal and its Tuesday check-in was also planned on the goal
- **THEN** Tuesday shows Gym once, with Remove from plan in its menu

#### Scenario: Before the goal started
- **WHEN** a linked project's task was due before the goal's start date
- **THEN** the plan does not show it

### Requirement: A habit's weekly and monthly circles
A linked habit done n times a week SHALL show n circles on each week's heading inside the goal's dates, and one done n times a month n circles on each month's heading. Check-ins in the period SHALL fill circles in day order, each with its day under it: a week's circle its weekday's letter, a month's its day of the month. A check-in planned on a day of the period SHALL be a placed circle, showing its day's letter, and the habit SHALL show on that day; a check-in on another day SHALL fill a circle too, and a placed circle left open SHALL stay pending until the period ends. Dragging an empty circle onto a day of its period SHALL plan that day's check-in, as one undoable change.

#### Scenario: Three a week
- **WHEN** Swim is linked and done 3 times a week, and this week it was done on Monday and Thursday
- **THEN** the week's heading shows two filled circles marked M and T and one empty circle

#### Scenario: Placing a circle
- **WHEN** the user drags the empty circle onto Wednesday
- **THEN** Wednesday shows Swim, and the circle shows W

### Requirement: From this time sector
A task of a linked project or label with a time sector, no due date and no start date, SHALL show in a "From this time sector" group under its period's heading when the period overlaps the goal's dates: a week's under that week, a month's under that month, and a quarter's under the first month of the quarter inside the goal's dates, marked with the quarter. Dragging it onto a day SHALL set its due date, which replaces its sector as any do date does (time-sectors), as one undoable change. A task with a due date and a sector SHALL show on its due date only.

#### Scenario: A week's task
- **WHEN** a linked label's task "Write the speech" is in the sector of next week with no dates
- **THEN** next week's heading shows it under From this time sector, and dragging it onto Tuesday makes it due on Tuesday, shown on that day

#### Scenario: A quarter's task
- **WHEN** a linked project's task is in the sector 2027-Q1 with no dates and the goal runs from February
- **THEN** it shows under February, marked Q1

### Requirement: Linked items above the plan
The goal page's linked items SHALL sit above the Plan section and SHALL fold, the fold remembered on the device and open until folded.

#### Scenario: Folded
- **WHEN** the user folds the linked items and opens the goal again later
- **THEN** the linked items are folded above the plan
