# Tasks

## 1. Choose the layout

- [ ] 1.1 Capture the current list, editor and maps with `make preview` and `make shots` at 390 and 1280 px in both themes. Include long names, multiple stats and a running timer.
- [ ] 1.2 Build the two `Proposals/activity-appearance` stories from D2. Compare the same data at both widths and record the maintainer's choice in `design.md` before changing the layout.

## 2. Edit appearance

- [x] 2.1 In `activities.test.tsx`, first demonstrate failing cases for creating offline, reopening, cancelling and resetting one choice. Cover a change on another device to the untouched field while the editor is open.
- [x] 2.2 Share the Habits controls with `ActivityForm` and submit only changed appearance fields on edit. Run the activity and habit form tests. Check that independent offline edits to icon and colour both survive sync.
- [x] 2.3 Describe the choices in `docs/activities.md`. Route any new strings through `t()`, run `node scripts/i18n/extract.mjs --write` and `make i18n-check`, and confirm no other locale catalogues changed.

## 3. Present activities and daily totals

- [x] 3.1 Extend `activities.test.tsx` to fail on mismatched tiles in repeated stat rows and daily summaries. Include a catalogue icon outside the built-in set and an automatic emoji.
- [x] 3.2 Apply the selected layout in `ActivitiesTab` and update `activities.stories.tsx`. Run the grouped list, opening, logging and tracking tests. Verify keyboard and touch access to each action, including the amount dialog, with tracking enabled and disabled.
- [x] 3.3 Refresh the list example in the Activities guide. Check that the example distinguishes the usual serving from today's total and that each activity appears once per daily summary.

## 4. Colour both maps

- [x] 4.1 Add a failing `activities.test.tsx` case for changing only the hue with existing logs. Check both maps retain neutral zero days and expose matching dates and amounts after a correction.
- [x] 4.2 Apply D3 in `ActivityPage` and `ActivityMaps`. Run `npx vitest run activities.test.tsx activityMaps.test.ts` in `web/`. Compare all four positive shades against empty days in both themes and read the amounts by keyboard.
- [x] 4.3 Explain the colour scale in `docs/activities.md`, keeping the guide under 600 words. Add a middle row to `fork/CHANGES.md` and `changelog.d/Changed/activity-appearance.md`. Run `make docs` and `make docs-check`.

## 5. Integration

- [ ] 5.1 With `TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8`, run `npm test`, `npm run build` and ESLint on changed files in `web/`. Run `make ui-lint` and `make bundle-budget` at the root.
- [ ] 5.2 Repeat the captures from 1.1. Compare focus, legibility, group boundaries and control spacing against the chosen story. Attach both sets of images to the pull request.
- [ ] 5.3 Run `openspec validate activity-appearance --strict` and `make check` before marking the final task complete. Regenerate docs with `make docs` after ticking tasks.
