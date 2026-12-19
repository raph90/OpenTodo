# Spec Delta

## MODIFIED Requirements

### Requirement: Push payload privacy
A reminder push SHALL carry only the reminder id, task id, firing time and urgency flag unless the device opted in to task content. It SHALL never include the description. The device SHALL prefer local task text, then opted-in content, then generic text, using its stored interface language or English. Urgency edited offline SHALL converge by the existing reminder sync rules. A push SHALL NOT change stored urgency.

#### Scenario: Default payload
- **WHEN** a device subscribed without opting in and a push for "Call the dentist" is delivered
- **THEN** the payload carries no task title, and the notification shows the title read from the device's local store

#### Scenario: Opt-in payload
- **WHEN** a device subscribed with "include task titles" enabled
- **THEN** the payload carries the task title so the notification is complete even before the device has synced that task

#### Scenario: Notification in the user's language
- **WHEN** the language stored on the device is German, the date format is `day-month` and a push arrives for a task due 2026-11-03 at 15:00
- **THEN** the notification body reads `Fällig 3. Nov., 15:00` and its actions read `10 Min. später` and `Verwerfen`

#### Scenario: No language stored
- **WHEN** the device's local store has no preferences row, as on a database written by an older release
- **THEN** the notification texts are English

#### Scenario: Urgent before browser sync
- **WHEN** “Reminder sound” is off and the closed browser receives an urgent push from a reminder created elsewhere, with no local reminder and no content opt-in
- **THEN** the browser allows sound without waiting for sync and receives neither task title nor task due date

#### Scenario: Ordinary reminder before sync
- **WHEN** the same browser receives an ordinary push for a missing reminder
- **THEN** the notification is silent

#### Scenario: Older server
- **WHEN** “Reminder sound” is off and an older push lacks urgency
- **THEN** a local urgent reminder still allows sound and an unknown reminder stays silent
