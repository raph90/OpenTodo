## Why

The owner finds the stat form hard to follow: Rests at, Effort lasts, the bands, Zero and Hundred, Floor, Fade and Confirm days with say nothing about what they do. The guide explains them, but nothing in the form leads there.

## What Changes

- Every field of the stat form (New stat, Edit stat) has a **?** after its label: hovering or focusing it shows a one- or two-sentence explanation, and a tap on a phone shows it under the label (the existing `FieldHint`).
- The form's footer has **Help**, which opens the Stats guide beside the form.
- No stored field, rule or calculation changes.

## Capabilities

### Modified Capabilities

- `stats`: the stat form explains its fields.

## Impact

`web/src/app/goals/StatForm.tsx`, `web/src/app/goals/StatMeasure.tsx`, locale strings. No server, op schema or API change.
