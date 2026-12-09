// Writes the Stage 19 gate's matrix drive (Plan, Stage 19, "The gate"): every screen in the four leagues
// under the appearance options, a shot and a contrast sweep of each.
// node scripts/stage19-make-steps.mjs scripts
//   stage19-matrix-<league>-steps.json   one drive a league (nba, wnba, ncaam, ncaaw), on a loaded profile
//                                         with every league's refresh paused, so each view reads fixed data
//   stage19-matrix-dry-steps.json        the NBA's first theme only: proves the helpers before the long run
//   stage19-t1910-<league>-steps.json    T1910's jump box and doorway by keyboard and by pointer
//
// What is driven, a league at a time (motion Reduced throughout, set once; Full and Off were T1908's):
//   themes      every screen in Light, Grey and Dark, at Vivid with shine, league styles and pictures on
//   intensities Subtle and Immersive in the three themes, on the screens that draw a team's or the league's
//               colours (the others draw the neutral page, which intensity does not change)
//   switches    shine, league styles and pictures each off alone: every screen in Light, the coloured
//               screens in Grey and Dark; then all three off at Immersive in Dark, on the coloured screens
// Every option value meets every other on the coloured screens; the full product (4 leagues, 16 screens,
// 3 themes, 3 intensities, 2 × 2 × 2 switches: 4,608 views) would add hours of views of the neutral page.
// Each view answers with its sweep: the texts read, and each text under its WCAG minimum (4.5:1, 3:1 for
// large text) with its ink, its ground and where it is. A ground drawn by an image or a gradient cannot be
// read from styles: such texts are counted apart, as "over a picture or gradient", and left to the shots.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const out = process.argv[2] ?? 'scripts'

const LEAGUES = [
  ['nba', 'NBA'],
  ['wnba', 'WNBA'],
  ['ncaam', 'NCAA Men'],
  ['ncaaw', 'NCAA Women']
]
const THEMES = ['Light', 'Grey', 'Dark']

/** Each screen: its name, whether it draws a team's or the league's colours, and how it is reached. */
const SCREENS = [
  ['home', true, `await nav('Leaderboards')`],
  ['board-players', true, `await nav('Leaderboards'); await fullBoard(0)`],
  ['board-teams', true, `await nav('Leaderboards'); await fullBoard(-1)`],
  ['player', true, `await nav('Players'); await firstTab()`],
  ['player-log', false, `await nav('Players'); await tab('Game log')`],
  ['team', true, `await nav('Teams'); await firstTab()`],
  ['team-second', false, `await nav('Teams'); await secondTab()`],
  ['standings', true, `await nav('Standings')`],
  ['explore-chart', true, `await nav('Explore'); await tab('Chart')`],
  ['explore-compare', false, `await nav('Explore'); await tab('Compare')`],
  ['explore-trends', false, `await nav('Explore'); await tab('Trends')`],
  ['games', true, `await nav('Games')`],
  ['game', true, `await nav('Games'); await openGame()`],
  ['favourites', true, `await nav('Favourites')`],
  ['glossary', false, `await nav('Glossary')`],
  ['data', false, `await dataPanel()`]
]

