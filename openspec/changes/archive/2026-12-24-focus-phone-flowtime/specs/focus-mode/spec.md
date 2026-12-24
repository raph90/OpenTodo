## MODIFIED Requirements

### Requirement: Flowtime session across tasks
In Flowtime, while a work session runs or is paused, moving to another task (Next task, Change task, Start focus on another task, or completing the task with Enter while a next open task of today's focus follows it) SHALL move the session to that task instead of ending it: the count SHALL go on from the session's start, and the break ratio, the break reminder and the done state SHALL count the whole session's work. The time entry of the task left SHALL end at the switch and, while the clock runs, an entry on the new task SHALL start at the same moment; a paused session SHALL move paused and start its entry when resumed. The session record SHALL sync as any change of the session. Completing a task with no next task SHALL open the task picker with the session still counting: choosing a task SHALL move the session to it as Next task does and then complete the task, and closing the picker without a choice, or leaving the screen, SHALL end the session with the done state and complete the task; a session moved to another task meanwhile, on another device, SHALL be left as it is. Done, a break, a completion that arrives from another device, and Pomodoro and Countdown sessions SHALL behave as before. Undo of Start focus SHALL bring the session back to the task it left.

#### Scenario: Next task keeps the count
- **WHEN** a Flowtime session has run 20 minutes on "Write the report" and the user presses `n`, moving to "Email Anna"
- **THEN** the timer shows 20:00 and keeps counting on "Email Anna", "Write the report" has one 20-minute entry, and a running entry on "Email Anna" starts at the switch

#### Scenario: The break counts the whole session
- **WHEN** the Flowtime break is 1:5 and the user takes a break after 20 minutes on one task and 30 on the next in one session
- **THEN** the break runs 10 minutes

#### Scenario: Completing a task in Flowtime
- **WHEN** a Flowtime session runs on A, today's focus continues with B, and the user presses Enter
- **THEN** A is completed and the session goes on with B without a done state

#### Scenario: Pomodoro starts over
- **WHEN** a Pomodoro session runs and the user moves to the next task
- **THEN** the session ends as before and the next task waits for Start

#### Scenario: Completing the last task of today's focus
- **WHEN** a Flowtime session has run 40 minutes on the last task of today's focus and the user presses Enter
- **THEN** the timer keeps counting from 40:00 and the task picker opens; choosing "Email Anna" completes the task and goes on counting on "Email Anna", and closing the picker instead completes the task and shows the done state with the time worked
