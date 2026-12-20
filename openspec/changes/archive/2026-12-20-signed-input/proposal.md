# Proposal

## Why

On an iPhone, the points and amount fields of activity and stat effects open the decimal keypad, which has no minus key. Negative effects (a pizza −3 Nutrition) cannot be entered, so activities cannot be set up on a phone.

## What Changes

- A `SignedInput` primitive: the same text field with a ± button inside its end that flips the sign of the typed number without taking focus, so the keypad stays open.
- The amount, points and threshold fields of the activity effects editor, the goal form's activity effects and the stat effects editor use it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activities`: signed effect amounts can be entered on a touch keypad without a minus key.

## Impact

Fork task `8b4dfbfc-1249-8d76-943e-a445b6a5bd15` (P1). Web only: `web/src/ui/SignedInput.tsx`, `EffectsEditor`, `GoalEffectsField`, `StatEffectsEditor`. No op, API or dependency changes. Positive-only fields (caps, member weights, logged amounts) keep the plain field.
