# Spec Delta

## ADDED Requirements

### Requirement: Keep the initial time in place during a pinch
In Day and Week, a two-finger pinch SHALL keep the minute midway between the fingers when the second finger lands at its original screen height throughout the pinch, within scroll limits. This SHALL work offline. The anchor SHALL last only for the gesture and SHALL NOT sync or affect another device.

#### Scenario: Fingers move in turn
- **WHEN** a person starts a pinch around 10:00 and spreads both fingers equally, with the grid redrawing after each finger moves
- **THEN** 10:00 stays at its starting height after each redraw, just as it does when both fingers move before one redraw

#### Scenario: A new pinch after release or cancellation
- **WHEN** either finger lifts or the system cancels its touch and a new pinch starts around 14:00
- **THEN** the grid zooms around 14:00 instead of the earlier time

### Requirement: Distinguish a second finger from other input during a habit hold
While a finger holds a calendar habit block still, a second touch SHALL cancel the hold for both fingers. An unrelated mouse or pen press or release SHALL neither cancel nor complete the finger's hold. This interaction SHALL work offline, without changing the habit locally or on sync.

#### Scenario: Mouse input during a hold
- **WHEN** a person holds a habit block still for half a second and presses and releases a mouse button elsewhere during the hold
- **THEN** the hold opens the menu only when the finger lifts

#### Scenario: Two fingers on the grid
- **WHEN** a second finger lands while the first holds a habit block and both fingers then lift
- **THEN** neither finger opens a habit menu
