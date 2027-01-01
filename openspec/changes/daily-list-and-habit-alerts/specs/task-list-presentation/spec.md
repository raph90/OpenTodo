## ADDED Requirements

### Requirement: Distinct completed work
In project lists and Today, the built-in completed group SHALL have a divider, a shaded header and a checkmark in both themes. Its title, count, visibility and fold rules SHALL remain unchanged. This presentation SHALL work offline and follow synced task state without new writes.

#### Scenario: An ordinary section named Done
- **WHEN** a project contains a user section named Done
- **THEN** only the built-in completed group receives the special treatment

### Requirement: Aligned project task metadata
At widths that show property columns, project task rows SHALL share column positions regardless of missing values. Narrow lists SHALL keep the existing reflow and truncation without sideways scrolling. This SHALL work offline and recompute as metadata syncs.

#### Scenario: Mixed rows
- **WHEN** adjacent rows have a project name, a duration on only some rows and either a time, an overdue date or no date
- **THEN** project marks start together and estimates and dates each share a consistent end position
