import { expect, it } from 'vitest'
import { activityMaps } from './activityMaps'

it('aligns leap February to Sunday and shades fractional totals consistently in both maps', () => {
  const { month, year } = activityMaps('2024-02-29', 0, new Map([
    ['2024-01-31', 0.5], ['2024-02-28', 0.25], ['2024-02-29', 0.75], ['2024-03-01', 100],
  ]))
  expect(month[0].slice(0, 4)).toEqual([null, null, null, null])
  expect(month[0][4]).toMatchObject({ date: '2024-02-01', level: 0 })
  expect(month.at(-1)).toEqual(year.at(-1))
  const last = year.at(-1)!
  expect(last[3]!.level).toBeGreaterThan(0)
  expect(last[4]!.level).toBeGreaterThan(last[3]!.level)
  expect(last[5]).toBeNull()
})

it('leaves an empty activity neutral on the first day of a new week and year', () => {
  const { month, year } = activityMaps('2024-01-01', 1, new Map())
  expect(month.flat().filter(Boolean)).toEqual([{ date: '2024-01-01', count: 0, level: 0 }])
  expect(year[0][0]?.date).toBe('2023-01-02')
})
