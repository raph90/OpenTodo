// The habit card's tile and title (fork: habits-cards).
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { HabitTile, splitLead, tileTitle } from './HabitTile'

describe('a habit\'s tile', () => {
  it('takes a leading emoji off the title, also a joined or toned one, and keeps a title that is only an emoji', () => {
    expect(splitLead('🧘 Morning stretch')).toEqual({ emoji: '🧘', rest: 'Morning stretch' })
    expect(splitLead('🏃‍♀️ Run')).toEqual({ emoji: '🏃‍♀️', rest: 'Run' })
    expect(splitLead('Journal')).toEqual({ emoji: null, rest: 'Journal' })
    expect(splitLead('💧')).toEqual({ emoji: null, rest: '💧' })
    expect(splitLead('🇫🇷 French')).toEqual({ emoji: '🇫🇷', rest: 'French' })
    expect(splitLead('1️⃣ One page')).toEqual({ emoji: '1️⃣', rest: 'One page' })
    expect(splitLead('10 pages')).toEqual({ emoji: null, rest: '10 pages' })
  })
  it('leaves the title whole once an icon is picked', () => {
    expect(tileTitle({ title: '🧘 Stretch', habit_icon: '' }, 'Untitled')).toBe('Stretch')
    expect(tileTitle({ title: '🧘 Stretch', habit_icon: 'leaf' }, 'Untitled')).toBe('🧘 Stretch')
    expect(tileTitle({ title: '', habit_icon: '' }, 'Untitled')).toBe('Untitled')
  })
})

describe('the tile itself', () => {
  it('shows a title that is only an emoji whole, and a non-BMP first letter whole', () => {
    const tile = (title: string) => renderToStaticMarkup(createElement(HabitTile, { series: { title, habit_icon: '' } }))
    expect(tile('💧')).toContain('>💧</span>')
    expect(tile('🇫🇷 French')).toContain('>🇫🇷</span>')
    expect(tile('1️⃣ One page')).toContain('>1️⃣</span>')
    expect(tile('𝒜lgebra')).toContain('>𝒜</span>')
    expect(tile('é')).toContain('>É</span>')
  })
})
