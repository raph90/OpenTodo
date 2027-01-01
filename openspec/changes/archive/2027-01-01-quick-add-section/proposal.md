## Why

Quick add reads a project (`#`), labels (`@`), a priority, an estimate and an assignee (`&`), but a task typed into a project lands outside its sections unless it is added from the section's own row. Picking a section then means opening the task afterwards.

## What Changes

- A `/name` token in quick add names a section of the line's target project (its `#project`, else the project the field adds to), matched like a project name: case, accents and spaces ignored, exact name first, then a unique prefix.
- The section is removed from the title, previewed as a dismissible chip and written as the task's `section_id` in its creating batch; it wins over the section of the row the line was typed in.
- Typing `/` at the start of a word lists the target project's sections, narrowed as typed; picking one inserts a token that names exactly that section.
- `/` inside a word (`and/or`, `30m/2h`, `#Home/Docs`) or before a digit (`/2`) stays text; so does a `/name` without a target project. A name that matches no section, or several, stays in the title with a grey chip saying so.
- The server's parser reads the same token with the same sections; the shared vectors cover it.

## Capabilities

### New Capabilities

### Modified Capabilities
- `natural-language-capture`: a section token, alongside the assignee token.

## Impact

- `web/src/lib/nlp` (parse, attributes, suggest, quickadd), the quick add surfaces that build the parse context and write the task, `internal/quickadd` and its vectors, `docs/quick-add.md`.
- No schema change: `section_id` is an existing task field.
