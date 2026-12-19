# Spec Delta

## ADDED Requirements

### Requirement: Review and reverse linked task activity

The device assistant SHALL show linked activity logs, retractions and any generated habit changes before confirmation. Both device and server proposals SHALL apply the selected changes once without generating further linked effects. Review, apply, Undo and Redo SHALL work offline once a proposal arrives. Devices SHALL converge on the same logs and habit progress after sync.

#### Scenario: Complete a linked task
- **WHEN** the device assistant proposes completing a task linked to an activity
- **THEN** review shows the serving and any generated check-in without writing either
- **AND** confirming all changes adds one serving and applies the proposed check-in once

#### Scenario: Reopen a linked task
- **WHEN** the device assistant proposes reopening the task after a separate log of the same activity
- **THEN** review shows the retraction and confirmation removes only the generated serving

#### Scenario: Apply an existing server proposal
- **WHEN** a user accepts a server proposal that includes a linked serving
- **THEN** only the reviewed serving is logged

#### Scenario: Two reviewed batches share a check-in
- **WHEN** two separate assistant batches complete tasks that share a generated habit check-in
- **THEN** undoing either batch removes its serving but leaves the check-in
- **AND** undoing the other restores the previous habit progress
- **AND** redoing both restores two servings and one check-in
