## Why

Activities and Measures group "by category", but a category is a label: the owner asked for the option to say what it is.

## What Changes

- **More actions** on Activities and on Measures offers **Group by label** in place of **Group by category**.
- Items without a live label sit under **No label** in place of **Uncategorised**.
- Grouping itself is unchanged: one row per live label, alphabetical, empty groups left out, the device's stored choice kept.

## Capabilities

### Modified Capabilities

- `activities`: Organising activities names the grouping by label.
- `measures`: Organising measures names the grouping by label.

## Impact

`web/src/app/CategoryMenu.tsx`, `ActivitiesTab.tsx`, `MeasuresTab.tsx`, their tests, the Activities and Measures guides. No data or sync change; the stored preference keeps its value.
