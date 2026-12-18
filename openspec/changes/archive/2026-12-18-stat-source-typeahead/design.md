# Design

## Context

`StatEffectsEditor` builds six local source groups and keeps the selected `kind:id` separate from the rule fields. Holds omit measures. The native select also allows clearing a choice before submission.

## Goals / Non-Goals

Keep the selected value visible between searches. Do not change the page layout, rule validation, actions, or data model.

## Decisions

Follow `ProjectPickerField`: keep the current choice on a button and open a `ComboboxPanel` inside `Popover`. This separates the search text from the chosen ID and reuses keyboard navigation, focus handling and list windowing. Keep the existing empty choice. Do not use a free-text input or add a new picker dependency.

Build options from the current groups. Keep each kind and ID together rather than looking up an ID by title. Picking resets the trigger as before. No picker interaction submits the enclosing form.

The control replaces one control in the same row. Its results scroll only inside the open picker. There is no new permanent chrome, sidebar destination, task property, or global shortcut.

## Risks / Trade-offs

- Long lists omit group headings when windowed. Keep source kinds identifiable even when two rows have the same title.
- The picker lives inside a form. Test Enter with otherwise valid fields to catch an accidental submit.
