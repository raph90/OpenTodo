---
title: Sublabels
summary: Put labels under other labels, see a label's sublabels as sections or as a board on its page, and filter by a label with all its sublabels.
audience: user
section: Guides
specs: [labels, filter-queries]
order: 42
---
# Sublabels

<picture><source srcset="images/sublabels-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/sublabels-light.webp" alt="The Work label page: its own tasks, then a Meetings section with a nested 1:1s section, then a Reviews section."></picture>

A label can sit under another: `Meetings` under `Work`, `1:1s` under `Meetings`, as deep as you like. In the sidebar or on the labels page, drag a label onto another to put it under it, or between rows or to the top to take it out. **Move to** in a label's menu does the same from the keyboard. A label with sublabels has an arrow to fold them away; <kbd>←</kbd> and <kbd>→</kbd> fold and unfold the selected one.

A label's page lists its own tasks first, then a section for each sublabel, nested the same way. A task shows once, in the section of its deepest label, so a task labelled `Work` and `Meetings` shows under the Meetings section of `Work`, not among Work's own tasks. Select the arrow on a section's heading to open that sublabel.

## The board

A label with sublabels can show as a board: choose **Board** under **Layout** in its display options. The choice stays on this device. The first column, **No sublabel**, holds tasks with the label itself and none of its sublabels. Then comes a column for each sublabel directly under it, in sidebar order. A deeper sublabel counts in its parent's column, so a `1:1s` task sits under Meetings. A task with two sibling sublabels shows in the first.

Drag a card to another column to swap that sublabel for the column's one. The task keeps its other labels. Drop it on **No sublabel** to take the sublabel off; the task keeps the label itself, so it stays on the page. <kbd>Shift</kbd>+<kbd>←</kbd> and <kbd>→</kbd> move the selected card a column. Drag within a column to change the order. Undo takes back any move.

## Tasks and names

Adding a sublabel to a task doesn't add its parent. Names stay unique, so you type `@Meetings`, not a path. Deleting a label moves its sublabels up one level.

## Filter with sublabels

`@Work` matches tasks carrying Work itself. `@@Work` matches tasks carrying Work or any label under it, at any depth, so `@@Work & !@Meetings` is all your work except meetings. In the [filter builder](filters.md#build-a-filter-without-typing), **Include sublabels** on a label condition does the same. See [Filter queries](filters.md) for the rest of the language.
