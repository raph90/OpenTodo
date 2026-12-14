// The habit card's tile and title (fork: habits-cards).
import { describe, expect, it } from 'vitest'
import { splitLead, tileTitle } from './HabitTile'

describe('a habit\'s tile', () => {
  it('takes a leading emoji off the title, also a joined or toned one, and keeps a title that is only an emoji', () => {
    expect(splitLead('🧘 Morning stretch')).toEqual({ emoji: '🧘', rest: 'Morning stretch' })
    expect(splitLead('🏃‍♀️ Run')).toEqual({ emoji: '🏃‍♀️', rest: 'Run' })
    expect(splitLead('Journal')).toEqual({ emoji: null, rest: 'Journal' })
    expect(splitLead('💧')).toEqual({ emoji: null, rest: '💧' })
  })
  it('leaves the title whole once an icon is picked', () => {
    expect(tileTitle({ title: '🧘 Stretch', habit_icon: '' }, 'Untitled')).toBe('Stretch')
    expect(tileTitle({ title: '🧘 Stretch', habit_icon: 'leaf' }, 'Untitled')).toBe('🧘 Stretch')
    expect(tileTitle({ title: '', habit_icon: '' }, 'Untitled')).toBe('Untitled')
  })
})
