// Writes the drive steps for the player rail's filters and the Data panel's "Update now":
// node scripts/rail-filters-make-steps.mjs scripts
// One file, rail-filters-steps.json, for a profile holding the WNBA alone (a copy of a loaded file):
// it waits for the launch's own refresh to end, then drives the rail with a personal filter, a metric
// filter and both, a search under them, the chips and both themes, each list compared with the
// engine's answer to the same conditions; then the Data panel's button, sampled as it goes.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const out = process.argv[2]
const LEAGUE = 'wnba'
const NAME = 'WNBA'

const HELPERS = `
window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
window.until = async (fn, ms = 20000, every = 100) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(every) } return false };
window.nav = async (name) => { const b = [...document.querySelectorAll('nav button')].find((x) => x.textContent.trim() === name); if (!b) return 'NO NAV ' + name; b.click(); await sleep(2500); return 'nav ' + name };
window.trigger = () => document.querySelector('button[aria-label^="League: "]');
window.league = () => trigger()?.getAttribute('aria-label')?.replace('League: ', '') ?? null;
window.items = () => [...document.querySelectorAll('[role=menuitemradio]')];
window.switchTo = async (name) => { if (league() === name) return name; const t = trigger(); t.focus(); t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await until(() => items().length > 0, 3000); const item = items().find((x) => x.textContent.startsWith(name)); if (!item) return 'NO ITEM ' + name; item.click(); await until(() => league() === name, 5000); await sleep(3000); return league() };
window.rail = () => document.querySelector('aside[aria-label=Players]');
window.heading = () => document.querySelector('main h1')?.textContent ?? null;
window.rows = () => [...(rail()?.querySelectorAll('button') ?? [])].filter((b) => !b.closest('[role=group]') && b.className.includes('grid-cols-[24px_16px')).map((b) => { const s = b.querySelectorAll(':scope > span'); return { rank: s[0].textContent.trim(), name: s[2].querySelector('span').textContent.trim(), value: s[3].textContent.trim(), chip: s[3].className.split(' ').filter((c) => c.startsWith('bg-') || c.startsWith('text-')).join(' ') } });
window.groups = () => [...(rail()?.querySelectorAll('[role=group]') ?? [])].map((g) => g.getAttribute('aria-label'));
window.countLine = () => rail()?.querySelector(':scope > div:nth-child(2) span')?.textContent ?? null;
window.emptyLine = () => [...(rail()?.querySelectorAll('div.text-center') ?? [])].map((d) => d.textContent).join(' | ') || null;
window.chips = () => [...(rail()?.querySelectorAll('[data-chip]') ?? [])].map((c) => c.textContent);
window.filterNote = () => rail()?.querySelector('[data-filter-note]')?.textContent ?? null;
window.setInput = (el, text) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, text); el.dispatchEvent(new Event('input', { bubbles: true })) };
window.setSel = (el, value) => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, value); el.dispatchEvent(new Event('change', { bubbles: true })) };
window.typeIn = (text) => setInput(document.querySelector('input[aria-label="Search players"]'), text);
window.panel = () => document.querySelector('div[aria-label=Filters]');
window.openFilters = async () => { if (panel()) return true; rail().querySelector('button[title^="Filter the rows"]').click(); return until(() => panel(), 3000) };
window.closeFilters = async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await until(() => !panel(), 3000); await sleep(300) };
window.addFilter = async (id, op, value) => { if (!(await openFilters())) return 'NO PANEL'; const before = panel().querySelectorAll('[data-condition]').length; const item = panel().querySelector('button[data-filter-item="' + id + '"]'); if (!item) return 'NO ITEM ' + id; item.click(); await until(() => panel().querySelectorAll('[data-condition]').length > before, 3000); const c = [...panel().querySelectorAll('[data-condition="' + id + '"]')].at(-1); if (op) { setSel(c.querySelector('select'), op); await sleep(300) } const box = [...panel().querySelectorAll('[data-condition="' + id + '"]')].at(-1).querySelector('input'); setInput(box, String(value)); await sleep(2500); return { conditions: [...panel().querySelectorAll('[data-condition]')].map((x) => x.lastChild.textContent) } };
window.season = () => Number(document.querySelector('select[title=Season]')?.value);
window.engine = async (filters) => { const q = { entity: 'player', metrics: ['pts', 'min'], scope: { seasons: [season()], gameTypes: ['regular'] }, transform: 'perGame', sort: { metric: 'pts', dir: 'desc' }, limit: 1000, ...(filters ? { filters } : {}) }; const r = await window.api.stats.query('${LEAGUE}', q); const own = r.columns.find((c) => c.id === 'pts')?.ownQualifier === true; return { names: r.rows.filter((x) => (own ? x.values.pts : x.values.min)?.qualified === true).map((x) => x.name), filtered: r.filtered ?? null } };
window.same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
window.against = async (label, filters) => { const e = await engine(filters); const mine = rows().filter((r) => r.rank !== 'NQ'); const names = mine.map((r) => r.name); const numbered = mine.every((r, i) => r.rank === String(i + 1)); const shown = names.length; const ok = same(names, e.names.slice(0, shown)) && numbered && (shown === e.names.length || shown >= 25) && countLine().startsWith(e.names.length + ' PLAYERS'); return (ok ? 'OK ' : 'MISMATCH ') + label + ': rail ' + shown + ' listed, engine ' + e.names.length + ', numbered 1 to n ' + numbered + ', count line ' + JSON.stringify(countLine()) + ', left out ' + JSON.stringify(e.filtered) + ', first ' + JSON.stringify(names.slice(0, 3)) + (ok ? '' : ' engine first ' + JSON.stringify(e.names.slice(0, 3))) };
window.dataSection = (name) => document.querySelector('section[aria-label="' + name + '"]');
window.dataLine = (name) => dataSection(name)?.querySelector('p')?.textContent ?? null;
window.dataButton = (name, text) => [...(dataSection(name)?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim() === text);
window.fetched = async () => { const d = await window.api.stats.data('${LEAGUE}'); return d.families.filter((f) => f.fetchedAt).map((f) => f.fetchedAt).sort().at(-1) ?? null };
window.theme = (dark) => { document.documentElement.classList.toggle('dark', dark); return dark ? 'dark' : 'light' };
'helpers ready'`

