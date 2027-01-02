# goal-plans Specification

## Purpose
A plan for a goal with an end date: habit check-ins, activities and tasks put on its days as ordinary tasks, whether each was kept or missed, and a score for how closely the plan was kept, which never changes the goal's progress; and the goal page's header and link controls around it.

## Requirements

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

### Requirement: Moving and removing planned items
Dragging a planned item to another day, or choosing Move to… in its menu, SHALL move it: a task's due date changes, and a habit check-in becomes the check-in of the new day. A past item SHALL be movable. Choosing Remove from plan, or dragging the item back to the panel, SHALL take it off the plan: a task keeps its due date, and an open check-in or an open planned activity task is removed. An item on other goals' plans too SHALL stay, open, on theirs when it is removed from one, and SHALL keep every goal when it is moved. A removed item SHALL NOT count as missed.

#### Scenario: Gym on Wednesday instead
- **WHEN** Gym was planned on Tuesday, the user checked in on Wednesday, and then drags the item to Wednesday
- **THEN** Wednesday's Gym is kept, Tuesday shows nothing, and the week's score counts no miss

#### Scenario: Removed
- **WHEN** the user removes a planned task from the plan
- **THEN** the task keeps its due date and leaves the plan and its score

#### Scenario: Off one of two plans
- **WHEN** Run on Tuesday is on the plans of Get fit and Sleep well and the user removes it from Get fit's plan
- **THEN** the check-in stays open on Sleep well's plan and Today shows "Sleep well" under it

### Requirement: Kept, missed and the plan score
A planned item SHALL be kept when it is done (not skipped) on or before its day; a habit's check-in SHALL be kept when it is done, whenever it was ticked, since a check-in filled in later records its own day. It SHALL be missed when its day has passed and it is not kept, or when it is a skipped habit check-in outside the habit's away period. A skipped check-in inside the away period SHALL count as neither. Otherwise it SHALL be pending. Linked items SHALL count alike: a linked habit's day and a linked task on its do date as a planned item, a period's circle as kept when filled and missed when its period has ended unfilled, and a task from a time sector as kept when done and missed when its period has ended open. A start row and a project deadline SHALL NOT count. The plan score SHALL be kept ÷ everything planned (kept, missed and pending), as a whole percentage, for each week and for the whole plan, so a week planned ahead starts at 0% with an empty pie; a week's circles count in its week, a month's circles and month sector tasks in its month and the whole plan. It SHALL be absent while nothing is planned. The Plan header SHALL show the plan's score, and the goals list SHALL show it beside a goal's progress. An item on several plans SHALL count on each, and once on each. The score SHALL NOT change the goal's progress.

#### Scenario: Done early
- **WHEN** a task planned for Thursday is completed on Tuesday
- **THEN** it is kept

#### Scenario: Skipped is missed
- **WHEN** a planned check-in is skipped outside an away period
- **THEN** it is missed: it stays in the week's count and is never kept

#### Scenario: Today does not count against
- **WHEN** an item planned for today is not done yet
- **THEN** it is pending: it counts as planned, never as missed

#### Scenario: Planned ahead
- **WHEN** a week in the future has 3 planned items and none is done
- **THEN** its heading reads 0 of 3 with an empty pie, and ticking one makes it 1 of 3

#### Scenario: Counted on both plans
- **WHEN** Run on Tuesday is on two goals' plans and is done on Tuesday
- **THEN** it is kept on both plans

#### Scenario: A week's circles
- **WHEN** a linked habit is done 3 times a week and the week ended with 2 check-ins
- **THEN** the week counts 2 kept and 1 missed

### Requirement: Plan in the assistant's task tools
The assistant's task output SHALL include `plan_goal_id` and, when the task is on other goals' plans too, `plan_goal_ids`, and `update_tasks` SHALL accept `plan_goal_id` as a goal id or null, so the assistant can plan, move (with the due date) or unplan a task.

#### Scenario: The assistant plans a task
- **WHEN** the assistant updates a task with `plan_goal_id` set to a goal and a due date this week
- **THEN** the task appears on that day of the goal's plan

