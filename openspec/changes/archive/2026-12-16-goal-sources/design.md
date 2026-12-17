## Decisions

Use the existing goal number reference with a stat: prefix, analogous to habit numbers. This supports a single source, date range and target using the metric scorer. Compute the daily levels once in the Goals model from raw readings before deriving goal entries. Do not write derived readings to the op log. Exclude stat references from measure upgrades and input forms. Totals remain for additive quantities. A stat goal always uses daily values for its mean. A task uses the existing goal_link identity and weight with target_kind task.

## Risks

Guard against a deleted source falling back to old manual entries. Limit dates before scoring so a milestone cannot pick up a later reading. Preserve existing goal types and project semantics.
