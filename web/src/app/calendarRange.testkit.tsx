// Test helpers for the Calendar's range menu (fork: calendar-range-menu): read the chosen view
// and pick another one through the menu, as a person does.
import { click, waitFor } from '../ui/test-utils'

/** The range menu's trigger under `root`. */
export const rangeTrigger = (root: ParentNode = document): HTMLElement => root.querySelector<HTMLElement>('[data-calendar-range]')!

/** The view the range menu names ('week', 'days'…). */
export const rangeMode = (root: ParentNode = document): string | null => rangeTrigger(root)?.getAttribute('data-calendar-range') ?? null

/** Opens the range menu and returns its items' labels, in order. */
export async function rangeLabels(root: ParentNode = document): Promise<string[]> {
  await click(rangeTrigger(root))
  await waitFor(() => !!document.querySelector('[data-calendar-range-item]'), 'the range menu')
  const labels = [...document.querySelectorAll('[data-calendar-range-item]')].map((b) => b.getAttribute('data-menu-label') ?? '')
  await click(rangeTrigger(root))
  return labels
}

/** Picks `label` ('Day', 'Month'…) from the range menu. */
export async function pickRange(label: string, root: ParentNode = document): Promise<void> {
  await click(rangeTrigger(root))
  await waitFor(() => !!document.querySelector(`[data-calendar-range-item][data-menu-label="${label}"]`), `${label} in the range menu`)
  await click(document.querySelector(`[data-calendar-range-item][data-menu-label="${label}"]`)!)
}
