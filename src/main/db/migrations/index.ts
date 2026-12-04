import settingsSql from './001_settings.sql?raw'
import statsViewsSql from './002_stats_views.sql?raw'
import leaguesSql from './003_leagues.sql?raw'
import favouritesSql from './004_favourites.sql?raw'
import appearanceSql from './005_appearance.sql?raw'
import greyThemeSql from './006_grey_theme.sql?raw'
import lastPlacesSql from './007_last_places.sql?raw'

export interface Migration {
  version: number
  name: string
  sql: string
}

/**
 * `metis.db`: the app's own settings, saved views and favourites, the views, a league's own settings
 * and the favourites keyed by league (D35, D49), and the Appearance options (D58). The stats themselves live in a file per league
 * (`stats-nba.duckdb`, D36). Where each league was left is kept too (D59).
 */
export const migrations: Migration[] = [
  { version: 1, name: 'settings', sql: settingsSql },
  { version: 2, name: 'stats_views', sql: statsViewsSql },
  { version: 3, name: 'leagues', sql: leaguesSql },
  { version: 4, name: 'favourites', sql: favouritesSql },
  { version: 5, name: 'appearance', sql: appearanceSql },
  { version: 6, name: 'grey_theme', sql: greyThemeSql },
  { version: 7, name: 'last_places', sql: lastPlacesSql }
]
