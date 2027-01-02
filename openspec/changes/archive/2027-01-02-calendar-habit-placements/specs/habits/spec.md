## ADDED Requirements

### Requirement: Placing an amount habit several times a day
An amount habit with no set times SHALL have as many placements a day as its daily goal takes steps, rounded up, at most 12 (a goal of 3 in steps of 1: three). While it has a placement left today and is not kept, its one row SHALL stay in today's top row in the Day and Week calendar; each drag of the row onto a time of today SHALL add a block at that time, one undoable change, offline too, and the row SHALL leave once every placement is made. Each block SHALL move again on its own, today only, and Undo SHALL take back that one placement. The habit's card on Today SHALL lift while a placement is left, and its drop SHALL make the next one. A habit with one placement a day SHALL behave as "Placing a habit from its card" says.

#### Scenario: Three glasses of water
- **WHEN** Drink water has a goal of 3 glasses in steps of 1 and no set times, and the person drags its row in today's top row onto 09:00, then onto 13:00
- **THEN** today shows Drink water blocks at 09:00 and 13:00, and its row is still in the top row

#### Scenario: The last placement
- **WHEN** the person drags the row a third time, onto 17:00
- **THEN** a third block shows at 17:00 and the row leaves the top row

#### Scenario: Moving one block
- **WHEN** the person drags the 13:00 block to 14:00
- **THEN** that block moves to 14:00 and the 09:00 block stays

#### Scenario: Once a day
- **WHEN** Read has no goal and no time and the person drags its row onto 20:00
- **THEN** the row becomes a block at 20:00, as before
