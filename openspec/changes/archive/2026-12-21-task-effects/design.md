## D1 One fact, one dialog

`useTaskEffects` words the effects and the Add offers once. The panel draws them as an Effects facet line; the task page and the phone page as an Effects fact (`useTaskFacts`). Every part, and Add → Activity or Stat, opens one Effects dialog: the activity picker while Habits is on, the stats editor while Goals is on. No popover editor joins the facet machinery: effects are rows of their own table, not task fields.

## D2 The source is the series

A repeating task's occurrence keeps its effects on its series (`series_id ?? id`), as completion (`linkedChanges`) and the stat level (`statLevel`) read them.

## D3 Add offers what is not set

Activity leaves Add once linked, and Stat once the task moves any stat. After that, the line's parts open them.
