## ADDED Requirements

### Requirement: Goals based on stats
A goal SHALL accept a live effort, measured or composite stat as its source for Reach a target, Latest value or Average. It SHALL read one level per available day from the inclusive start through the earlier of today and the deadline. Reach SHALL keep the best level in the target direction. Average SHALL use the arithmetic mean of available days within the selected window. Stat readings SHALL be read-only and computed offline.

#### Scenario: A deadline before a new record
- **WHEN** Strength reaches 75 during June and 90 in July for a June goal of 80 starting at zero
- **THEN** the goal and chart use 75 and do not award July’s improvement

#### Scenario: Average with a missing day
- **WHEN** Health has no reading on the first day and scores 60 and 80 on the next two
- **THEN** the three-day average is 70

#### Scenario: Source unavailable
- **WHEN** a linked stat is deleted
- **THEN** its goal has no readings and cannot accept manual entries

### Requirement: Direct task contributions
A goal SHALL allow a weighted link to an individual non-habit task. A completed task contributes its full weight and an open task contributes zero. Deleted tasks and removed links SHALL be left out. A project SHALL continue to contribute the fraction of its eligible tasks completed.

#### Scenario: Task and project
- **WHEN** a completed task has weight two and a half-complete project has weight one
- **THEN** progress is five sixths and reopening the task brings progress to one sixth
