## Context

The calendar waits up to 350 ms for a second tap. Habit instances also use this timer even though other projected items already open directly.

## Goals / Non-Goals

Open immediately on touch. Keep desktop selection and all drag and hold gestures.

## Decisions

WebKit can label a touch click as a mouse click. Use the preceding pointer down and the existing open callbacks. Remove tap history and let instances use the usual projection handler. No data model changes, dependencies, chrome, properties, destinations, scroll regions or shortcuts.

## Risks / Trade-offs

Touch loses selection alone. Verify that holding or dragging still suppresses the subsequent click.
