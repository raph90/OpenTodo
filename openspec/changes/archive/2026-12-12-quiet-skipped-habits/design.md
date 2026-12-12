## Context

The shell replaces pending notifications from a snapshot. Publishing normally waits 500 ms after changes.

## Goals / Non-Goals

Cancel pending reminders promptly without changing habit history or individual time semantics.

## Decisions

Use the existing skip records and schedule replacement bridge. Refresh following the local write so suspension during the debounce cannot leave yesterday’s schedule armed. Keep future times intact. No data model or dependency changes.

## Risks / Trade-offs

A device offline from another device’s skip needs to sync first. An extra schedule refresh costs a local read.

Local schedules, the in-app watcher and server push check the occurrence record for the firing day. This also covers one-offs whose timestamps do not move with the series.
