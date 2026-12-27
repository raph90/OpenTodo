## ADDED Requirements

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
