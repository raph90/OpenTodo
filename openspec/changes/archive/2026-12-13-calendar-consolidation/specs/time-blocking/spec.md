## ADDED Requirements
### Requirement: Remember grid zoom
Day and Week SHALL share one device-local hour height between 24 and 192 CSS pixels, defaulting to 48. Wheel, pinch, Safari gestures and the existing menu SHALL share the same scale without changing a drag in flight.
#### Scenario: Return to the grid
- **WHEN** a person zooms the grid and returns after the setting is saved
- **THEN** the saved hour height is restored and other calendar preferences remain unchanged
