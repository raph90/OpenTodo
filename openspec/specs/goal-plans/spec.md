# goal-plans Specification

## Purpose
A plan for a goal with an end date: habit check-ins, activities and tasks put on its days as ordinary tasks, whether each was kept or missed, and a score for how closely the plan was kept, which never changes the goal's progress; and the goal page's header and link controls around it.

## Requirements

### Requirement: Goal plan
A goal with an end date SHALL have a Plan section on its page, below its progress figures and its chart. The plan SHALL list one foldable week from the week of its earliest planned item or this week, whichever is earlier (the end date's week once the goal has ended), to the week holding the end date, by the user's week start, numbered from the plan's first week. Each week header SHALL read its number, its dates, and kept of counted with its score. When the weeks start in more than one month, each month's weeks SHALL sit under a heading naming the month and year, with the month's kept of counted and score once anything in it counts; a week belongs to the month it starts in. The current week SHALL be open, and the fold state SHALL be remembered on the device. Under an open week every day SHALL be listed, empty days included. Items planned after the end date's week SHALL be listed in an "After the end date" group, and items with the plan tag but no due date in a "No day" group. A goal without an end date SHALL show no Plan section.

#### Scenario: Weeks to the end date
- **WHEN** a goal ends four weeks from today and nothing is planned
- **THEN** its page shows its chart, then Plan with four or five weeks, this week open with its seven days, and no score

#### Scenario: Months over a longer plan
- **WHEN** a goal ends eleven weeks from today
- **THEN** its weeks are grouped under a heading for each month they start in, in order

#### Scenario: One month
- **WHEN** every week of the plan starts in the same month
- **THEN** the plan shows no month heading

#### Scenario: No end date
- **WHEN** a goal has no end date
- **THEN** its page shows no Plan section

### Requirement: Planning items
The user SHALL plan a habit check-in, an activity or a task on a day of the plan. On a wide screen the page's Plan action SHALL open an "Add to plan" side panel with a find field and the Calendar planning list's "Plan from" picker, whose sources SHALL be Habits and Activities, then Inbox, No date, Earlier, each project, label and saved view. The panel SHALL list the chosen source: open habits, listed activities, or the source's open tasks as the Calendar lists them, without habits, check-ins, activities or tasks already on this plan. The choice SHALL be remembered on the device apart from the Calendar's, Habits until one is made. Dragging a row onto a day SHALL plan it. On a phone each day SHALL have a + opening the same picker. A planned item SHALL be an ordinary task carrying the goal in `plan_goal_id`, its day its due date:
- a habit check-in: that day's occurrence record of the habit, open, written when the day has none;
- an activity: a new task titled as the activity, due that day, linked to the activity so completing it logs it;
- a task: the task itself, its due date set to that day.

Each plan SHALL be one undoable change. Planned items SHALL appear on Today, the Calendar, Upcoming and Habits as the tasks and check-ins they are.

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

### Requirement: Moving and removing planned items
Dragging a planned item to another day, or choosing Move to… in its menu, SHALL move it: a task's due date changes, and a habit check-in becomes the check-in of the new day. A past item SHALL be movable. Choosing Remove from plan, or dragging the item back to the panel, SHALL take it off the plan: a task keeps its due date, and an open check-in or an open planned activity task is removed. A removed item SHALL NOT count as missed.

#### Scenario: Gym on Wednesday instead
- **WHEN** Gym was planned on Tuesday, the user checked in on Wednesday, and then drags the item to Wednesday
- **THEN** Wednesday's Gym is kept, Tuesday shows nothing, and the week's score counts no miss

#### Scenario: Removed
- **WHEN** the user removes a planned task from the plan
- **THEN** the task keeps its due date and leaves the plan and its score

### Requirement: Kept, missed and the plan score
A planned item SHALL be kept when it is done (not skipped) on or before its day; a habit's check-in SHALL be kept when it is done, whenever it was ticked, since a check-in filled in later records its own day. It SHALL be missed when its day has passed and it is not kept, or when it is a skipped habit check-in outside the habit's away period. A skipped check-in inside the away period SHALL count as neither. Otherwise it SHALL be pending. The plan score SHALL be kept ÷ (kept + missed), as a whole percentage, for each week and for the whole plan. It SHALL be absent while nothing is counted. The Plan header SHALL show the plan's score, and the goals list SHALL show it beside a goal's progress. The score SHALL NOT change the goal's progress.

#### Scenario: Done early
- **WHEN** a task planned for Thursday is completed on Tuesday
- **THEN** it is kept

#### Scenario: Skipped is missed
- **WHEN** a planned check-in is skipped outside an away period
- **THEN** it is missed and the week's score falls

#### Scenario: Today does not count against
- **WHEN** an item planned for today is not done yet
- **THEN** it is pending and the score does not count it

### Requirement: Plan in the assistant's task tools
The assistant's task output SHALL include `plan_goal_id`, and `update_tasks` SHALL accept `plan_goal_id` as a goal id or null, so the assistant can plan, move (with the due date) or unplan a task.

#### Scenario: The assistant plans a task
- **WHEN** the assistant updates a task with `plan_goal_id` set to a goal and a due date this week
- **THEN** the task appears on that day of the goal's plan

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
