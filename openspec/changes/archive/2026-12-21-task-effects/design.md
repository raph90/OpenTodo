## D1 One line, existing dialogs

The Effects line is a facet line, after Labels and Who and before Takes turns. Its parts open the task's dialogs: the activity picker that already exists ('activity'), and a new 'stats' dialog. No popover editor is added to the facet machinery: effects are rows of their own table, not task fields.

## D2 The source is the series

A repeating task's occurrence keeps its effects on its series (`series_id ?? id`), as completion (`linkedChanges`) and the stat level (`statLevel`) read them.

## D3 Add offers what is not set

Activity leaves Add once linked, and Stat once the task moves any stat. After that, the line's parts open them.
