import { describe, expect, it } from 'vitest'
import { contrast, hexColour, initials, INK, monogram, monogramScale, textOn } from '@/lib/pictures'

describe('the fallbacks’ text', () => {
  it('makes a team’s monogram from its code, four letters at most, else its name', () => {
    expect(monogram('SEA', 'Seattle SuperSonics')).toBe('SEA')
    expect(monogram('amcc', 'Texas A&M-Corpus Christi Islanders')).toBe('AMCC')
    expect(monogram('ABCDEF', 'x')).toBe('ABCD')
    expect(monogram(null, 'University of North Carolina')).toBe('UNC')
    expect(monogram('', 'Golden State Warriors')).toBe('GSW')
    expect(monogram(undefined, '')).toBe('?')
  })

  it('makes a player’s initials from their first and last names', () => {
    expect(initials('Shai Gilgeous-Alexander')).toBe('SG')
    expect(initials('Luka Dončić')).toBe('LD')
    expect(initials('Gary Payton II')).toBe('GP')
    expect(initials('Nenê')).toBe('N')
    expect(initials('  ')).toBe('?')
  })

  it('sets a longer monogram smaller', () => {
    expect(monogramScale('LA')).toBeGreaterThan(monogramScale('SEA'))
    expect(monogramScale('SEA')).toBeGreaterThan(monogramScale('AMCC'))
  })
})

describe('the fallbacks’ colours', () => {
  it('reads ESPN’s six-digit colours with or without the hash', () => {
    expect(hexColour('00471b')).toBe('#00471b')
    expect(hexColour('#FDBB30')).toBe('#fdbb30')
    expect(hexColour('blue')).toBeNull()
    expect(hexColour(null)).toBeNull()
  })

  it('writes white on a dark colour and the ink on a light one, at 4.5:1 or better on these', () => {
    expect(textOn('#000000')).toBe('#ffffff')
    expect(textOn('#0e2240')).toBe('#ffffff')
    expect(textOn('#fdbb30')).toBe(INK)
    expect(textOn('#ffffff')).toBe(INK)
    for (const c of ['#000000', '#0e2240', '#fdbb30', '#007ac1', '#552583', '#00653a']) {
      expect(contrast(c, textOn(c)), c).toBeGreaterThanOrEqual(4.5)
    }
  })
})
