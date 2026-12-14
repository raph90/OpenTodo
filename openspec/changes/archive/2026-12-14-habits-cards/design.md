# Design

## D1. One tile, three places

`HabitTile` draws the picked catalogue icon, else the title's leading emoji, else the first letter, on `bg-hue-soft` in `text-hue-solid`, so it follows the habit's colour in light and dark. `tileTitle` drops the emoji the tile already shows.

## D2. The card keeps the board's controls

The board keeps its grid, its controls and their names. Every day's mark keeps its behaviour, and today's mark is the same control drawn at `xl`. The streak moves from its own column into the line under the title (`data-board-streak` kept). The headings are plain text, because a band would compete with the cards.

## D3. The phone card

On a phone the card has the tile at the start, then the title and a line of streak, measure and change, then today's ring at the end as the 64 px check-in target. The week is the day strip's job at the top. Holding a card still opens its menu.

## D4. The icon field

`habit_icon` is a string, not content, and additive, like a project's icon. An empty string means Automatic. The form writes it with the habit's other fields in one batch.
