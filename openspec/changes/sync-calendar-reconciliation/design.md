# Design

## Context

`eventVisibility` filters the account's cached events before views read them. Upstream's `hiddenEvents` stores occurrence and series choices in device metadata. Neither store edits the provider's event.

## Goals / Non-Goals

Keep these stores independent. Do not copy device choices into the account or migrate existing account choices. No schema or dependency changes.

## Decisions

- Filter Today's shared input before splitting events between the agenda and task rows. Other views use only the account filter.
- Offer scope-specific actions in the existing event popover. In Today's menu, restore device hides together or open the account dialog to restore individual entries. Undo changes only the store the user chose.
- Keep one grid scale and the finer wheel response (about 10% per notch). Keep reset and protect drag coordinates from zoom. Use the same scale on the phone's optional Week grid. Put the drop time before the title so truncation does not hide it.
- Keep time cells only on rows that display a value. Respect project day-part rules and whether the deadline is hidden or shown as a date.
- Use existing menus, rows and dialogs. No extra chrome rows, visible task properties, sidebar destinations, scroll regions or shortcuts.

## Risks / Trade-offs

- Similar labels can hide the wrong scope. Name the scope on both hide and restore actions, including the series variants.
- Restoring one scope may leave the event hidden. Exercise both restoration orders, including an offline device.
