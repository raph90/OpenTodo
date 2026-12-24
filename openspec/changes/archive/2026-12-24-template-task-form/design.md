## Context
Templates hold a tree of task setup. Live task editors normally write immediately.
## Goals / Non-Goals
Keep edits local until Save. Exclude live history, files and conversations.
## Decisions
Use shared task controls with local draft callbacks. Add optional stats per step to version 1. Copy only configuration with fresh effect IDs.
## Risks / Trade-offs
Older readers skip stats. Test both copy paths and cancellation.