#### Scenario: Two goals in the output
- **WHEN** the assistant reads a task on the plans of two goals
- **THEN** `plan_goal_id` names the first and `plan_goal_ids` the second

### Requirement: Goal page header and links
The goal page's header SHALL show Edit and, for a goal with an end date, Plan; Add description, Mark done (or Reopen) and Delete SHALL be in its More actions menu, Delete last. The breakdown's link controls SHALL stay closed until the user chooses Link…, and close after linking or Cancel.

#### Scenario: Header actions
- **WHEN** the user opens a goal with an end date
- **THEN** the header shows Edit, Plan and More actions, and More actions lists Add description, Mark done and Delete

#### Scenario: Linking
- **WHEN** the user chooses Link…, picks a habit and chooses Link
- **THEN** the habit is linked and the link controls close

### Requirement: Project deadlines on a plan
A goal's plan SHALL show, on the day it falls within the plan's weeks, the deadline of each live, unarchived project the goal is linked to and of each of their sub-projects, as a line naming the project as due. The line SHALL open the project, SHALL NOT count toward the plan's score, and a day holding one SHALL NOT be drawn as empty. A project not linked to the goal, directly or through an ancestor, SHALL NOT appear.

#### Scenario: A linked project's deadlines
- **WHEN** the goal Ship it is linked to Launch, due on 24 December, whose sub-project Ads is due on 22 December
- **THEN** the plan shows "Launch is due" on 24 December and "Ads is due" on 22 December, and choosing either opens that project

### Requirement: Planning on several days
Each day of a goal's plan SHALL have a tick box, shown on hover or focus (always on a touch screen, and on every day once one is ticked). Shift with a tick SHALL tick every day from the last day ticked. Each week's heading and, once the plan spans months, each month's heading SHALL have a tick box that ticks that week's or month's days from today on, and unticks them when they are all ticked; a week or month wholly past SHALL have none. While days are ticked, a bar SHALL show how many, **Plan…** and **Clear**. Plan… SHALL open the day's picker, and the chosen habit, activity or task SHALL be planned on every ticked day as one undoable change, after which the ticks clear. Dragging a row from Add to plan onto a ticked day, or choosing from a ticked day's +, SHALL plan it on every ticked day too. A day that already has the item on this plan SHALL be left as it is. A habit SHALL be that day's check-in on each day, an activity a new task on each day, and a task SHALL be the task itself on the first day and a copy (its title, notes, project, section, labels, priority and estimate) on each of the others. The ticks SHALL belong to the open page and SHALL NOT be stored or synced.

#### Scenario: Gym for the rest of the week
- **WHEN** it is Wednesday, the user ticks this week's heading, chooses Plan… and picks the habit Gym
- **THEN** Gym's check-in is planned on Wednesday to Sunday, Monday and Tuesday are unticked, and one Undo takes all five off

#### Scenario: A task on three days
- **WHEN** the user ticks Monday, Wednesday and Friday and plans the task "Stretch" on them
- **THEN** "Stretch" is due on Monday and copies of it are due on Wednesday and Friday, each on the plan

#### Scenario: Already planned
- **WHEN** Salad is planned on Tuesday and the user plans it again on ticked Tuesday and Thursday
- **THEN** Thursday gets a Salad task and Tuesday keeps its one

#### Scenario: Shift for a run of days
- **WHEN** the user ticks the 3rd and Shift-ticks the 9th
- **THEN** the 3rd to the 9th are ticked

### Requirement: Plan tab
The Goals space SHALL have a Plan tab after Measures, at `/goals/plan`, listing the planned items of every goal for one period. A Day | Week | Month switch SHALL choose the period's length: a day, the user's week by their week start, or a calendar month. ‹ and › SHALL step to the previous and next period, the period's name SHALL stand between them, and a Today button SHALL return to the current period when another is shown. A By goal | By day switch SHALL choose the grouping, and SHALL be hidden in Day. The length and the grouping SHALL be remembered on the device; the tab SHALL open on the current period.

