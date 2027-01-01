## ADDED Requirements

### Requirement: Open a Breakdown item
On a goal's page, each item of the Breakdown SHALL be named by a button that opens what it is: a sub-goal its goal page, a habit its habit page, a project or label its list, and a task the task itself. The goal's own number SHALL open the measure, stat, habit or activities it reads; a number entered on the goal itself SHALL stay plain text, its history being on the same page.

#### Scenario: Open a sub-goal
- **WHEN** "Fitness" has the sub-goal "Run" and the owner chooses "Run" in Fitness's Breakdown
- **THEN** Run's goal page opens

#### Scenario: Open the measure a goal reads
- **WHEN** "Lighter" reads the measure "Body weight" and the owner chooses "Body weight" in its Breakdown
- **THEN** the measure's page opens