const HELPERS = `
window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
window.until = async (fn, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(30) } return false };
window.busy = () => !!document.querySelector('[data-loading],[aria-busy="true"]') || /Loading…/.test(document.querySelector('main')?.innerText ?? '');
window.settle = async () => { await sleep(400); await until(() => !busy(), 15000); await sleep(600) };
window.nav = async (name) => { const b = [...document.querySelectorAll('nav button')].find((x) => x.textContent.trim() === name); if (!b) throw new Error('NO NAV ' + name); b.click(); await settle() };
window.trigger = () => document.querySelector('button[aria-label^="League: "]');
window.league = () => trigger()?.getAttribute('aria-label')?.replace('League: ', '') ?? null;
window.items = () => [...document.querySelectorAll('[role=menuitemradio]')];
window.pick = async (name) => { if (league() === name) return name; await closeDialogs(); const t = trigger(); if (!t) throw new Error('NO LEAGUE MENU'); t.focus(); t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await until(() => items().length > 0, 5000); const item = items().find((x) => x.textContent.startsWith(name) || [...x.querySelectorAll('*')].some((e) => e.children.length === 0 && e.textContent.trim() === name)); if (!item) throw new Error('NO LEAGUE ' + name + ' (have ' + items().map((x) => x.textContent.trim().slice(0, 20)).join(', ') + ')'); item.click(); await until(() => league() === name, 15000); await settle(); return league() };
window.tabs = () => [...document.querySelectorAll('main [role=tab]')];
window.tab = async (name) => { const t = tabs().find((x) => x.textContent.trim() === name); if (!t) throw new Error('NO TAB ' + name + ' (have ' + tabs().map((x) => x.textContent.trim()).join(', ') + ')'); t.click(); await settle() };
window.firstTab = async () => { const t = tabs()[0]; if (t) { t.click(); await settle() } };
window.secondTab = async () => { const t = tabs()[1]; if (!t) throw new Error('NO SECOND TAB'); t.click(); await settle(); return t.textContent.trim() };
window.fullBoard = async (i) => { const all = [...document.querySelectorAll('button[title="Open the full board"]')]; const b = all.at(i); if (!b) throw new Error('NO FULL BOARD'); b.click(); await settle() };
window.openGame = async () => { const cards = [...document.querySelectorAll('main [role=listitem] button')]; const played = cards.find((c) => /\\d+\\s*[–-]\\s*\\d+/.test(c.textContent)) ?? cards[0]; if (!played) throw new Error('NO GAME CARD'); played.click(); await settle() };
window.dataPanel = async () => { document.querySelector('[data-status-line]').click(); await settle() };
window.closeDialogs = async () => { for (let i = 0; i < 3 && document.querySelector('[role=dialog]'); i++) { document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(300) } };
// The appearance, through the Settings dialog as a reader sets it.
window.openSettings = async () => { if (!document.querySelector('[role=dialog][aria-label="Settings"], [role=dialog] [aria-label="Settings sections"]')) { document.querySelector('button[aria-label="Settings"]').click(); await until(() => document.querySelector('[role=radiogroup][aria-label="Theme"]'), 5000) } };
window.radio = async (group, label) => { const g = document.querySelector('[role=radiogroup][aria-label="' + group + '"]'); if (!g) throw new Error('NO GROUP ' + group); const o = [...g.querySelectorAll('[role=radio]')].find((x) => x.textContent.trim() === label || x.textContent.includes(label)); if (!o) throw new Error('NO OPTION ' + group + ' ' + label); if (o.getAttribute('aria-checked') !== 'true') { o.click(); await sleep(150) } return o.getAttribute('aria-checked') };
window.flip = async (label, on) => { const s = document.querySelector('[role=switch][aria-label="' + label + '"]'); if (!s) throw new Error('NO SWITCH ' + label); if ((s.getAttribute('aria-checked') === 'true') !== on) { s.click(); await sleep(250) } return s.getAttribute('aria-checked') };
window.appearance = async (a) => { await closeDialogs(); await openSettings(); try { if (a.theme) await radio('Theme', a.theme); if (a.intensity) await radio('Colour intensity', a.intensity); if (a.motion) await radio('Motion', a.motion); if ('shine' in a) await flip('Shine', a.shine); if ('styles' in a) await flip('League styles', a.styles); if ('pictures' in a) await flip('Pictures', a.pictures) } finally { await closeDialogs() } await sleep(300); const r = document.documentElement; return { theme: r.dataset.theme ?? (r.classList.contains('dark') ? 'dark' : 'light'), intensity: r.dataset.intensity, shine: r.dataset.shine, motion: r.dataset.motion, styles: r.dataset.leagueStyles } };
// The contrast sweep: each text's ink on its ground, both as drawn (oklch and color-mix resolved by a
// canvas), the ground composited from the page down through every translucent layer.
window.cv = (() => { const c = document.createElement('canvas'); c.width = c.height = 1; return c.getContext('2d', { willReadFrequently: true }) })();
window.paint = (layers) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#fff'; cv.fillRect(0, 0, 1, 1); for (const l of layers) { cv.fillStyle = '#000'; cv.fillStyle = l; cv.fillRect(0, 0, 1, 1) } const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]] };
window.lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) };
window.ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) };
window.hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
window.where = (el) => { const parts = []; for (let e = el; e && e !== document.body && parts.length < 4; e = e.parentElement) { const id = e.getAttribute('aria-label') || e.getAttribute('role') || e.dataset && Object.keys(e.dataset)[0]; parts.unshift(e.tagName.toLowerCase() + (id ? '[' + id + ']' : '')) } return parts.join('>') };
window.sweep = () => { const texts = []; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n = walk.nextNode(); n; n = walk.nextNode()) { if (n.textContent.trim().length > 0 && n.parentElement) texts.push(n.parentElement) } const seen = new Set(); let read = 0, pictured = 0; const fails = []; for (const el of texts) { if (seen.has(el)) continue; seen.add(el); const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue; const s = getComputedStyle(el); if (s.visibility !== 'visible' || +s.opacity === 0) continue; if (el.closest('[aria-hidden="true"],.sr-only,.invisible,[disabled],[aria-disabled="true"]')) continue; let hidden = false, image = false; const grounds = []; let alpha = 1; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (+cs.opacity < 1) alpha *= +cs.opacity; if (cs.visibility === 'hidden' || +cs.opacity === 0) hidden = true } if (hidden) continue; const cx = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), cy = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1); const stack = document.elementsFromPoint(cx, cy); const at = stack.indexOf(el); const under = at >= 0 ? stack.slice(at) : [el, ...stack.filter((x) => x.contains(el))]; for (const e of under.reverse()) { const cs = getComputedStyle(e); if (cs.backgroundImage && cs.backgroundImage !== 'none') image = true; if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') grounds.push(cs.backgroundColor) } if (image) { pictured++; continue } read++; const bg = paint(grounds); const fg = paint([...grounds, s.color]); const size = parseFloat(s.fontSize), bold = +s.fontWeight >= 700; const large = size >= 24 || (bold && size >= 18.66); const min = large ? 3 : 4.5; const k = ratio(fg, bg) * 1; if (k < min - 0.005) fails.push({ text: el.textContent.trim().slice(0, 40), ratio: +k.toFixed(2), min, fg: hex(fg), bg: hex(bg), opacity: alpha < 1 ? +alpha.toFixed(2) : undefined, at: where(el) }) } return { read, pictured, fails: fails.slice(0, 12), failed: fails.length } };
window.errors = async () => (await window.api.dev.recentErrors()).map((e) => e.message.slice(0, 200));
window.view = async (name, reach) => { await closeDialogs(); const t0 = performance.now(); try { await reach() } catch (e) { return { name, error: String(e.message ?? e) } } const sw = sweep(); return { name, league: league(), ms: Math.round(performance.now() - t0), h1: document.querySelector('main h1')?.textContent.trim().slice(0, 50) ?? null, ...sw } };
// T1910's surfaces: the jump box and the doorway card.
window.card = () => document.querySelector('[data-door-content]');
window.box = () => document.querySelector('[data-jump-box]');
window.doorOn = (sel) => { const b = document.querySelector(sel); if (!b) throw new Error('NO DOOR ' + sel); b.scrollIntoView({ block: 'center' }); b.focus(); return { focused: document.activeElement === b, metric: b.dataset.metricDoor, text: b.textContent.trim().slice(0, 30) } };
window.state = () => { const sel = document.querySelector('main [role=tab][aria-selected="true"]'); const sorted = document.querySelector('th[aria-sort="descending"], th[aria-sort="ascending"]'); const a = document.querySelector('[data-arrived]'); const c = card(); return { h1: document.querySelector('main h1')?.textContent.trim().slice(0, 60) ?? null, tab: sel?.textContent.trim() ?? null, sorted: sorted ? sorted.textContent.trim().slice(0, 24) + ' ' + sorted.getAttribute('aria-sort') : null, arrived: a?.dataset.glossaryEntry ?? null, card: c ? { label: c.getAttribute('aria-label'), doors: [...c.querySelectorAll('[data-door]')].map((d) => d.dataset.door).join('') } : null, box: !!box(), focus: document.activeElement === document.body ? 'body' : (document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent.trim().slice(0, 30) || document.activeElement?.tagName) } };
window.expect = (ok, what) => { if (!ok) throw new Error('EXPECTED ' + what + ' GOT ' + JSON.stringify(state())); return true };
window.typeBox = async (text) => { if (!box()) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true })); await until(() => box()?.querySelector('input'), 5000) } const i = box().querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, text); i.dispatchEvent(new Event('input', { bubbles: true })); await until(() => box().querySelector('[data-answer]') || box().querySelectorAll('[role=option]').length > 0, 10000); await sleep(1200) };
window.answer = () => { const a = box()?.querySelector('[data-answer]'); return a ? { kind: a.dataset.answer, rows: a.querySelectorAll('li, [role=row]').length, text: a.innerText.split('\\n').join(' | ').slice(0, 140) } : null };
window.openPlayer = async (name) => { await closeDialogs(); await typeBox(name); await until(() => firstOption()?.includes(name), 10000); box().querySelector('input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true })); await until(() => document.querySelector('main h1')?.textContent.trim() === name, 15000); await settle(); if (document.querySelector('main h1')?.textContent.trim() !== name) throw new Error('NO PLAYER PAGE ' + name) };
window.firstOption = () => box()?.querySelector('[role=option]')?.innerText.split('\\n').join(' | ').slice(0, 80) ?? null;
'helpers ready'`

