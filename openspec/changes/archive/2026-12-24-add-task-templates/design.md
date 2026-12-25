# Design

## Context

Task lists, search, counts and notifications read tasks independently. A flag would require every reader to filter templates.

## Goals / Non-Goals

Keep a private reusable snapshot. Leave live tasks and project duplication unchanged.

## Decisions

- Add owner-scoped `task_template` to Schema, migrations, generated types, export, snapshot and Dexie. Keep name and a bounded versioned tree with local parent keys. Use existing tombstones and per-field ordering. Validate depth, size and references before writing.
- Reuse calendar-day arithmetic and ordering in web/src/lib/templates.ts. Give template creation an explicit field mapping and matching Go fixtures. Shift every date from the saved day to the use day in account time. Preserve wall time across DST. Reset execution history. Recheck destination access at use.
- Use mutateMany for a local tree and strict ops with notification on the server. REST collection GET and POST, DELETE by id and POST by id under /use serve CLI and MCP.
- Proposals/add-task-templates compares a compact list and a list with preview. The maintainer chose a Templates screen. The maintainer chose compact rows with steps revealed on demand. Follow “Where an item goes in the sidebar” and “One feature, one place”. Use the existing discovery menu and palette, PageHeader above PageBody, one scroll region, at most two chrome rows and seven properties. No new primary destination or shortcut. Load on demand, no dependency or material idle memory increase.

## Risks / Trade-offs

Field drift requires parity tests. Failed validation keeps the template available for retry. Do not copy membership or grant access through a stored id.

## Migration Plan

Ship additive storage before clients. Older clients need no task filtering. Rolling back UI leaves saved templates intact.

## Open Questions

None.
