## ADDED Requirements

### Requirement: Activities sections
The owner SHALL be able to sort activities into named sections of their own on the Activities tab, separate from labels. A section SHALL belong to one tab (activities or measures) and SHALL have a name and a place in order. On the Activities tab:
- "Add section" SHALL make a section.
- Group by section SHALL list each section under its header, in order, then the activities in none. It SHALL be the default grouping once a section exists.
- A section's header menu SHALL rename it, move it up or down, or delete it.
- Deleting a section SHALL move its activities to none and offer undo.

A activity's form SHALL offer its section. The assistant's `list_activities` SHALL give each activity's `section_id`. A section SHALL sync as an op like any other entity.

#### Scenario: Grouped by section
- **WHEN** the owner adds the section Morning and puts two activities in it
- **THEN** the Activities tab, grouped by section, lists Morning with those two, then the rest

#### Scenario: Deleting a section
- **WHEN** the owner deletes Morning from its header menu
- **THEN** its activities move to none, and undo brings the section and their place in it back
