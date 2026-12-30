# Proposal

## Why

An effort score can recover without a single new log. To see how eating compared with personal targets over the last fortnight, score the amounts recorded on confirmed days instead.

## What Changes

- Let a measured stat read an activity as a daily or weekly rate over a configurable window.
- Let a shared habit confirm complete days. Show how many days counted and distinguish no data from zero.
- Support the full setup over MCP, including reusing an activity section and replacing one composite member without deleting its history.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `stats`: activity sources, scoring, coverage and a narrow exception to the restriction on MCP writes.
- `mcp-server`: discover sections, edit activities and configure measured and composite stats with existing permissions.

## Impact

Extend the web stat editor, synced stat fields, Go and TypeScript calculations, agent tools and guides. This advances the `agent-tools-complete` work in ROADMAP.md. No new dependencies or routes.

Out of scope: food recommendations, a meal database, changes to goal scoring, new effort rules and automatic changes to anyone's account.
