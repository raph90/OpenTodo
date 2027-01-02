## D1: One tool, create or change

`link_activities` writes the effect with id `NameID("activity-activity", source:target)`, as `saveLink` does. An existing link keeps its `matches` and `separate`; `past` choices override per log. As in the app's `previewLink` and `saveLink`, the review has no cut-off and the write stamps a new `created_at`.

## D2: Review before write

Rows come from `habits.LinkReviewRows`, mirroring `reviewRows`: a source log with a same-day target log, or an earlier total, has no automatic choice. If any row lacks one after `past`, the call returns `needs_review` with, per row, the log id, date, count, the amount it would add and the candidate target logs (id, count), and nothing is written. Choices become `matches` (skip or a target log id) and `separate` (add despite candidates), serialised as the app does.
