## MODIFIED Requirements

### Requirement: Add a sub-project from its parent's row
A project row in the sidebar's Projects group, and a row of the All projects table, SHALL let the owner add a sub-project under it in one step, for each project they may edit.

- With a mouse, a **+** SHALL show beside the row's menu while the row is hovered or focused, named "Add a sub-project to <name>". It SHALL take no width at rest, and the row's count and shared mark SHALL leave it room.
- The row's menu SHALL list **Add sub-project** first, for touch and the keyboard.
- Either SHALL open the New project form directly under the row, with that project as the parent, the parent expanded and the name field focused. Creating SHALL make the sub-project under it; Parent project in the form can still change it.
- On the All projects page either SHALL open a New sub-project prompt for that parent instead: creating SHALL make the sub-project under it, unfold the parent and keep the page open. The + SHALL not show on touch, where the menu offers it.
- A project the owner may not edit SHALL offer neither.

#### Scenario: From the +
- **WHEN** the owner hovers Work and chooses its +, types Clients and chooses Create
- **THEN** the form opened under Work with Parent project: Work, and Clients is created one level under Work

#### Scenario: From the menu
- **WHEN** the owner opens Work's menu and chooses Add sub-project
- **THEN** the form opens under Work with Work as the parent

#### Scenario: From the All projects page
- **WHEN** the owner hovers Work on the All projects page, chooses its +, types Clients and chooses Create
- **THEN** Clients is created one level under Work, Work unfolds to show it, and the page stays open