const ev = (js) => ({ eval: js })
const run = (js) => ev(`(async () => JSON.stringify(await (async () => { ${js} })()))()`)

/** A view: reached, swept, shot. */
const screenSteps = (tag, screens) =>
  screens.flatMap(([name, , reach]) => [
    run(`return view(${JSON.stringify(`${tag}/${name}`)}, async () => { ${reach} })`),
    { shot: `${tag}-${name}` }
  ])

const coloured = SCREENS.filter(([, c]) => c)

/** A player past the first 1,000 a board reads, in each league (T1910's own check). */
const FAR = {
  nba: 'Muggsy Bogues',
  wnba: 'Sheryl Swoopes',
  ncaam: 'Zach Edey',
  ncaaw: 'Aliyah Boston'
}
/** A player of the season on show, whose page has a hero and an "At a glance" strip. */
const NOW = {
  nba: 'Victor Wembanyama',
  wnba: "A'ja Wilson",
  ncaam: 'Ivan Juric',
  ncaaw: 'Hannah Hidalgo'
}
const TEAM = {
  nba: 'San Antonio Spurs',
  wnba: 'Minnesota Lynx',
  ncaam: 'Purdue',
  ncaaw: 'South Carolina'
}
/** A question each league cannot answer: the NBA holds every question's statistic, so it has none. */
const NONE = { nba: null, wnba: 'isolation', ncaam: 'isolation', ncaaw: 'isolation' }
/** The theme each league's T1910 drive runs in: every theme met once at least. */
const T1910_THEME = { nba: 'Dark', wnba: 'Light', ncaam: 'Grey', ncaaw: 'Dark' }

