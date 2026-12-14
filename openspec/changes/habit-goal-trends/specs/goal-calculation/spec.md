# Spec Delta

## ADDED Requirements

### Requirement: A goal's change over time
A goal SHALL show its progress now against its progress a week and a month ago, each computed from the evidence as it stood at the end of that day, in points, with a green up arrow for a rise and a red down arrow for a fall. Before the goal's start date there SHALL be no comparison. The goal's page SHALL show both; the Goals list and Today's pinned goals SHALL show the week's.

#### Scenario: A task finished this week
- **WHEN** a goal linked to a project of three tasks had one done a week ago, and a second is completed today
- **THEN** its week's change reads up 33 points on last week
