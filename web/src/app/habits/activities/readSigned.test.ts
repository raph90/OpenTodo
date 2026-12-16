import { describe, expect, it } from 'vitest'
import { readSigned } from './readSigned'

describe('readSigned', () => {
  it('reads signs, decimals and every thousands group (PR #78 review)', () => {
    expect(readSigned('+14')).toBe(14)
    expect(readSigned('−2.5')).toBe(-2.5)
    expect(readSigned('1,200')).toBe(1200)
    expect(readSigned('1,234,567')).toBe(1234567)
    expect(readSigned('-1,234,567.5')).toBe(-1234567.5)
    expect(readSigned('2,5')).toBe(2.5)
    expect(readSigned('ten')).toBeNull()
  })
})
