## ADDED Requirements

### Requirement: Subtasks drag from the task panel onto the calendar
While a Day, Week, Month or Plan calendar is on screen and a task is open in the side panel beside it, each open subtask in the panel's Subtasks list SHALL drag onto a time or a day of the calendar as a task of the planning list does, and the drop SHALL schedule that subtask the same way. A click on the subtask SHALL still open it, and its reorder handle SHALL still reorder. A completed subtask, and every subtask when the person cannot edit the task, SHALL not drag. Without a calendar on screen, subtasks SHALL not drag out of the panel.

#### Scenario: Book the van at two
- **WHEN** "Move flat" is open beside the Day calendar and the owner drags its subtask "Book the van" onto 14:00
- **THEN** "Book the van" is due that day at 14:00 and its block shows there

#### Scenario: No calendar
- **WHEN** "Move flat" is open from Today
- **THEN** its subtasks do not drag out of the panel