const ev = (js) => ({ eval: js })
const shot = (name) => ({ shot: name })
const run = (js) => ev(`(async () => JSON.stringify(await (async () => { ${js} })()))()`)

const AGE = { attribute: 'age', op: 'atMost', value: 24 }
const REB = { metric: 'reb', op: 'atLeast', value: 6 }

const steps = [
  { size: [1500, 950] },
  { wait: 9000 },
  ev(HELPERS),
  // The launch's own refresh (an upgrade builds what the file lacks): wait for it to end.
  run(
    `const t0 = Date.now(); await sleep(20000); if ((await window.api.stats.status('${LEAGUE}')).paused) await window.api.stats.resume('${LEAGUE}'); await sleep(3000); await until(async () => { const s = await window.api.stats.status('${LEAGUE}'); return !s.busy && s.builtAt !== null }, 45 * 60000, 5000); const s = await window.api.stats.status('${LEAGUE}'); return { waitedMin: Math.round((Date.now() - t0) / 6000) / 10, busy: s.busy, builtAt: s.builtAt, through: s.through }`
  ),
  run(
    `return { league: await switchTo('${NAME}'), nav: await nav('Players'), heading: heading() }`
  ),
  run(
    `await until(() => rows().length > 0, 20000); return { season: season(), count: countLine() }`
  ),
  run(`return against('no filter', null)`),
  // The shade each player has in the whole rail, kept to compare under the filters.
  run(
    `window.whole = new Map((await (async () => { const all = []; for (;;) { const more = [...rail().querySelectorAll('button')].find((b) => b.textContent.startsWith('Show ')); if (!more) break; more.click(); await sleep(150) } return rows() })()).map((r) => [r.name, r.chip])); return { wholeRail: whole.size }`
  ),
  shot('rail-1-no-filter'),

  // A personal filter: 24 and under.
  run(`return addFilter('age', 'atMost', 24)`),
  shot('rail-2-age-panel'),
  run(`await closeFilters(); return { chips: chips(), note: filterNote(), groups: groups() }`),
  run(`return against('age at most 24', ${JSON.stringify([AGE])})`),
  run(
    `const mine = rows(); const off = mine.filter((r) => whole.has(r.name) && whole.get(r.name) !== r.chip).map((r) => r.name); return (off.length === 0 ? 'OK ' : 'MISMATCH ') + 'each filtered row shaded as in the whole rail: ' + mine.length + ' rows, ' + mine.filter((r) => whole.has(r.name)).length + ' compared, differing ' + JSON.stringify(off)`
  ),
  shot('rail-3-age'),

  // A metric filter on top, in the page's mode (per game).
  run(`return addFilter('reb', null, 6)`),
  run(`await closeFilters(); return { chips: chips(), note: filterNote() }`),
  run(
    `return against('age at most 24 and rebounds at least 6 a game', ${JSON.stringify([AGE, REB])})`
  ),
  shot('rail-4-age-and-rebounds'),

  // The keys in the panel stay the panel's: an arrow in a value's box does not move the selection.
  run(
    `const was = heading(); await openFilters(); const box = panel().querySelector('[data-condition] input'); box.focus(); for (let i = 0; i < 3; i++) { box.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); await sleep(200) } await sleep(1200); const now = heading(); await closeFilters(); return (was === now ? 'OK ' : 'MISMATCH ') + 'arrows in the panel leave the page on ' + JSON.stringify(now)`
  ),

  // A search under the filters: among the rows that pass, and nobody beyond them.
  run(
    `const passing = rows().filter((r) => r.rank !== 'NQ')[0]?.name; const outside = [...whole.keys()].find((n) => !rows().some((r) => r.name === n)); typeIn(passing.split(' ').at(-1)); await sleep(1500); const hit = { searched: passing, rows: rows().map((r) => r.name), groups: groups() }; typeIn(outside.split(' ').at(-1)); await sleep(1500); const miss = { searched: outside, rows: rows().map((r) => r.name), groups: groups(), empty: emptyLine() }; return { hit, miss }`
  ),
  shot('rail-5-search-outside-the-filters'),
  // The same search with the filters off reaches the player again.
  run(
    `const text = document.querySelector('input[aria-label="Search players"]').value; for (const b of [...rail().querySelectorAll('[data-chip] button')]) { rail().querySelector('[data-chip] button').click(); await sleep(400) } await sleep(1500); const r = { searched: text, chips: chips(), rows: rows().map((x) => x.name), groups: groups(), empty: emptyLine() }; typeIn(''); await sleep(1200); return r`
  ),
  run(`return against('filters removed', null)`),

  // A text attribute, picked from the values held, and the dark theme.
  run(
    `await openFilters(); panel().querySelector('button[data-filter-item="birthCountry"]').click(); await until(() => panel().querySelector('[data-value-picker] button'), 8000); await sleep(500); const picks = [...panel().querySelectorAll('[data-value-picker] button')].slice(1, 3); const chosen = picks.map((b) => b.querySelector('span:nth-child(2)').textContent); for (const b of picks) { b.click(); await sleep(300) } await sleep(2000); window.countries = chosen; return { chosen }`
  ),
  shot('rail-6-country-panel'),
  run(`await closeFilters(); return { chips: chips(), note: filterNote() }`),
  run(
    `return against('birth country any of two', [{ attribute: 'birthCountry', op: 'anyOf', value: window.countries }])`
  ),
  ev(`theme(true)`),
  { wait: 600 },
  shot('rail-7-country-dark'),
  run(`await openFilters(); await sleep(400); return 'open'`),
  shot('rail-8-panel-dark'),
  run(`await closeFilters(); return theme(false)`),

  // The filters stay while the Players screen is on show: another player opened from the rail.
  run(
    `const second = [...rail().querySelectorAll('button')].filter((b) => !b.closest('[role=group]') && b.className.includes('grid-cols-[24px_16px'))[1]; const name = rows()[1].name; second.click(); await until(() => (heading() ?? '').split(' ').join('') === name.split(' ').join(''), 20000); await sleep(1500); return { opened: name, heading: heading(), chips: chips(), count: countLine() }`
  ),
  run(
    `return against('kept with another player opened', [{ attribute: 'birthCountry', op: 'anyOf', value: window.countries }])`
  ),

  // The Data panel's "Update now".
  run(
    `document.querySelector('nav button[title="See what is loaded"]').click(); await until(() => dataSection('${NAME}'), 10000); await sleep(2500); return { line: dataLine('${NAME}'), update: !!dataButton('${NAME}', 'Update now'), all: !!dataButton('${NAME}', 'Update all') || [...document.querySelectorAll('main button')].some((b) => b.textContent.trim() === 'Update all'), fetched: await fetched(), status: await window.api.stats.status('${LEAGUE}') }`
  ),
  shot('data-1-before'),
  run(
    `const before = await fetched(); const seen = []; let last = null; const b = dataButton('${NAME}', 'Update now'); const t0 = Date.now(); b.click(); let shotAt = null; const sample = () => { const btn = dataButton('${NAME}', 'Update now'); const sig = JSON.stringify({ line: dataLine('${NAME}')?.split(' · ')[0], button: btn ? (btn.disabled ? 'held' : 'ready') : 'gone', pause: !!dataButton('${NAME}', 'Pause') }); if (sig !== last) { last = sig; seen.push({ ms: Date.now() - t0, ...JSON.parse(sig) }) } }; sample(); await sleep(50); sample(); const again = dataButton('${NAME}', 'Update now'); if (again && !again.disabled) seen.push({ ms: Date.now() - t0, note: 'button not held after the press' }); window.sampler = setInterval(sample, 100); window.seen = seen; window.fetchedBefore = before; return seen`
  ),
  { wait: 400 },
  shot('data-2-checking'),
  run(
    `await sleep(3000); const done = await until(async () => { const s = await window.api.stats.status('${LEAGUE}'); const btn = dataButton('${NAME}', 'Update now'); return !s.busy && btn && !btn.disabled }, 30 * 60000, 1000); await sleep(1500); clearInterval(window.sampler); const s = await window.api.stats.status('${LEAGUE}'); return { done, seen: window.seen, line: dataLine('${NAME}'), fetchedBefore: window.fetchedBefore, fetchedAfter: await fetched(), status: s }`
  ),
  shot('data-3-after'),
  // A paused league offers Resume, not Update now; resumed, the button is back.
  run(
    `await window.api.stats.pause('${LEAGUE}'); await sleep(2500); const paused = { line: dataLine('${NAME}')?.split(' · ')[0], update: !!dataButton('${NAME}', 'Update now'), resume: !!dataButton('${NAME}', 'Resume'), refused: await window.api.stats.refreshNow('${LEAGUE}') }; return paused`
  ),
  shot('data-4-paused'),
  run(
    `await window.api.stats.resume('${LEAGUE}'); await sleep(4000); return { line: dataLine('${NAME}')?.split(' · ')[0] }`
  )
]

writeFileSync(join(out, 'rail-filters-steps.json'), JSON.stringify(steps, null, 2) + '\n')
console.log(`rail-filters-steps.json: ${steps.length} steps`)
