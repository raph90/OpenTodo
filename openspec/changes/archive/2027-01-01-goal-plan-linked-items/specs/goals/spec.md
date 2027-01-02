## MODIFIED Requirements

### Requirement: Derived progress calculation
Each linked item SHALL score 0–100% locally on the device: habits by share of completed periods kept (no carry-over, current period excluded); projects by `completed / (completed + open)` over the tasks of the project and of each of its live sub-projects, at every depth; labels by `completed / (completed + open)`; metrics by movement from start to target (`total` or `latest`) or periods kept vs threshold (`running_average`); and sub-goals by child progress when `counts_towards_parent` is on. Goal progress SHALL be the weighted average capped at 100%, or 0%/100% by `done_at` when unlinked.

#### Scenario: Habit progress does not reward bunching
- **WHEN** a "3 times a week" habit has 3 check-ins in week 1 and 1 check-in in week 2
- **THEN** its score over those two completed weeks is 50%, not 66%

#### Scenario: A project with sub-projects
- **WHEN** the goal is linked to Wedding, which holds 10 tasks (8 done) and whose sub-projects hold 190 more (40 done)
- **THEN** the project scores 48 of 200, 24%
