## ADDED Requirements

### Requirement: Create a subgoal from the overview
Each open goal in the Goals list SHALL reveal a named plus button on hover or keyboard focus and make it available on touch. It SHALL open the new goal form with that goal selected as a contributing parent of weight one. Save SHALL work offline and sync the goal and link through the existing operations. Cancel SHALL write nothing.

#### Scenario: Shared parent
- **WHEN** someone uses the plus beside either appearance of Run and saves Shoes
- **THEN** one Shoes goal belongs to Run and appears under each expanded Run row

#### Scenario: Cancel
- **WHEN** the user cancels the prefilled form
- **THEN** the list and fold state are unchanged
