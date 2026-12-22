# Spec Delta

## MODIFIED Requirements

### Requirement: Placing a habit from its card
An editor SHALL be able to lift a habit's card on Today, the deck's top card on a phone or a card of the row on a wide list, with a touch long press or a mouse or pen drag, and drop it into today to place today's next unplaced occurrence of the habit, offline too, with one Undo. A placement SHALL be for today only.

- In the Day or Week calendar, a habit with no time SHALL sit in today's top row, with the day's untimed tasks; dragged onto a time of today, it SHALL be placed there, and its placed block SHALL move again the same way, today only. A habit with a time already has its block, which moves as "Drag a timed habit in the calendar" says.
- Dropped on a part of the day's heading in Today, or anywhere in Today's list while parts of the day are off, a "When?" time picker SHALL open on the first hour of that part (Morning 09:00, Afternoon 13:00, This Evening 18:00, the day 09:00); choosing a time SHALL place it, and dismissing the picker SHALL place nothing.
- Dropped anywhere else, it SHALL settle back and write nothing.
- Without a drag, a right-click on the card, or a touch hold let go without moving, SHALL open the same "When?" picker on 09:00.

What a placement moves:
- A habit with instances SHALL place its next pending instance, in time order, that has not been moved today, at the time: the instance's move of "Moving and slotting an instance", its reminder following it.
- A habit with one time SHALL move today's time, as "Drag a timed habit in the calendar" does.
- A habit with no time SHALL be given that time for today only, written as today's instance record of the habit with no set time; its row and block SHALL show at that time today, it SHALL get no reminder, and tomorrow it SHALL have no time again. A client that does not know this record SHALL show the habit untimed.

The card SHALL show no separate placement count: its own measure (such as "0/3") and today's rows already say what is left. A card SHALL lift while it has a time left to place. With none left, or once the habit is kept or skipped today, the card SHALL not lift. Undo SHALL restore the time.

The placement's confirmation SHALL offer **Every day at 16:30** (the placed time). Choosing it SHALL make that time the habit's own: it SHALL replace the placed instance's set time in the habit's times, or set the habit's time when it had one time or none, for every later day, through the habit's times as the habit form writes them, with its own Undo.

A habit placed or moved today, even to the time it already had, SHALL be listed on Today by its placed time: in the part of the day of that time while parts are on, and in the day's group while they are off, whatever part it has of its own, which stays for other days.

Viewers SHALL get no lift. Two devices placing the same instance offline SHALL converge on the move written last, as instance moves do.

#### Scenario: Three times a day
- **WHEN** Vitamins has times 08:00, 13:00 and 20:00, none done, and the person drags its card onto 09:30 on today's timeline
- **THEN** the 08:00 instance is at 09:30 today, its reminder follows, and the card still lifts for its 13:00 and 20:00

#### Scenario: Placing each one
- **WHEN** the person then drags Vitamins' card onto 14:00 and then onto 21:00
- **THEN** the 13:00 instance is at 14:00 and the 20:00 instance at 21:00, the card shows no count and no longer lifts, and tomorrow's instances are at 08:00, 13:00 and 20:00

#### Scenario: Say when
- **WHEN** parts of the day are on and the person drops Read's card on the Afternoon heading
- **THEN** a "When?" picker opens on 13:00, and choosing 16:30 lists Read under Afternoon at 16:30 today, with one Undo

#### Scenario: An untimed habit
- **WHEN** Journal has no time and the person drags it from the Day calendar's top row onto 21:00
- **THEN** Journal's block is at 21:00 today, no reminder is added, Journal itself keeps no time, and tomorrow it is in the top row again

#### Scenario: Make it permanent
- **WHEN** the person places Read at 16:30 and chooses Every day at 16:30
- **THEN** Read's time is 16:30 from today on, and Undo restores its former time

#### Scenario: Nothing left to place
- **WHEN** Read is already placed today
- **THEN** a long press on Read's card does not lift it, and a tap on its ring still checks it in

#### Scenario: A drop outside the day
- **WHEN** the person drops a card on the sidebar
- **THEN** the card settles back and nothing is written

#### Scenario: Offline
- **WHEN** the device is offline and the person places Read at 16:30
- **THEN** Read shows at 16:30 at once and the move syncs when the device is back online

#### Scenario: Viewer
- **WHEN** Read belongs to a project the person only views
- **THEN** Read's card does not lift

#### Scenario: An evening habit placed in the morning
- **WHEN** Check your finances (This Evening, at 19:00, 3 times a week) is dropped on Today and placed at 09:00
- **THEN** it is listed at 09:00 under Morning while parts of the day are on, and in the day's group while they are off, not under This Evening; tomorrow it is at 19:00 under This Evening

