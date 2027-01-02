# Tooltip Escape in a dialog

**What differs:** An open tooltip claims Escape through the overlay stack (`web/src/ui/overlay/stack.ts` `claimEscape`), so the first Escape closes the tip and the dialog stays open

**Why:** Escape on a stat form hint closed the form and lost its edits (PR 214 review)

**Upstream:** Not yet
