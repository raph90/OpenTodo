## Why

On a phone, Search sits behind a button in the top bar, and pulling a page down starts a sync, which the app already does by itself. Pulling down to search, as in Things and Apple Mail, reaches Search with the thumb already on the page, and a project is what people look for most when they jump.

## What Changes

- On a touch device, a pull released past the pull distance opens Search instead of the sync mark's spinner. The input sits at the top of the screen with the keyboard up and the results below it, and Cancel closes it.
- The pull still asks for a sync, quietly: no mark while it runs, and the same toasts when it cannot sync.
- In this pulled Search, matching projects come first, then the other matches (tasks, labels, views, notes), then commands.
- The mark still follows the finger, so the pull's distance stays visible; with reduced motion it appears in place, as before.

## Capabilities

### New Capabilities

### Modified Capabilities

- `app-shell`: "Pull down to sync on a touch device" becomes a pull that opens Search and syncs quietly.

## Impact

- `web/src/app/PullToSync.tsx` (the release opens Search and focuses a stand-in field inside the gesture, so iOS raises the keyboard), `web/src/app/palette/useCommandBar.ts` and `CommandPalette.tsx` (the pulled variant: no title row or mode tabs, projects first), `web/src/ui/overlay/Dialog.tsx` (a `search` placement: the palette's card with its close button in the first row at every width), `web/src/ui/Combobox/useCombobox.ts` (an optional rank by kind within a match tier).
- No data, op or server change. No dependency.
