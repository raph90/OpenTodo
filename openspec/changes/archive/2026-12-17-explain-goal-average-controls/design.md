## Context

`averageOf` groups source values first and then averages the resulting period values. An activity may supply a daily value rather than one value per log. For a stat the form does not offer either setting.

## Goals / Non-Goals

Explain both stages without changing which periods count or how a missing value gets filled.

## Decisions

- Use the `hint` prop on the two existing `Field` elements, as the habit form does. `FieldHint` offers a tooltip on hover or focus and an inline explanation on tap. A native `title` would not serve touch or keyboard users reliably.
- Use “values”, not “log entries”. For example, “Group values by day or week, then average the results” and “Total adds the values in each day or week. Average takes their mean instead.”
- Keep the controls in place: no extra chrome, task properties, sidebar items, scroll regions or shortcuts. No data model or dependency changes.

## Risks / Trade-offs

Help could imply that empty periods always count. Leave that rule to the existing “If nothing is logged” field rather than restating it.