A line above the groups SHALL read the period's kept and counted items and how many are still to come, counting an item on several plans once; it SHALL be absent while nothing is planned in the period. By goal, each goal with items in the period SHALL have a heading with its name, linking to its page, and its kept of counted items, and its items under a heading for each of their days, in day order. Each goal SHALL fold to its heading, which keeps its figures; every goal SHALL start open. By day (and in Day), each day with items SHALL have a heading and its items, each naming the goals it is on on one line, an item a goal's links put there included. A day SHALL be named alike in both groupings. In Week and Month each such day SHALL fold and show its count of items: from today on a day SHALL start open, an earlier one folded, and a folded day with missed items SHALL read how many it missed instead; Day SHALL show its one day open. While Add to plan is open or an item is dragged, every goal and day SHALL be open. A goal or a day the user folds or opens SHALL stay so on the device. Kept, missed and pending SHALL follow "Kept, missed and the plan score". A period with nothing planned SHALL read "Nothing planned".

A month SHALL read week by week: each of its weeks with items, cut at the month's edges, SHALL have a heading with its dates and its kept, counted and to-come figures, and SHALL fold. In the current month a week that has ended SHALL start folded and the others open; in any other month every week SHALL start open. A week the user folds or opens SHALL stay so on the device.

#### Scenario: This week by goal
- **WHEN** Get fit has Gym planned on Monday, kept, and Run on Friday, still to come, and the user opens Plan in Week by goal
- **THEN** Get fit's heading reads 1 of 2 kept · 1 to go, and under it Monday lists Gym, ticked, then Friday lists Run

#### Scenario: One run for two goals by day
- **WHEN** Run on Tuesday is on Get fit's and Sleep well's plans and the user views the week by day
- **THEN** Tuesday lists Run once, naming Get fit and Sleep well, and the line above counts it once

#### Scenario: Last month
- **WHEN** the user chooses Month and then ‹
- **THEN** the previous month's items show with their final kept and missed, and Today returns to this month

#### Scenario: A month by weeks
- **WHEN** it is Wednesday 14 January, weeks start on Monday, Swim was planned and done on 6 January, Gym is planned today, and the user chooses Month
- **THEN** the weeks 5–11 and 12–18 January have headings, 5–11 folded and reading 1 of 1 kept, and choosing 5–11 opens it

#### Scenario: Nothing planned
- **WHEN** no goal has an item in the period
- **THEN** the tab reads "Nothing planned"

#### Scenario: Fold a goal
- **WHEN** the user folds Get fit in Week by goal
- **THEN** only its heading and 1 of 2 kept · 1 to go remain, and it is still folded when the tab opens again

#### Scenario: A linked task names its goal by day
- **WHEN** Book the band is dated today in the Wedding project, which Wedding ready links, and the user views today
- **THEN** its row reads Wedding ready

#### Scenario: Past days fold by day
- **WHEN** the user views this week by day on Wednesday, and Monday and Wednesday have items
- **THEN** Monday starts folded and Wednesday open, and choosing Monday opens it

#### Scenario: A folded day names what it missed
- **WHEN** Monday starts folded and holds one missed item
- **THEN** its heading reads "1 missed" where it would read its count

### Requirement: Doing the plan from the Plan tab
An item's tick SHALL complete or reopen it as on a goal's plan, with Undo. A missed item's menu SHALL offer Move to today, which moves it as "Moving and removing planned items" says, and every item's menu SHALL offer Move to…, choosing among the period's other days, and SHALL open its goal. Dragging an item onto another day SHALL move it as Move to… does.

On a wide screen the tab's Add to plan action SHALL open the goal page's "Add to plan" panel with, above its find field, a For picker of the open goals with an end date, remembered on the device. While the panel is open the tab SHALL list every day of the period by day, empty days included, every week of a month open without changing its saved fold, and without the grouping switch; the panel SHALL close when the tab does; a row dropped on a day, or a day chosen from a row's button among the period's days, SHALL be planned for the chosen goal as "Planning items" says.

#### Scenario: Catch up on a missed run
- **WHEN** Run was planned yesterday and not done, and the user chooses Move to today on it
- **THEN** Run is on today, pending, and no longer missed

