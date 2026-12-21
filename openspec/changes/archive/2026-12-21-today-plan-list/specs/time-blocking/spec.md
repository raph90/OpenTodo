## ADDED Requirements

### Requirement: Planning list beside Today
Today's page menu SHALL offer **Plan from a list**, which SHALL open the calendar's planning list in the side panel with the same sources and remembered source, and close it when it is open. While it is open beside Today, dropping a task of the list on Today SHALL plan it for today; dropping it on a part of the day's heading SHALL plan it for today in that part; dropping it on a sidebar project, label or the Inbox SHALL act as a drop there. Focusing a task of the list and pressing s or Enter SHALL plan it for today. Each placement SHALL be one step with Undo. The list's hint SHALL name Today instead of a time.

#### Scenario: Plan from the Inbox onto Today
- **WHEN** the owner opens Plan from a list on Today, focuses "Renew passport" from the Inbox and presses s
- **THEN** Renew passport is planned for today, and Undo takes it back

#### Scenario: Drop on Evening
- **WHEN** the owner drags "Call Ana" from the list onto Today's Evening heading
- **THEN** Call Ana is planned for this evening
