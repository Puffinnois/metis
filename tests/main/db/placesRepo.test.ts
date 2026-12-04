import { describe, expect, it } from 'vitest'
import { openDatabase } from '@main/db/connection'
import { migrate } from '@main/db/migrate'
import { migrations } from '@main/db/migrations'
import { readAppearance, writeAppearance } from '@main/db/repos/appearance'
import { PLACE_MAX, readPlaces, writePlace } from '@main/db/repos/places'

const place = { screen: 'player', player: '4433134', scope: { season: 2026 } }

describe('where each league was left, in metis.db (D59, T1914)', () => {
  it('upgrades a version-6 database with no place, keeping what it held', () => {
    const db = openDatabase(':memory:')
    expect(migrate(db, migrations.slice(0, 6))).toBe(6)
    writeAppearance(db, { theme: 'grey' })
    expect(migrate(db)).toBe(7)
    // A 1.4 or 1.5 profile opens as it always has: no league has a place yet.
    expect(readPlaces(db)).toEqual({})
    expect(readAppearance(db).theme).toBe('grey')
  })

  it('keeps one place a league, the latest written', () => {
    const db = openDatabase(':memory:')
    migrate(db)
    writePlace(db, 'nba', place)
    writePlace(db, 'wnba', { screen: 'standings' })
    writePlace(db, 'nba', { ...place, player: '1630178' })
    expect(readPlaces(db)).toEqual({
      nba: { ...place, player: '1630178' },
      wnba: { screen: 'standings' }
    })
    const rows = db.prepare('SELECT count(*) AS n FROM last_places').get() as { n: number }
    expect(rows.n).toBe(2)
  })

  it('refuses what is not a league or not a place, writing nothing', () => {
    const db = openDatabase(':memory:')
    migrate(db)
    expect(() => writePlace(db, 'nfl', place)).toThrow()
    expect(() => writePlace(db, 7, place)).toThrow()
    expect(() => writePlace(db, 'nba', null)).toThrow()
    expect(() => writePlace(db, 'nba', [place])).toThrow()
    expect(() => writePlace(db, 'nba', { big: 'x'.repeat(PLACE_MAX) })).toThrow()
    expect(readPlaces(db)).toEqual({})
  })

  it('reads past a row it cannot parse or a league it does not know', () => {
    const db = openDatabase(':memory:')
    migrate(db)
    writePlace(db, 'ncaam', place)
    const put = db.prepare('INSERT INTO last_places (league, place_json, kept_at) VALUES (?, ?, ?)')
    put.run('ncaaw', '{not json', 'now')
    put.run('euroleague', '{}', 'now')
    expect(readPlaces(db)).toEqual({ ncaam: place })
  })
})
