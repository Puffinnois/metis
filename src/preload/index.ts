import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC, type Api } from '@shared/ipc'
import { appearanceAtStart, appearanceKept } from './appearance'
import { placesAtStart } from './places'
import type { LeagueId } from '@shared/leagues'
import type { PicturesState } from '@shared/pictures'
import type { UpdateState } from '@shared/types'

// Before the page's own scripts: the root's marks are set as <html> is made, so the first paint
// already has the user's appearance (D58).
const startingAppearance = appearanceAtStart()
// Where each league was left (D59), read once as the page starts so the first screen is that place.
const startingPlaces = placesAtStart()

const api: Api = {
  update: {
    state: () => ipcRenderer.invoke(IPC.updateState),
    install: () => ipcRenderer.invoke(IPC.updateInstall),
    onChange: (listener) => {
      const handler = (_event: IpcRendererEvent, state: UpdateState): void => listener(state)
      ipcRenderer.on(IPC.updateChanged, handler)
      return () => {
        ipcRenderer.removeListener(IPC.updateChanged, handler)
      }
    }
  },
  app: {
    version: () => ipcRenderer.invoke(IPC.appVersion)
  },
  pictures: {
    state: () => ipcRenderer.invoke(IPC.picturesState),
    set: (on) => ipcRenderer.invoke(IPC.picturesSet, on),
    counts: () => ipcRenderer.invoke(IPC.picturesCounts),
    clear: () => ipcRenderer.invoke(IPC.picturesClear),
    onChanged: (listener) => {
      const handler = (_event: IpcRendererEvent, state: PicturesState): void => listener(state)
      ipcRenderer.on(IPC.picturesChanged, handler)
      return () => {
        ipcRenderer.removeListener(IPC.picturesChanged, handler)
      }
    }
  },
  appearance: {
    initial: () => startingAppearance,
    kept: () => appearanceKept(),
    set: (patch) => ipcRenderer.invoke(IPC.appearanceSet, patch)
  },
  places: {
    initial: () => startingPlaces,
    keep: (league, place) => ipcRenderer.invoke(IPC.placesKeep, league, place),
    keepNow: (league, place) => ipcRenderer.sendSync(IPC.placesKeepNow, league, place) === true
  },
  dev: {
    mode: () => ipcRenderer.invoke(IPC.devMode),
    setMode: (on) => ipcRenderer.invoke(IPC.devSetMode, on),
    onModeChanged: (listener) => {
      const handler = (_event: IpcRendererEvent, on: boolean): void => listener(on)
      ipcRenderer.on(IPC.devChanged, handler)
      return () => {
        ipcRenderer.removeListener(IPC.devChanged, handler)
      }
    },
    capture: () => ipcRenderer.invoke(IPC.devCapture),
    reportError: (error) => ipcRenderer.send(IPC.devReportError, error),
    recentErrors: () => ipcRenderer.invoke(IPC.devRecentErrors),
    notes: {
      list: () => ipcRenderer.invoke(IPC.devNotesList),
      save: (note) => ipcRenderer.invoke(IPC.devNotesSave, note),
      setStatus: (id, status) => ipcRenderer.invoke(IPC.devNotesSetStatus, id, status),
      remove: (id) => ipcRenderer.invoke(IPC.devNotesRemove, id),
      image: (path) => ipcRenderer.invoke(IPC.devNotesImage, path),
      folder: () => ipcRenderer.invoke(IPC.devNotesFolder),
      openFolder: () => ipcRenderer.invoke(IPC.devNotesOpenFolder),
      chooseFolder: () => ipcRenderer.invoke(IPC.devNotesChooseFolder),
      copy: (ids) => ipcRenderer.invoke(IPC.devNotesCopy, ids)
    }
  },
  leagues: {
    downloads: () => ipcRenderer.invoke(IPC.leagueDownloads),
    setDownloads: (choice) => ipcRenderer.invoke(IPC.leagueSetDownloads, choice),
    deleteFile: (league) => ipcRenderer.invoke(IPC.leagueDeleteFile, league),
    onScreen: (league) => ipcRenderer.invoke(IPC.leagueOnScreen, league)
  },
  favourites: {
    all: () => ipcRenderer.invoke(IPC.favouritesAll),
    add: (league, kind, id, name) => ipcRenderer.invoke(IPC.favouritesAdd, league, kind, id, name),
    remove: (league, kind, id) => ipcRenderer.invoke(IPC.favouritesRemove, league, kind, id)
  },
  stats: {
    status: (league) => ipcRenderer.invoke(IPC.statsStatus, league),
    data: (league) => ipcRenderer.invoke(IPC.statsData, league),
    pause: (league) => ipcRenderer.invoke(IPC.statsPause, league),
    resume: (league) => ipcRenderer.invoke(IPC.statsResume, league),
    refreshNow: (league) => ipcRenderer.invoke(IPC.statsRefreshNow, league),
    query: (league, query) => ipcRenderer.invoke(IPC.statsQuery, league, query),
    catalogue: (league) => ipcRenderer.invoke(IPC.statsCatalogue, league),
    seasons: (league) => ipcRenderer.invoke(IPC.statsSeasons, league),
    player: (league, id) => ipcRenderer.invoke(IPC.statsPlayer, league, id),
    playerIndex: (league) => ipcRenderer.invoke(IPC.statsPlayerIndex, league),
    games: (league, season) => ipcRenderer.invoke(IPC.statsGames, league, season),
    game: (league, id) => ipcRenderer.invoke(IPC.statsGame, league, id),
    standings: (league, season) => ipcRenderer.invoke(IPC.statsStandings, league, season),
    matchups: (league, player, season, scope) =>
      ipcRenderer.invoke(IPC.statsMatchups, league, player, season, scope),
    gameMatchups: (league, game) => ipcRenderer.invoke(IPC.statsGameMatchups, league, game),
    officialsSeason: (league, season, gameTypes) =>
      ipcRenderer.invoke(IPC.statsOfficialsSeason, league, season, gameTypes),
    officialCareer: (league, official, gameTypes) =>
      ipcRenderer.invoke(IPC.statsOfficialCareer, league, official, gameTypes),
    onCourtUnits: (league, team, season, scope, size) =>
      ipcRenderer.invoke(IPC.statsOnCourtUnits, league, team, season, scope, size),
    withOrWithout: (league, player, teammate, season, scope) =>
      ipcRenderer.invoke(IPC.statsWithOrWithout, league, player, teammate, season, scope),
    profile: (league, player) => ipcRenderer.invoke(IPC.statsProfile, league, player),
    otherCareer: (league, player) => ipcRenderer.invoke(IPC.statsOtherCareer, league, player),
    otherPlayers: (league) => ipcRenderer.invoke(IPC.statsOtherPlayers, league),
    lineups: (league, team, season, gameType, group, size) =>
      ipcRenderer.invoke(IPC.statsLineups, league, team, season, gameType, group, size),
    availability: (league, players) => ipcRenderer.invoke(IPC.statsAvailability, league, players),
    ratingHistory: (league, player) => ipcRenderer.invoke(IPC.statsRatingHistory, league, player),
    playerGames: (league, player) => ipcRenderer.invoke(IPC.statsPlayerGames, league, player),
    gameListings: (league, games, players) =>
      ipcRenderer.invoke(IPC.statsGameListings, league, games, players),
    attributeValues: (league, attribute, seasons) =>
      ipcRenderer.invoke(IPC.statsAttributeValues, league, attribute, seasons),
    coaches: (league, team, season) => ipcRenderer.invoke(IPC.statsCoaches, league, team, season),
    shots: (league, request) => ipcRenderer.invoke(IPC.statsShots, league, request),
    assists: (league, request) => ipcRenderer.invoke(IPC.statsAssists, league, request),
    gameFlow: (league, game) => ipcRenderer.invoke(IPC.statsGameFlow, league, game),
    views: (league) => ipcRenderer.invoke(IPC.statsViews, league),
    saveView: (league, name, board) => ipcRenderer.invoke(IPC.statsSaveView, league, name, board),
    deleteView: (league, id) => ipcRenderer.invoke(IPC.statsDeleteView, league, id),
    exportCsv: (fileName, csv) => ipcRenderer.invoke(IPC.statsExportCsv, fileName, csv),
    onChanged: (listener) => {
      const handler = (_event: IpcRendererEvent, league: LeagueId): void => listener(league)
      ipcRenderer.on(IPC.statsChanged, handler)
      return () => {
        ipcRenderer.removeListener(IPC.statsChanged, handler)
      }
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
