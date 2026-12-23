## Why

The owner found the project note jumpy to edit: it opened in a bordered box, with tools above the text and a Done button. They asked to edit it where it is read.

## What Changes

- A project's or goal's note is edited in place: no frame or extra padding, the text does not move, headings keep their sizes.
- The formatting row and the note's corner buttons sit on one row under the text, at its end, never sticky. Task notes are unchanged.
- Clicking or moving focus outside the note ends editing with the note saved; presses inside the note or in the editor's own overlays do not, nor do right-clicks or presses released without a click. Done is gone; Esc still leaves.

## Capabilities

### Modified Capabilities

- `project-notes`: Editing the note in place.
- `rich-text-editing`: the formatting row's placement gains the project and goal note exception.

## Impact

`web/src/app/EntityNote.tsx`, `web/src/index.css`, `projectNote.test.tsx`. No data change.
