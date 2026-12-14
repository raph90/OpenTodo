# Spec Delta

## ADDED Requirements

### Requirement: Subgoals nest on the Goals screen
The Goals screen SHALL list open goals in the sidebar's tree order: each subgoal directly after its goal and that goal's earlier subgoals, indented by its depth. Completed goals SHALL stay a flat list.

#### Scenario: Run under Health
- **WHEN** Health, Solo and then Run (a subgoal of Health) are created
- **THEN** the Goals screen lists Health, Run indented under it, then Solo
