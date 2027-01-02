## Context

The agent already validates a complete batch. Label workspace ids can represent the default in several ways.

## Goals / Non-Goals

Preserve the intended tree and filter meaning without changing storage or query syntax.

## Decisions

Resolve live parents before checking the final graph. Quote ambiguous names in both printers. Use the existing workspace resolver in the menu and repeat the check against stored labels before planning writes.

## Risks / Trade-offs

A stale picker can reference a removed target. Treat it as an empty plan.