function leagueSteps(l, n, { dry = false } = {}) {
  const steps = [
    { size: [1440, 900] },
    { wait: 9000 },
    ev(HELPERS),
    run(
      `const p = await pick(${JSON.stringify(n)}); return { league: p, appearance: await appearance({ motion: 'Reduced', intensity: 'Vivid', shine: true, styles: true, pictures: true, theme: 'Light' }) }`
    )
  ]
  const set = (a) => run(`return appearance(${JSON.stringify(a)})`)
  for (const theme of dry ? ['Light'] : THEMES) {
    steps.push(set({ theme, intensity: 'Vivid', shine: true, styles: true, pictures: true }))
    steps.push(
      ...screenSteps(`${l}-${theme.toLowerCase()}-vivid`, dry ? SCREENS.slice(0, 6) : SCREENS)
    )
  }
  if (!dry) {
    for (const intensity of ['Subtle', 'Immersive'])
      for (const theme of THEMES) {
        steps.push(set({ theme, intensity }))
        steps.push(
          ...screenSteps(`${l}-${theme.toLowerCase()}-${intensity.toLowerCase()}`, coloured)
        )
      }
    for (const [key, word] of [
      ['shine', 'noshine'],
      ['styles', 'nostyles'],
      ['pictures', 'nopictures']
    ]) {
      const off = { shine: true, styles: true, pictures: true, [key]: false }
      steps.push(set({ theme: 'Light', intensity: 'Vivid', ...off }))
      steps.push(...screenSteps(`${l}-light-${word}`, SCREENS))
      for (const theme of ['Grey', 'Dark']) {
        steps.push(set({ theme, ...off }))
        steps.push(...screenSteps(`${l}-${theme.toLowerCase()}-${word}`, coloured))
      }
    }
    steps.push(
      set({ theme: 'Dark', intensity: 'Immersive', shine: false, styles: false, pictures: false })
    )
    steps.push(...screenSteps(`${l}-dark-immersive-alloff`, coloured))
    // T1910's surfaces in each theme at Vivid: the box with an answer and with a player, and the doorway
    // card on each kind of name (the home's board title, a hero's figure, the strip, a column head, the
    // rail's abbreviation).
    for (const theme of THEMES) {
      const tag = `${l}-${theme.toLowerCase()}-t1910`
      steps.push(set({ theme, intensity: 'Vivid', shine: true, styles: true, pictures: true }))
      const surface = (name, js) => [
        run(
          `await closeDialogs(); try { ${js} } catch (e) { return { name: ${JSON.stringify(`${tag}/${name}`)}, error: String(e.message ?? e) } } await sleep(500); return { name: ${JSON.stringify(`${tag}/${name}`)}, state: state(), ...sweep() }`
        ),
        { shot: `${tag}-${name}` }
      ]
      steps.push(
        ...surface('box-answer', `await nav('Leaderboards'); await typeBox('who blocks shots')`),
        ...surface('box-player', `await typeBox(${JSON.stringify(FAR[l])})`),
        ...surface(
          'card-home-title',
          `await nav('Leaderboards'); document.querySelector('main h2 [data-metric-door]').click(); await until(card, 4000)`
        ),
        ...surface(
          'card-hero',
          `await openPlayer(${JSON.stringify(NOW[l])}); document.querySelector('header [data-hero-aside] [data-metric-door]').click(); await until(card, 4000)`
        ),
        ...surface(
          'card-strip',
          `document.querySelector('section[aria-label="At a glance"] [data-metric-door]').click(); await until(card, 4000)`
        ),
        ...surface(
          'card-rail',
          `document.querySelector('button[aria-label="PTS, Points"]').click(); await until(card, 4000)`
        ),
        ...surface(
          'card-head',
          `await nav('Leaderboards'); await fullBoard(0); document.querySelector('th [data-metric-door]').click(); await until(card, 4000)`
        ),
        run(`await closeDialogs(); return 'closed'`)
      )
    }
    // The Settings dialog itself in each theme, once a league.
    for (const theme of THEMES) {
      steps.push(set({ theme, intensity: 'Vivid', shine: true, styles: true, pictures: true }))
      steps.push(
        run(
          `await openSettings(); await sleep(400); const s = sweep(); return { name: ${JSON.stringify(`${l}-${theme.toLowerCase()}/settings`)}, ...s }`
        ),
        { shot: `${l}-${theme.toLowerCase()}-settings` },
        run(`await closeDialogs(); return 'closed'`)
      )
    }
  }
  steps.push(
    set({ theme: 'Light', intensity: 'Vivid', shine: true, styles: true, pictures: true }),
    run(`return { errors: await errors() }`)
  )
  return steps
}

