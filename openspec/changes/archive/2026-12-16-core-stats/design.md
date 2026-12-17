## Context
A flat list hides which stats feed a composite.

## Goals / Non-Goals
Foldable core stats. Preserve existing synced history.

## Decisions
Derive roots from live membership. Keep folding on this device independently of chart selection. Stop cycles along each path and retain unreachable rows.

## Risks / Trade-offs
Test previous data alongside new behavior and verify on narrow screens.