#### Scenario: Plan from the tab
- **WHEN** the user opens Add to plan, chooses Run a half marathon under For, and drags the habit Run onto Thursday
- **THEN** Thursday lists Run naming Run a half marathon, and the goal's own plan shows Run on Thursday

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

### Requirement: A plan's kept share as a pie

Each percentage of a goal's plan (the whole plan, a month, a week) SHALL have a pie of the kept share before it, and each tally of the Plan tab (the period, a goal, a week) SHALL have one once anything is counted. The pie is decorative; the number beside it is the value.

#### Scenario: A week's pie

- **GIVEN** a week of a goal's plan with 2 of 6 check-ins kept
- **WHEN** the plan is shown
- **THEN** the week's heading reads "2 of 6 · 33%" with a pie a third filled before 33%

#### Scenario: The Plan tab's tally

- **GIVEN** a period with 2 of 6 kept and 3 to go
- **WHEN** the Plan tab shows it
- **THEN** the tally "2 of 6 kept · 3 to go" has a pie a third filled before it

### Requirement: A check-in's note on its row

A habit check-in on a goal's plan or the Plan tab SHALL show its day's note under its title, as plain text on one line; a record holding only the habit's own description shows none.

#### Scenario: A failed day with a note

- **GIVEN** Gym planned today, failed, with the note "Knee **sore**, rested"
- **WHEN** the goal's plan is shown
- **THEN** Gym's row shows "Knee sore, rested" under its title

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

### Requirement: From this time sector
A task of a linked project or label with a time sector, no due date and no start date, SHALL show in a "From this time sector" group under its period's heading when the period overlaps the goal's dates: a week's under that week, a month's under that month, and a quarter's under the first month of the quarter inside the goal's dates, marked with the quarter. Dragging it onto a day of its period SHALL set its due date, which replaces its sector as any do date does (time-sectors), as one undoable change. While it or an empty circle is dragged, the folded weeks of its period SHALL open, on the goal page and on the Plan tab, and when the drag ends they SHALL fold back, except the week it was dropped in. A task with a due date and a sector SHALL show on its due date only.

#### Scenario: A week's task
- **WHEN** a linked label's task "Write the speech" is in the sector of next week with no dates
- **THEN** next week's heading shows it under From this time sector, and dragging it onto Tuesday makes it due on Tuesday, shown on that day

#### Scenario: A quarter's task
- **WHEN** a linked project's task is in the sector 2027-Q1 with no dates and the goal runs from February
- **THEN** it shows under February, marked Q1

#### Scenario: A month's task onto a folded week
- **WHEN** the user drags a task of this month's sector while only this week is open
- **THEN** the month's other weeks open while it drags, and dropping it on a day three weeks ahead makes it due that day, shown with its week left open

### Requirement: Linked items above the plan
The goal page's linked items SHALL sit above the Plan section and SHALL fold, the fold remembered on the device and open until folded.

#### Scenario: Folded
- **WHEN** the user folds the linked items and opens the goal again later
- **THEN** the linked items are folded above the plan

### Requirement: A project's sub-projects in Add to plan
When Add to plan plans from a project, it SHALL list the project's own plannable tasks, then each open sub-project beneath it, at every depth, in project order, each under its name with its own plannable tasks. Each sub-project SHALL fold and unfold on its own, folding its sub-projects with it; which are folded SHALL be kept on the device and SHALL default to unfolded. While the find field has text, only the sub-projects holding a match SHALL show, unfolded.

#### Scenario: A project with nested sub-projects
- **WHEN** "Home" has the task "Call the plumber" and the sub-project "Kitchen", which has "Paint the walls" and the sub-project "Sink" with "Fix the tap", and the owner plans from Home
- **THEN** the panel lists Call the plumber, then Kitchen with Paint the walls, then Sink under Kitchen with Fix the tap

#### Scenario: Fold one branch
- **WHEN** the owner folds Sink, then folds and unfolds Kitchen
- **THEN** Kitchen shows Paint the walls again and Sink stays folded

#### Scenario: Find in a tree
- **WHEN** the owner types "tap"
- **THEN** only Fix the tap shows, under Kitchen and Sink
