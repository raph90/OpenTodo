## MODIFIED Requirements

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
