# Proposal

## Why

On 2026-12-15 the owner asked that a long press on a task on a phone start multi-select. Today the press opens the row's actions menu, and selection starts only from the small grip at the row's end. That is hard to find and slower than what phone users expect from other apps.

## What Changes

- Where a coarse pointer is the primary one, a still hold on a task row's body behaves like a hold on its grip. It ticks the row, shows every checkbox and the selection bar, and gives one haptic tick. It opens no menu.
- The selection bar already offers the row menu's actions for one ticked task: Edit, Add subtask, Add task below, Duplicate, Date, Move, Labels and the rest. Nothing is lost.
- With a mouse or trackpad as the primary pointer, a touch hold still opens the menu. Right-click is unchanged.
- This applies on every task list, including Filter results and saved views. Rows that cannot be ticked (contextual or read-only rows) keep the menu on a hold. Rows that draw their own menu (a project's habit row) keep it too.
- After the hold, moving drags the selection, the held row included, on lists that drag ticked rows together. A saved view's own order still moves one row, as it does with a pointer.

ROADMAP: no row. No op, no new environment variable.
