import { createStore } from './store'
import type { Measure } from './types'

export interface ReadingRequest {
  submission: string
  seriesId: string
  date: string
  fields: { measure: Measure; preset: number | null }[]
  now: number
}

const pending = createStore<readonly ReadingRequest[]>('habit readings', [])

export const habitReadingRequest = {
  get: () => pending.get()[0] ?? null,
  use: () => pending.use()[0] ?? null,
  enqueue: (request: ReadingRequest) => pending.update((items) =>
    items.some((item) => item.submission === request.submission) ? items : [...items, request]),
  finish: (submission: string) => pending.update((items) =>
    items[0]?.submission === submission ? items.slice(1) : items),
}
