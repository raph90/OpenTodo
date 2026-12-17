## Why
A flat list hides which stats feed a composite.

## What Changes
The Stats tab SHALL label top-level stats Core stats and nest members under every composite they belong to. Each composite with members SHALL fold independently without changing chart selection.

## Capabilities
### New Capabilities
None.
### Modified Capabilities
- `stats`: Foldable core stats

## Impact
Derive roots from live membership. Keep folding on this device independently of chart selection. Stop cycles along each path and retain unreachable rows.
