## ADDED Requirements

### Requirement: Measures sections
The owner SHALL be able to sort measures into named sections of their own on the Measures tab, separate from labels. A section SHALL belong to one tab (activities or measures) and SHALL have a name and a place in order. On the Measures tab:
- "Add section" SHALL make a section.
- Group by section SHALL list each section under its header, in order, then the measures in none. It SHALL be the default grouping once a section exists.
- A section's header menu SHALL rename it, move it up or down, or delete it.
- Deleting a section SHALL move its measures to none and offer undo.

A measure's form SHALL offer its section. The assistant's `list_measures` SHALL give each measure's `section_id`. A section SHALL sync as an op like any other entity.

#### Scenario: Grouped by section
- **WHEN** the owner adds the section Morning and puts two measures in it
- **THEN** the Measures tab, grouped by section, lists Morning with those two, then the rest

#### Scenario: Deleting a section
- **WHEN** the owner deletes Morning from its header menu
- **THEN** its measures move to none, and undo brings the section and their place in it back
