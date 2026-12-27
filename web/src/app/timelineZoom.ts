// The timeline's scale, Days, Weeks, Months, Quarters or Year (month-and-timeline-views; timeline-scales):
// a choice of this device, read by the timeline and set from the scale control above it.
import { useSyncExternalStore } from 'react'
import { readString, writeString } from '../lib/deviceStorage'
import { ZOOMS, type Zoom } from '../lib/timeline'

const ZOOM_KEY = 'ot.timeline.zoom'
const listeners = new Set<() => void>()

function read(): Zoom {
  const v = readString(ZOOM_KEY)
  return (ZOOMS as readonly string[]).includes(v ?? '') ? (v as Zoom) : 'day'
}

export function setTimelineZoom(z: Zoom): void {
  writeString(ZOOM_KEY, z) // per-device convenience
  listeners.forEach((fn) => fn())
}

export function useTimelineZoom(): Zoom {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, read, read)
}
