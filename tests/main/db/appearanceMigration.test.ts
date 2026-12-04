import { describe, expect, it } from 'vitest'
import { openDatabase } from '@main/db/connection'
import { migrate } from '@main/db/migrate'
import { migrations } from '@main/db/migrations'
import { readAppearance, writeAppearance } from '@main/db/repos/appearance'
import { getSetting, setSetting } from '@main/db/repos/settings'
import { NOTHING_CHOSEN } from '@shared/appearance'

describe('the appearance in metis.db (D58)', () => {
  it('upgrades a 1.4 database to one row with nothing chosen, keeping its settings', () => {
    const db = openDatabase(':memory:')
    expect(migrate(db, migrations.slice(0, 4))).toBe(4)
    setSetting(db, 'pictures', 'off')
    expect(migrate(db)).toBe(7)
    expect(readAppearance(db)).toEqual(NOTHING_CHOSEN)
    expect(getSetting(db, 'pictures')).toBe('off')
    const rows = db.prepare('SELECT count(*) AS n FROM appearance').get() as { n: number }
    expect(rows.n).toBe(1)
  })

  it('keeps each option chosen and leaves the others as they were', () => {
    const db = openDatabase(':memory:')
    migrate(db)
    expect(writeAppearance(db, { theme: 'dark', shine: false })).toEqual({
      ...NOTHING_CHOSEN,
      theme: 'dark',
      shine: false
    })
    expect(
      writeAppearance(db, { intensity: 'immersive', motion: 'reduced', leagueStyles: false })
    ).toEqual({
      theme: 'dark',
      intensity: 'immersive',
      shine: false,
      motion: 'reduced',
      leagueStyles: false
    })
    expect(writeAppearance(db, {})).toEqual(readAppearance(db))
  })

  it('takes the grey theme from version 6, keeping the options chosen before (T1911)', () => {
    const db = openDatabase(':memory:')
    expect(migrate(db, migrations.slice(0, 5))).toBe(5)
    expect(() => db.prepare("UPDATE appearance SET theme = 'grey'").run()).toThrow()
    writeAppearance(db, { theme: 'dark', intensity: 'subtle', shine: false, leagueStyles: false })
    expect(migrate(db)).toBe(7)
    expect(readAppearance(db)).toEqual({
      theme: 'dark',
      intensity: 'subtle',
      shine: false,
      motion: null,
      leagueStyles: false
    })
    expect(writeAppearance(db, { theme: 'grey' }).theme).toBe('grey')
    const rows = db.prepare('SELECT count(*) AS n FROM appearance').get() as { n: number }
    expect(rows.n).toBe(1)
  })

  it('refuses a value that is not an option, and a second row', () => {
    const db = openDatabase(':memory:')
    migrate(db)
    expect(() => db.prepare("UPDATE appearance SET theme = 'sepia'").run()).toThrow()
    expect(() => db.prepare('UPDATE appearance SET shine = 2').run()).toThrow()
    expect(() => db.prepare('INSERT INTO appearance (id) VALUES (2)').run()).toThrow()
  })
})
