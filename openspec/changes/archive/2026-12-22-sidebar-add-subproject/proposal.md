# Proposal

## Why

Adding a sub-project takes the Projects group's + menu, New project, and then picking the parent in the form (2026-12-22 owner request: "+ on hover of a project to add a subproject").

## What Changes

- A + on a project row with a mouse, beside its menu, that opens the New project form under that row with it as the parent.
- **Add sub-project** first in the row's menu, for touch and the keyboard.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-organization`: adding a sub-project from its parent's row.

## Impact

Web only: `SidebarProjects.tsx`, `ProjectRowMenu.tsx`, `index.css`, tests in `sidebarNewProject.test.tsx`. No op, API or dependency changes.
