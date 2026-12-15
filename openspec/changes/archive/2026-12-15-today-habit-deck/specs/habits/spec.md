## MODIFIED Requirements

### Requirement: Habits strip in Today
While Habits is on, Today SHALL show its habits as one row of cards above its first task group, under a quiet "Habits" link that opens the Habits screen, without a group heading, count or fold. A card SHALL stand for each habit whose current occurrence is due on the logical today or earlier and is not done, in part-of-the-day order. A habit done today SHALL stay until the day ends, its card tinted with its hue. A card SHALL show the habit's day mark in its hue, as on the Habits screen: an empty ring while due, filled with a check when kept, half filled for the tiny version, and filled by its share of the day's amount for an amount habit. It SHALL also show the title and, on a wide list, the measure with its span ("5 of last 7", "Back on track", "2 of 3 this week", "3 of 8 glasses"); the titles of a row SHALL line up whether or not a card has a measure. On a narrow list (a phone), the cards SHALL be the habit deck instead of a row (see "The habit deck on a phone"). The mark SHALL check in the habit with one Undo. On a kept habit it SHALL be a pressed toggle that takes the check-in back. On an amount habit it SHALL add a step and be named for it, the unit named only for a step of more than one ("Add one to Water", "Add 2 glasses to Water"). The rest of the card SHALL open the habit page, and both SHALL be reachable with the keyboard. On a wide list, the cards SHALL share one row, each the width of one column of an even grid that larger text makes wider. The habits that do not fit SHALL fold into a narrow "+N" link at the end of the row that opens the Habits screen; at least one habit SHALL show beside it. Those habits SHALL then not be listed among Today's task rows, and SHALL not count toward the Today limit, as before. When no habit is due or done today, the row SHALL not be shown. While Habits is not decided or off, habits SHALL be ordinary Today rows, as before. The cards SHALL render from the device's rows and tallies only, offline too.

#### Scenario: No habit shown twice
- **WHEN** Habits is on and Read is due today
- **THEN** Read is a card in Today's habits and not a row among Today's tasks

#### Scenario: A weekly habit on another day
- **WHEN** Run repeats `every mon, wed, fri` and today is Tuesday
- **THEN** Run has no card

#### Scenario: Through to Habits
- **WHEN** the user presses "Habits" above the cards
- **THEN** the Habits screen opens

#### Scenario: Kept today
- **WHEN** the user presses the ring on Read's card
- **THEN** Read is checked in with one Undo, its ring fills with a check, its card takes Read's tint and stays there until the day ends, and pressing the ring again takes the check-in back

#### Scenario: An amount on its way
- **WHEN** Water's goal is 8 glasses and 3 are logged today
- **THEN** Water's ring is filled by three eighths, its card reads "3 of 8 glasses", and its ring is named "Add one to Water"

#### Scenario: A laptop
- **WHEN** seven habits are due today and the list is 950 px wide
- **THEN** six habits show as cards, followed by a "+1" link

#### Scenario: Narrow screen
- **WHEN** nine habits are due today on a 360 px screen
- **THEN** the habits are one deck reading "9 left", with no row of cards and no "+N" link

## ADDED Requirements

### Requirement: The habit deck on a phone
On a narrow Today list, the habits of "Habits strip in Today" SHALL be one stacked deck under the "Habits" link. The deck SHALL show the top card at the list's width, with at most two cards peeking behind it, and a count of the habits not yet done today ("4 left"; "All done" when none is left). The top card SHALL show the habit's tile, title, measure with its span and day mark as its largest control.

- Swiping the top card left or right past a threshold SHALL send it to the back of the pile and bring up the next card; a shorter swipe SHALL settle it back. Swiping SHALL write nothing.
- The ring SHALL check in the habit, or its next pending instance, with one Undo, exactly as a card's ring does, and an amount habit's ring SHALL add a step. Once kept, the card SHALL take the habit's tint and go behind the habits still due; a kept habit SHALL stay in the deck until the day ends.
- The rest of the card SHALL open the habit page.
- The order SHALL be part-of-the-day order with the habits still due first. The order the person swiped into SHALL last until the app reloads or the day changes, and SHALL never be written.
- Without swiping, the deck SHALL be usable: the top card SHALL have Previous and Next actions for assistive technology and the keyboard (Left and Right arrows on the focused deck), and the count SHALL be read with the top card's name.
- With reduced motion, a swipe or a Next SHALL change cards without the fly-away animation.
- The deck SHALL render from the device's rows, offline too, and SHALL follow synced check-ins live: a habit kept on another device SHALL move behind the due ones.

#### Scenario: Swipe to the next habit
- **WHEN** Stretch, Read and Water are due and the person swipes Stretch's card left
- **THEN** Read is the top card, Stretch is at the back of the pile, the deck still reads "3 left", and nothing is written

#### Scenario: Check in from the top card
- **WHEN** the person presses the ring on Read's top card
- **THEN** Read is checked in with one Undo, its card takes Read's tint and goes behind Water and Stretch, and the deck reads "2 left"

#### Scenario: All done
- **WHEN** every habit due today is kept
- **THEN** the deck reads "All done" and its cards are tinted

#### Scenario: Open the habit
- **WHEN** the person taps Read's title on the top card
- **THEN** Read's page opens

#### Scenario: Without a swipe
- **WHEN** a screen reader user focuses the deck and chooses Next
- **THEN** the next card comes to the top and its name and the count are read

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

### Requirement: Skipped or failed today
The Habits screen, on a desktop and on a phone, SHALL list a habit whose day was skipped or failed today in its own folded **Skipped / Failed** group, after **Done today**, and not under its part of the day or under Done today. The group SHALL have Done today's header, with its count and fold, and its fold SHALL be kept for the session apart from Done today's. Each habit SHALL keep its row or card, with today's mark showing the skip's dash or the failure's cross, and its day menu SHALL take the mark back or change it. A habit skipped or failed while the screen is open SHALL stay where it is until the screen opens again, as a kept habit does. Taking the mark back SHALL return the habit to its part of the day when the screen opens again. The group SHALL be computed on the device from the habit's rows, offline too, and SHALL follow a skip or a failure synced from another device. When no habit was skipped or failed today, the group SHALL not be shown.

#### Scenario: Skipped before opening
- **WHEN** Run was skipped this morning and the Habits screen opens
- **THEN** Run is under the folded Skipped / Failed group, with a count of 1, and not under Done today or its part of the day

#### Scenario: Failed and kept
- **WHEN** Journal was failed today and Read was kept
- **THEN** Read is under Done today and Journal under Skipped / Failed, its mark a cross

#### Scenario: Skipped while looking
- **WHEN** the person skips Stretch from its row
- **THEN** Stretch stays in place until the screen opens again, when it is under Skipped / Failed

#### Scenario: Nothing skipped
- **WHEN** no habit was skipped or failed today
- **THEN** the screen shows no Skipped / Failed group

