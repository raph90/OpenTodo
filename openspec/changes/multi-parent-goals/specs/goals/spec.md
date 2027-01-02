## MODIFIED Requirements

### Requirement: Sub-goals and date clamping
A goal MAY belong to several parents. Each relationship SHALL have its own contribution setting and positive integer weight (default 1). Existing `parent_id` and `counts_towards_parent` relationships SHALL keep their meaning. For a sole legacy parent the child dates SHALL fit the parent, with narrowing applied in one batch. Shared goals SHALL retain independent dates. Adding or removing a parent SHALL NOT rewrite dates or history. Changes SHALL work offline and converge per relationship and field by last-writer-wins.

#### Scenario: Narrowing a parent goal's dates clamps sub-goals
- **WHEN** a sole legacy parent's target date moves before its child's target date
- **THEN** the child's target date is clamped in the same batch

#### Scenario: A weighted sub-goal
- **WHEN** a goal has a done sub-goal with weight 3 and an open sub-goal with weight 1, both counting towards it
- **THEN** the goal's progress is 75%

#### Scenario: The race moves
- **WHEN** Fitness and Race share Run and the Race deadline changes
- **THEN** Run retains its dates, check-ins and plan, and Fitness retains its score

### Requirement: Goal links and weights
Personal goal links SHALL support habits, projects, labels, tasks and goals. Each link SHALL identify the parent, target kind and target, with weight defaulting to 1 and creation and deletion times. Owners SHALL be able to add a goal from "Breakdown" using "Link" and "Goal", and manage parents from the child's editor, including by keyboard. Linking from the breakdown SHALL enable contribution. Removing a link SHALL affect only that relationship. Links SHALL work offline, sync only to the owner's devices, survive export and converge by last-writer-wins per field. A pair SHALL appear once. Self-links and cycles SHALL be refused. All devices SHALL suppress the same conflicting relationships if independent offline changes create a cycle.

#### Scenario: Linking a habit and a project with custom weights
- **WHEN** a user links a habit with weight 2 and a project with weight 1 to a goal
- **THEN** both links persist offline, sync to other devices, and weight the habit twice as heavily as the project

#### Scenario: Independent additions
- **WHEN** two offline devices link Run to different parents and reconnect
- **THEN** both links survive, and removing one leaves the other and Run intact

#### Scenario: Concurrent loop
- **WHEN** one device adds A under B and another adds B under A
- **THEN** both devices agree on the visible relationships after sync, both goals remain reachable and scores finish computing

### Requirement: Derived progress calculation
Each linked item SHALL score 0–100% locally: habits by share of completed periods kept (no carry-over, current period excluded); projects by `completed / (completed + open)` over the tasks of the project and of each of its live sub-projects, at every depth; labels by `completed / (completed + open)`; tasks by completion; metrics by movement from start to target (`total` or `latest`) or periods kept vs threshold (`running_average`); and contributing sub-goals by child progress for the respective parent's period under the existing period rules. Each parent SHALL average its direct inputs once per relationship using their weights, capped at 100%, or use 0%/100% by `done_at` when unlinked. Metric modes that exclude links SHALL continue to exclude them. Charts and calculations SHALL agree offline and converge from synced records.

#### Scenario: Habit progress does not reward bunching
- **WHEN** a "3 times a week" habit has 3 check-ins in week 1 and 1 check-in in week 2
- **THEN** its score over those two completed weeks is 50%, not 66%

#### Scenario: Shared progress
- **WHEN** Run scores 100% for each of two parents, weighs 3 in Fitness and 1 in Race, and each also has an unmet item of weight 1
- **THEN** Fitness reads 75% and Race reads 50% from one Run history

#### Scenario: A common ancestor
- **WHEN** both parents contribute equally to Health and are its only inputs
- **THEN** Health averages the two parent scores without adding Run as a third input

#### Scenario: A project with sub-projects
- **WHEN** the goal is linked to Wedding, which holds 10 tasks (8 done) and whose sub-projects hold 190 more (40 done)
- **THEN** the project scores 48 of 200, 24%

### Requirement: Sub-goals in the sidebar
The sidebar and Goals list SHALL show each open goal under every open parent, indented by depth in goal order. An open goal SHALL appear at the top level only if no open parent remains. Each occurrence SHALL open the same goal. Completed and pinned lists SHALL show each goal once. These views SHALL work offline and converge as relationships sync. The chevron and Left and Right keys SHALL fold and unfold parents. Folds SHALL default to open, remain local to the device and agree between views. Opening a goal SHALL temporarily reveal its ancestors without changing saved folds.

#### Scenario: Folding a goal on one device
- **WHEN** a user folds Fitness and reloads
- **THEN** Run stays hidden under Fitness on this device but remains visible under Race and under Fitness on another device

#### Scenario: Opening a folded sub-goal
- **WHEN** Fitness is folded and the user opens Run from the Goals screen
- **THEN** the sidebar reveals Run under Fitness and restores the fold when the user leaves Run

#### Scenario: Parent no longer visible
- **WHEN** Fitness closes while Race remains open
- **THEN** Run appears under Race only, and becomes a single top-level goal when Race closes too
