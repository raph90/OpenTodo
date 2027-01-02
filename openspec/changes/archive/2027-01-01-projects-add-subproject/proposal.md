## Why

A sub-project can be added from its parent's row in the sidebar, but not on the All projects page, where people look at the whole tree and plan it. There they must create a project and then move it under its parent.

## What Changes

- Each row of the All projects table offers **Add sub-project**: a **+** beside the row's menu while it is hovered or focused with a mouse, and the first item of the row's menu for touch and the keyboard.
- Either opens a New sub-project prompt for that parent. Creating makes the sub-project under it, unfolds the parent and keeps the page open, so several can be added in a row.
- A project the person may not edit offers neither, as in the sidebar.

## Capabilities

### New Capabilities

### Modified Capabilities
- `project-organization`: Add a sub-project from its parent's row also on the All projects page.

## Impact

`web/src/app/ProjectsTable.tsx`, `ProjectsView.tsx`, `ProjectRowMenu.tsx`. No schema, server or dependency change.
