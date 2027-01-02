## MODIFIED Requirements

### Requirement: Label and project terms
`@name` SHALL match tasks carrying the label with that name, and `@@name` SHALL also match tasks carrying any of that label's sublabels, at any depth (OpenSpec `labels` "Sublabels"). `#name` SHALL match tasks whose project has that name and `##name` SHALL also match tasks in that project's descendants. `no labels` and `no project` SHALL match tasks with an empty label array or no project. When several labels or projects share a name, the term SHALL match any of them. The device and the server SHALL read `@@` the same way, from the labels as they are synced, so a saved view and a routine list the same tasks offline and on the server.

#### Scenario: Label term
- **WHEN** the user enters `@errand`
- **THEN** every open task whose labels include the label named "errand" is listed and no other

#### Scenario: Label with sublabels
- **WHEN** "Work" has the sublabel "Meetings", which has "1:1s", and the user enters `@@Work`
- **THEN** open tasks carrying "Work", "Meetings" or "1:1s" are listed, while `@Work` lists only tasks carrying "Work"

#### Scenario: Project with descendants
- **WHEN** "Work" contains "Client A" and the user enters `##Work`
- **THEN** open tasks of "Work" and of "Client A" are listed, while `#Work` lists only tasks of "Work"

#### Scenario: Inbox tasks
- **WHEN** the user enters `no project & p1`
- **THEN** priority-1 tasks without a project are listed
