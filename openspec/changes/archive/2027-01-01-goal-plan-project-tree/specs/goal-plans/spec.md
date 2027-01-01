## ADDED Requirements

### Requirement: A project's sub-projects in Add to plan
When Add to plan plans from a project, it SHALL list the project's own plannable tasks, then each open sub-project beneath it, at every depth, in project order, each under its name with its own plannable tasks. Each sub-project SHALL fold and unfold on its own, folding its sub-projects with it; which are folded SHALL be kept on the device and SHALL default to unfolded. While the find field has text, only the sub-projects holding a match SHALL show, unfolded.

#### Scenario: A project with nested sub-projects
- **WHEN** "Home" has the task "Call the plumber" and the sub-project "Kitchen", which has "Paint the walls" and the sub-project "Sink" with "Fix the tap", and the owner plans from Home
- **THEN** the panel lists Call the plumber, then Kitchen with Paint the walls, then Sink under Kitchen with Fix the tap

#### Scenario: Fold one branch
- **WHEN** the owner folds Sink, then folds and unfolds Kitchen
- **THEN** Kitchen shows Paint the walls again and Sink stays folded

#### Scenario: Find in a tree
- **WHEN** the owner types "tap"
- **THEN** only Fix the tap shows, under Kitchen and Sink
