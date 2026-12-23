## ADDED Requirements

### Requirement: Project deadlines on a plan
A goal's plan SHALL show, on the day it falls within the plan's weeks, the deadline of each live, unarchived project the goal is linked to and of each of their sub-projects, as a line naming the project as due. The line SHALL open the project, SHALL NOT count toward the plan's score, and a day holding one SHALL NOT be drawn as empty. A project not linked to the goal, directly or through an ancestor, SHALL NOT appear.

#### Scenario: A linked project's deadlines
- **WHEN** the goal Ship it is linked to Launch, due on 24 December, whose sub-project Ads is due on 22 December
- **THEN** the plan shows "Launch is due" on 24 December and "Ads is due" on 22 December, and choosing either opens that project
