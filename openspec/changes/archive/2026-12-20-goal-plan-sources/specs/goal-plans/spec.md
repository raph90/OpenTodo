## MODIFIED Requirements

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
