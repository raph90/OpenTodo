// A hue's heatmap ramp (fork change hue-heat-ramp, PR #123 review): index.css mixes four
// steps of each palette hue's text colour into the surface. For every hue in light and
// dark: lightness runs one way, neighbouring steps are told apart, and the least step
// clears 2:1 against the surface and against an empty day (sunken), as the chart ramp does.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { block, parseThemes } from '../ui/tokens/css'
import { lightness, ratioOf, resolveToken } from '../ui/tokens/resolve'
import { HUES } from '../ui/tokens/palette'

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')
const heat = Object.fromEntries([...block(css, '[data-hue] {').body.matchAll(/--(hue-heat-\d):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
const themes = parseThemes(css)

describe('hue heat ramp', () => {
  it('reads four steps', () => {
    expect(Object.keys(heat).filter((k) => k.includes('heat'))).toHaveLength(4)
  })
  for (const { name: hue } of HUES) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${hue} in ${mode}`, () => {
        const own = Object.fromEntries(Object.entries(heat).map(([k, v]) => [k, v.replaceAll('var(--hue-text)', `var(--ot-hue-${hue}-text)`)]))
        const all = { ...(mode === 'light' ? themes.lightTokens : themes.darkTokens), ...own }
        const steps = [1, 2, 3, 4].map((n) => resolveToken(all, `hue-heat-${n}`))
        const surface = resolveToken(all, 'surface')
        const empty = resolveToken(all, 'sunken')
        const L = steps.map(lightness)
        for (let i = 1; i < 4; i++) {
          expect(mode === 'light' ? L[i] < L[i - 1] : L[i] > L[i - 1]).toBe(true)
          expect(Math.abs(L[i] - L[i - 1])).toBeGreaterThanOrEqual(0.06)
        }
        expect(ratioOf(steps[0], surface)).toBeGreaterThanOrEqual(2)
        expect(ratioOf(steps[0], empty)).toBeGreaterThanOrEqual(2)
        expect(ratioOf(steps[3], surface)).toBeGreaterThanOrEqual(3)
      })
    }
  }
})
