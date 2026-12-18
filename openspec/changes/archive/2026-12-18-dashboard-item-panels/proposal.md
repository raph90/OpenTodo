# Proposal

## Why

A saved dashboard can show tasks, but it cannot show a personal score, a measurement or progress toward a goal beside those tasks. Reviewing them together means switching pages.

## What Changes

- Add cards for personal stats, goals, measures, projects and activities to the existing dashboard editor.
- Use the existing six panel slots. Each card shows the item's current value or progress when available and opens its page.
- Keep each selection on that dashboard. No global pin, sidebar favourite, Today tracker, item-menu action or new destination.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `custom-views`: allow one dashboard to contain both saved task views and item cards.

## Impact

Extends the web dashboard, local panel references and their validation. Existing list panels and templates keep working. No new dependency or service. This addresses OpenTodo Improvements task `b53219c3-96d5-4ce0-ae7a-9503bf18d22a`; it does not advance a separate roadmap item.
