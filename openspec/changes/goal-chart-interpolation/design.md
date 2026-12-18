# Design

## Context

`GoalChart` draws `actual` as an SVG polyline and closes a separate polygon for the wash. Its existing date and value scales also place the point controls. The model may contain distinct values for one date. An Average goal already omits uncounted buckets before drawing; this change does not reinterpret intervals between dates.

## Goals / Non-Goals

Separate presentation geometry from the chart model. Keep the data model, op log and hit testing unchanged. The interface budget does not change: no new chrome, properties, destinations, scrolling or shortcuts.

## Decisions

- Feed the existing projected coordinates, in order, to a pure path helper. Use a shape-preserving monotone cubic on runs of strictly increasing dates rather than an unrestricted spline, which can invent extrema. Keep two-point runs straight.
- Keep equal-x segments vertical and restart the tangent calculation on each side. Do not shift dates or discard a repeated observation. Do not extrapolate or resample.
- Reuse the stroke path as the upper edge of the wash. Leave reference lines, markers, tooltips and roving focus attached to their current data. No dependency or migration is needed.

## Risks / Trade-offs

- Irregular spacing can amplify slopes. Test each segment against its endpoints, including plateaus and reversals.
- Rounding can move a curve away from a marker. Calculate using the existing scales at full precision, and do not round before computing slopes.
