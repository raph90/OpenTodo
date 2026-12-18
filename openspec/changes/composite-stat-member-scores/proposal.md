# Proposal

## Why

“Made of” shows each member's share and weight, but not how that member is doing. Reading its score currently means opening its own page.

## What Changes

- Show each direct member's current score beside its name on the composite stat page.
- Show “No reading” when the member has no score, just as on its own page.
- Keep score calculation, weights, shares and member controls unchanged. Dashboard and Activities are out of scope.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `stats`: extend “Composite stat screens” to show the member's score.

## Impact

This addresses fork task `bc8f9d7f-55b1-480f-b79e-ef6c959bf927`; it does not advance a separate roadmap item. Only the web detail page and its documentation change. No API, storage or sync changes.
