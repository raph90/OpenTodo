import { createStore } from './store'
import type { Measure } from './types'

export interface ReadingRequest {
  submission: string
  seriesId: string
  date: string
  fields: { measure: Measure; preset: number | null }[]
  now: number
}

export const habitReadingRequest = createStore<ReadingRequest | null>('habit readings', null)
