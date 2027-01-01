## REMOVED Requirements

### Requirement: Sub-goals in the sidebar
**Reason**: The owner does not want the goal tree in the sidebar; the Goals screen lists the same tree.
**Migration**: Open goals from the Goals screen, where sub-goals nest and fold as they did in the sidebar.

## ADDED Requirements

### Requirement: Sub-goals on the Goals screen
The Goals screen SHALL list each open sub-goal under its open parent goal, indented one level per depth like sub-projects; a sub-goal whose parent is completed, deleted or missing SHALL be listed at the top level. A goal with open sub-goals SHALL fold and unfold them (goal-editing "Fold subgoals on the Goals screen"), also with Left and Right on its row. The sidebar SHALL NOT list goals.

#### Scenario: A shared sub-goal
- **WHEN** "Run" counts towards both "Fitness" and "Race"
- **THEN** the Goals screen lists "Run" under each, and Right on "Race" then moves focus to the "Run" under "Race"

#### Scenario: No goals in the sidebar
- **WHEN** the user opens a goal's page
- **THEN** the sidebar shows the Stats, Goals and Measures links and no list of goals

### Requirement: Goal order
The Goals screen SHALL list goals and each goal's sub-goals in the manual order, or by date when **Sort by date** is checked in the page's menu: soonest target date first, then soonest start date, goals without dates last, then the manual order. The choice SHALL be stored on the device only. In the manual order each row SHALL carry a handle that drags it before or after one of its siblings, where it is released; a click on the handle SHALL offer Move up and Move down, and Alt+Up and Alt+Down SHALL move it one place among its siblings; each move SHALL write the goals' positions as operations, and a goal under several parents SHALL keep one position. By date there SHALL be no grip and no move.

#### Scenario: Moving a goal by hand
- **WHEN** the user drags "Open" above "Soon", chooses Move down from "Late"'s handle, or focuses "Late" and presses Alt+Down
- **THEN** the goal moves there among its siblings, on every device

#### Scenario: By date
- **WHEN** the user checks Sort by date
- **THEN** "Soon" (due in February) lists before "Late" (due in September), and "Open", with no date, last