// T1910's surfaces by keyboard and by pointer (`stage19-t1910-<league>-steps.json`), each league in one
// theme: the jump box finding a player past the first 1,000, a team, a statistic and a screen and answering
// a question (and, outside the NBA, saying it cannot), opened by Ctrl+K and walked by keys; the doorway
// card on each kind of name, L, C, T and G each once by keyboard and again by pointer; the Glossary's
// arrival with its mark. Every step checks where it landed, and a wrong landing throws ("EXPECTED").
const KEY = {
  Enter: { key: ['Enter', 'Enter', 13, 0, '\r'] },
  Escape: { key: ['Escape', 'Escape', 27] },
  L: { key: ['KeyL', 'l', 76, 0, 'l'] },
  C: { key: ['KeyC', 'c', 67, 0, 'c'] },
  T: { key: ['KeyT', 't', 84, 0, 't'] },
  G: { key: ['KeyG', 'g', 71, 0, 'g'] }
}
const LANDED = {
  L: `expect(/leaderboard/i.test(state().h1 ?? '') && state().sorted, 'a board sorted')`,
  C: `expect(state().tab === 'Chart', 'the chart')`,
  T: `expect(state().tab === 'Trends', 'the trend')`,
  G: `expect(state().arrived, 'the Glossary entry marked')`
}
const DOORS = {
  title: 'main h2 [data-metric-door]',
  hero: 'header [data-hero-aside] [data-metric-door]',
  strip: 'section[aria-label="At a glance"] [data-metric-door]',
  head: 'th [data-metric-door]',
  rail: 'button[aria-label="PTS, Points"]'
}
/** Where each kind of name is reached from. */
const reach = (l) => ({
  title: `await nav('Leaderboards')`,
  hero: `await openPlayer(${JSON.stringify(NOW[l])})`,
  strip: `await openPlayer(${JSON.stringify(NOW[l])})`,
  head: `await nav('Leaderboards'); await fullBoard(0)`,
  rail: `await openPlayer(${JSON.stringify(NOW[l])})`
})
function t1910Steps(l, n) {
  const tag = `${l}-t1910`
  const check = (name, js) =>
    run(`await settle(); ${js}; return { step: ${JSON.stringify(name)}, ...state() }`)
  const steps = [
    { size: [1440, 900] },
    { wait: 9000 },
    ev(HELPERS),
    run(
      `const p = await pick(${JSON.stringify(n)}); return { league: p, appearance: await appearance({ motion: 'Reduced', intensity: 'Vivid', shine: true, styles: true, pictures: true, theme: ${JSON.stringify(T1910_THEME[l])} }) }`
    ),
    run(`await nav('Leaderboards'); return state()`)
  ]
  // The box, by keyboard alone: Ctrl+K, the words, Enter.
  const jump = (name, words, want, landed) => [
    { jump: words },
    run(
      `await until(() => firstOption() && firstOption().includes(${JSON.stringify(want)}), 10000); return { step: ${JSON.stringify(`${name} found`)}, first: firstOption(), answer: answer() }`
    ),
    { shot: `${tag}-box-${name}` },
    KEY.Enter,
    check(`${name} opened`, landed)
  ]
  steps.push(
    ...jump(
      'player',
      FAR[l],
      FAR[l],
      `expect(state().h1 === ${JSON.stringify(FAR[l])}, 'the player page')`
    ),
    ...jump(
      'team',
      TEAM[l],
      TEAM[l],
      `expect((state().h1 ?? '').includes(${JSON.stringify(TEAM[l])}), 'the team page')`
    ),
    ...jump('statistic', 'eFG%', 'Effective', LANDED.L),
    ...jump(
      'screen',
      'Standings',
      'Standing',
      `expect(state().h1 && /standings/i.test(state().h1), 'Standings')`
    ),
    { jump: 'who blocks shots' },
    run(
      `await until(() => answer() && answer().rows > 0, 10000); const a = answer(); expect(a && a.kind === 'board', 'an answer'); return { step: 'question answered', answer: a, ...sweep() }`
    ),
    { shot: `${tag}-box-question` },
    KEY.Enter,
    check('question opened', LANDED.L)
  )
  if (NONE[l])
    steps.push(
      { jump: NONE[l] },
      run(
        `await until(() => answer(), 10000); const a = answer(); expect(a && a.kind === 'missing', 'a question the league cannot answer'); return { step: 'question missing', answer: a }`
      ),
      { shot: `${tag}-box-missing` },
      KEY.Escape,
      check('box closed', `expect(!box(), 'the box closed')`)
    )
  // The doorway by keyboard: the name takes the focus as a Tab would bring it, Enter opens its card, the
  // door's letter goes through it.
  const byKey = { title: 'L', hero: 'C', strip: 'T', head: 'G' }
  for (const [where, door] of Object.entries(byKey))
    steps.push(
      run(
        `await closeDialogs(); ${reach(l)[where]}; return { step: 'focus ${where}', ...doorOn(${JSON.stringify(DOORS[where])}) }`
      ),
      KEY.Enter,
      run(
        `await until(card, 4000); expect(card(), 'the card open'); return { step: '${where} card by Enter', ...state() }`
      ),
      { shot: `${tag}-key-${where}` },
      KEY[door],
      check(`${where} ${door} by key`, LANDED[door])
    )
  // The Glossary's arrival, as G left it.
  steps.push({ shot: `${tag}-glossary-arrival` })
  // The doorway by pointer: a real click on the name, then on the door.
  const byPointer = { title: 'C', hero: 'T', strip: 'G', head: 'L', rail: 'L' }
  for (const [where, door] of Object.entries(byPointer))
    steps.push(
      run(
        `await closeDialogs(); ${reach(l)[where]}; document.querySelector(${JSON.stringify(DOORS[where])}).scrollIntoView({ block: 'center' }); await sleep(300); return 'at ${where}'`
      ),
      { press: DOORS[where] },
      run(
        `await until(card, 4000); expect(card(), 'the card open'); return { step: '${where} card by pointer', ...state() }`
      ),
      { shot: `${tag}-pointer-${where}` },
      { press: `[data-door="${door}"]` },
      check(`${where} ${door} by pointer`, LANDED[door])
    )
  // The box by pointer: a home chip opens it with its question, a click on the answer opens the board; a
  // player found by keys, then clicked.
  steps.push(
    run(
      `await closeDialogs(); await nav('Leaderboards'); return [...document.querySelectorAll('[aria-label="Ask"] button')].map((b) => b.textContent.trim())`
    ),
    { press: '[aria-label="Ask"] button' },
    run(
      `await until(() => answer() && answer().rows > 0, 10000); return { step: 'chip opened the box', answer: answer() }`
    ),
    { press: '[data-jump-box] [data-answer="board"]' },
    check('answer by pointer', LANDED.L),
    { jump: FAR[l] },
    run(
      `await until(() => firstOption() && firstOption().includes(${JSON.stringify(FAR[l])}), 10000); return firstOption()`
    ),
    { press: '[data-jump-box] [role=option]' },
    check(
      'player by pointer',
      `expect(state().h1 === ${JSON.stringify(FAR[l])}, 'the player page')`
    ),
    run(`return { errors: await errors() }`)
  )
  return steps
}

