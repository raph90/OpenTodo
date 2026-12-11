// The live hour height of the Day and Week grids (fork: calendar-zoom): CalendarView provides it,
// anything outside the provider draws at upstream's PX_PER_MIN.
import { createContext, useContext } from 'react'
import { DAY_MINUTES } from '../../lib/calendar'
import { DEFAULT_SCALE } from '../../lib/gridScale'

export const GridScaleContext = createContext(DEFAULT_SCALE)

/** Px per minute of the grid being drawn. */
export function useGridScale(): number {
  return useContext(GridScaleContext)
}

export function gridHeight(scale: number): number {
  return DAY_MINUTES * scale
}
