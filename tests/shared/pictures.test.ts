import { describe, expect, it } from 'vitest'
import { LEAGUE_IDS, LEAGUES } from '@shared/leagues'
import {
  parsePictureAddress,
  pictureAddress,
  pictureSizeFor,
  PICTURE_SIZES,
  PICTURES_IN_BUILD
} from '@shared/pictures'

describe('a picture’s address', () => {
  it('goes there and back', () => {
    const a = pictureAddress('team', 'nba', '1610612760', 'm')
    expect(a).toBe('metis-image://team/nba/1610612760?s=m')
    expect(parsePictureAddress(a, LEAGUE_IDS)).toEqual({
      kind: 'team',
      league: 'nba',
      id: '1610612760',
      size: 'm'
    })
    // An ESPN-only player's id is negative.
    expect(
      parsePictureAddress(pictureAddress('player', 'ncaaw', '-4433', 's'), LEAGUE_IDS)
    ).toEqual({
      kind: 'player',
      league: 'ncaaw',
      id: '-4433',
      size: 's'
    })
    expect(parsePictureAddress(pictureAddress('league', 'wnba', '', 'l'), LEAGUE_IDS)).toEqual({
      kind: 'league',
      league: 'wnba',
      id: '',
      size: 'l'
    })
  })

  it('refuses what this app did not make', () => {
    const bad = [
      'https://a.espncdn.com/i/teamlogos/nba/500/okc.png',
      'metis-image://team/nfl/12?s=s',
      'metis-image://coach/nba/12?s=s',
      'metis-image://team/nba/12?s=xl',
      'metis-image://team/nba/abc?s=s',
      'metis-image://team/nba/12/extra?s=s',
      'metis-image://team/nba/1%27%20OR%201=1?s=s',
      'metis-image://league/nba/12?s=s',
      'not an address'
    ]
    for (const a of bad) expect(parsePictureAddress(a, LEAGUE_IDS), a).toBeNull()
  })
})

describe('the sizes kept', () => {
  it('cover a row at 1x and 2x up to a hero at 2x', () => {
    expect(PICTURE_SIZES).toEqual({ s: 64, m: 160, l: 320 })
    expect(pictureSizeFor(24, 1)).toBe('s')
    expect(pictureSizeFor(32, 2)).toBe('s')
    expect(pictureSizeFor(48, 2)).toBe('m')
    expect(pictureSizeFor(88, 1)).toBe('m')
    expect(pictureSizeFor(88, 2)).toBe('l')
    expect(pictureSizeFor(160, 2)).toBe('l')
    expect(pictureSizeFor(24, 0)).toBe('s')
  })
})

describe('the build flag and the registry', () => {
  it('has pictures in a build made without the flag', () => {
    expect(PICTURES_IN_BUILD).toBe(true)
  })

  it('names each league’s mark on ESPN’s image host, and fetches the professional leagues’ logos after a refresh', () => {
    for (const league of Object.values(LEAGUES)) {
      expect(league.pictures.mark ?? 'https://a.espncdn.com/').toMatch(
        /^https:\/\/a\.espncdn\.com\//
      )
    }
    expect(LEAGUES.nba.pictures.logosAfterRefresh).toBe(true)
    expect(LEAGUES.wnba.pictures.logosAfterRefresh).toBe(true)
    expect(LEAGUES.ncaam.pictures.logosAfterRefresh).toBe(false)
    expect(LEAGUES.ncaaw.pictures.logosAfterRefresh).toBe(false)
  })
})