for (const [l, n] of LEAGUES)
  writeFileSync(
    join(out, `stage19-t1910-${l}-steps.json`),
    JSON.stringify(t1910Steps(l, n), null, 1) + '\n'
  )

for (const [l, n] of LEAGUES)
  writeFileSync(
    join(out, `stage19-matrix-${l}-steps.json`),
    JSON.stringify(leagueSteps(l, n), null, 1) + '\n'
  )
writeFileSync(
  join(out, 'stage19-matrix-dry-steps.json'),
  JSON.stringify(leagueSteps('nba', 'NBA', { dry: true }), null, 1) + '\n'
)
// The upgraded 1.4 profile (`stage19-v141-steps.json`), run by the v1.4.1 build on a copy of `gate13c`
// with every league's refresh paused: the dark theme by the nav's toggle, a view in two leagues (the
// NBA's player board at 40 columns with no Minutes, NCAA Women's team board), and favourites starred in
// the NBA and the WNBA, each through 1.4.1's own screens. The final build opens the copy afterwards.
const V141 = `
window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
window.until = async (fn, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(30) } return false };
window.nav = async (name) => { const b = [...document.querySelectorAll('nav button')].find((x) => x.textContent.trim() === name); if (!b) throw new Error('NO NAV ' + name); b.click(); await sleep(2500) };
window.trigger = () => document.querySelector('button[aria-label^="League: "]');
window.league = () => trigger()?.getAttribute('aria-label')?.replace('League: ', '') ?? null;
window.items = () => [...document.querySelectorAll('[role=menuitemradio]')];
window.pick = async (name) => { if (league() === name) return name; const t = trigger(); t.focus(); t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await until(() => items().length > 0, 5000); items().find((x) => x.textContent.startsWith(name)).click(); await until(() => league() === name, 15000); await sleep(3000); return league() };
window.button = (title) => document.querySelector('button[title="' + title + '"]');
window.fullBoard = async (i) => { await nav('Leaderboards'); const all = [...document.querySelectorAll('button[title="Open the full board"]')]; all.at(i).click(); await sleep(3000) };
window.boxes = () => [...document.querySelectorAll('[data-radix-popper-content-wrapper] label')].map((l) => ({ l, box: l.querySelector('input[type=checkbox]'), short: l.querySelector('span.font-mono')?.textContent.trim() }));
window.pickerCount = () => Number((document.querySelector('[data-radix-popper-content-wrapper]')?.innerText.match(/([0-9]+) of 40 columns/) ?? [])[1] ?? NaN);
window.forty = async () => { button('Choose the columns').click(); await until(() => boxes().length > 0, 5000); const every = document.querySelector('[data-radix-popper-content-wrapper] select'); if (every) { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(every, ''); every.dispatchEvent(new Event('change', { bubbles: true })); await sleep(800) } const min = boxes().find((b) => b.short === 'MIN' && b.box.checked); if (min) { min.box.click(); await sleep(300) } for (let i = 0; i < 80 && !(pickerCount() >= 40); i++) { const b = boxes().find((x) => !x.box.checked && !x.box.disabled && x.short !== 'MIN'); if (!b) break; b.box.click(); await sleep(120) } const n = pickerCount(); const hasMin = boxes().some((b) => b.short === 'MIN' && b.box.checked); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(2500); return { picker: n, minutes: hasMin, button: button('Choose the columns')?.textContent.trim() } };
window.dropView = async (name) => { button('Saved views').click(); await sleep(800); const d = document.querySelector('button[aria-label="Delete ' + name + '"]'); if (d) { d.click(); await sleep(1200) } document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(500); return !!d };
window.saveView = async (name) => { button('Saved views').click(); await until(() => document.querySelector('input[aria-label="View name"]'), 5000); const i = document.querySelector('input[aria-label="View name"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, name); i.dispatchEvent(new Event('input', { bubbles: true })); await sleep(300); i.closest('form').requestSubmit(); await sleep(1500); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(500) };
window.star = async () => { const b = document.querySelector('main header button[aria-pressed]'); if (!b) return 'NO STAR'; if (b.getAttribute('aria-pressed') !== 'true') b.click(); await sleep(1500); return document.querySelector('main header button[aria-pressed]').getAttribute('aria-pressed') + ' ' + document.querySelector('main h1')?.textContent.trim() };
'v141 helpers ready'`
const v141 = [
  { size: [1440, 900] },
  { wait: 12000 },
  ev(V141),
  run(
    `const d = await window.api.leagues.downloads(); const views = {}; for (const l of ['nba', 'wnba', 'ncaam', 'ncaaw']) views[l] = (await window.api.stats.views(l)).map((v) => v.name); const st = {}; for (const l of ['nba', 'wnba', 'ncaam', 'ncaaw']) { const s = await window.api.stats.status(l); st[l] = { available: s.available, paused: s.paused, busy: s.busy } } return { version: await window.api.app?.version?.(), views, status: st, theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light' }`
  ),
  run(
    `for (let i = 0; i < 3 && !document.documentElement.classList.contains('dark'); i++) { document.querySelector('button[aria-label="Switch theme"]').click(); await sleep(800) } return { dark: document.documentElement.classList.contains('dark'), stored: localStorage.getItem('metis.theme') }`
  ),
  run(
    `await pick('NBA'); await fullBoard(0); const dropped = await dropView('Gate 40 columns'); const f = await forty(); await saveView('Gate 40 columns'); const v = (await window.api.stats.views('nba')).find((x) => x.name === 'Gate 40 columns'); return { dropped, ...f, saved: !!v, columns: v?.board.columns?.length, hasMin: v?.board.columns?.includes('min'), entity: v?.board.entity, tab: v?.board.tab }`
  ),
  { shot: 'v141-nba-forty' },
  run(
    `await pick('NCAA Women'); await fullBoard(-1); await dropView('Gate NCAAW teams'); await saveView('Gate NCAAW teams'); const v = (await window.api.stats.views('ncaaw')).find((x) => x.name === 'Gate NCAAW teams'); return { saved: !!v, entity: v?.board.entity, tab: v?.board.tab, columns: v?.board.columns?.length }`
  ),
  { shot: 'v141-ncaaw-view' },
  run(
    `await pick('NBA'); await nav('Players'); const a = await star(); await nav('Teams'); const b = await star(); await pick('WNBA'); await nav('Players'); const c = await star(); await nav('Teams'); const d = await star(); return [a, b, c, d]`
  ),
  run(
    `const f = await window.api.favourites.all(); return Object.fromEntries(Object.entries(f).map(([l, x]) => [l, x.map((y) => y.kind + ':' + y.name)]))`
  ),
  { shot: 'v141-done' },
  run(
    `return { errors: (await window.api.dev.recentErrors()).map((e) => e.message.slice(0, 200)), dark: document.documentElement.classList.contains('dark') }`
  )
]
writeFileSync(join(out, 'stage19-v141-steps.json'), JSON.stringify(v141, null, 1) + '\n')

const views = (s) => s.filter((x) => x.shot).length
console.log(
  LEAGUES.map(([l, n]) => `${l} ${views(leagueSteps(l, n))} views`).join(', '),
  `· dry ${views(leagueSteps('nba', 'NBA', { dry: true }))}`
)
