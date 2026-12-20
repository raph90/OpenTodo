# Spec Delta

## ADDED Requirements

### Requirement: Signed amounts on a touch keypad
Every field for an effect's amount, points or threshold SHALL offer a ± control inside the field that flips the sign of the typed number. The control SHALL keep focus in the field, so a phone's decimal keypad stays open and the field does not save until the person leaves it.

#### Scenario: Pizza on an iPhone
- **WHEN** the owner types 3 in Points for Pizza on Nutrition on an iPhone and taps ±
- **THEN** the field reads −3 with the keypad still open, and adding the effect saves −3

#### Scenario: Back to positive
- **WHEN** the field reads −1.5 and the owner taps ±
- **THEN** it reads 1.5
