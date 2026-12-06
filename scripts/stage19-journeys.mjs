// Walks the interface review's six journeys (D59; Plan, Stage 19, "The gate") in the built app and counts
// the steps each takes, by pointer and by keyboard alone, with real input through the DevTools protocol.
// usage: APP=<app dir> DRIVE_PORT=<port> node scripts/stage19-journeys.mjs <profile> <journeys.json> <out dir> [pointer|keyboard] [J1,J3]
// In WSL set ELECTRON_DISABLE_SANDBOX=1. The app is launched afresh for each journey and mode, so each
// starts from what the profile holds at launch.
//
// A journey file: { "J1": { "title": "...", "steps": [...] }, ... }. A step is one of:
//   {press: target}           pointer: one click at the target's centre. Keyboard: Tab or Shift+Tab, the
//                             shorter way, until the target has the focus (then arrows inside a tab list,
//                             radio group or menu), and Enter (Space for a checkbox, switch or radio).
//   {press: target, key: k}   keyboard: the shortcut k in place of the walk (one step); pointer as above.
//   {key: k}                  one key in both modes (Escape, Ctrl+K): k is "Escape", "ctrl+KeyK", "Enter".
//   {type: "text"}            the text typed: one step in both modes (a word is written at once).
//   {rest: target}            pointer only: the pointer moved onto the target and held (one step).
//                             Keyboard: skipped unless {key} is given beside it.
//   {pointer: [steps]} / {keyboard: [steps]}  steps for one mode only.
//   {until: "js", ms}         waits for the page (no step): the expression true.
//   {press: target, dry: true}  counted as above but not made.
//   {press: target, walkOnly: true}  keyboard: the walk alone, no Enter (to reach a roving Tab stop
//                             and move along it with arrows); pointer as a press.
//   {choose: [select, option]}  a native select: two presses by pointer; the walk and arrows by keyboard.
//   {probe: "js"}             prints the expression's value (no step), for writing a journey.
//   {done: "js"}              the journey's end: the expression (awaited) must be true, else it failed.
// A target is a CSS selector, or text: a control whose text or label is that text.
// Every journey prints its steps one by one and its count; a target not reached is a failure, not a count.
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const [profileArg, fileArg, outArg, onlyMode, onlyIds] = process.argv.slice(2)
const profile = resolve(profileArg)
const out = resolve(outArg)
mkdirSync(out, { recursive: true })
const journeys = JSON.parse(readFileSync(resolve(fileArg), 'utf8'))
const APP = resolve(process.env.APP ?? '.')
const port = Number(process.env.DRIVE_PORT ?? 9333)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const MAX_WALK = 160

const KEYS = {
  Tab: ['Tab', 9],
  Enter: ['Enter', 13, '\r'],
  Escape: ['Escape', 27],
  Space: [' ', 32, ' ', 'Space'],
  ArrowDown: ['ArrowDown', 40],
  ArrowUp: ['ArrowUp', 38],
  ArrowLeft: ['ArrowLeft', 37],
  ArrowRight: ['ArrowRight', 39],
  Home: ['Home', 36],
  End: ['End', 35],
  Backspace: ['Backspace', 8]
}
const MODS = { alt: 1, ctrl: 2, meta: 4, shift: 8 }

async function launch() {
  const child = spawn(
    join(APP, 'node_modules/.bin/electron'),
    [APP, `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, '--ozone-platform=x11'],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  )
  let log = ''
  child.stdout.on('data', (d) => (log += d))
  child.stderr.on('data', (d) => (log += d))
  let target
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(500)
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
      target = list.find((t) => t.type === 'page' && !t.url.startsWith('devtools'))
    } catch {
      // not listening yet
    }
  }
  if (!target) throw new Error('the app did not start\n' + log.slice(-1500))
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r) => ws.addEventListener('open', r))
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data)
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m)
      pending.delete(m.id)
    }
  })
  // A call that never answers is named instead of hanging the run.
  const send = (method, params = {}) =>
    new Promise((r, reject) => {
      const n = ++id
      const timer = setTimeout(() => reject(new Error(`no answer to ${method} in 60 s`)), 60000)
      pending.set(n, (m) => (clearTimeout(timer), r(m)))
      ws.send(JSON.stringify({ id: n, method, params }))
    })
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    })
    if (r.result?.exceptionDetails)
      throw new Error(
        r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text
      )
    return r.result?.result?.value
  }
  const close = async () => {
    ws.close()
    child.kill('SIGTERM')
    await sleep(1500)
    child.kill('SIGKILL')
    // node_modules/.bin/electron is a wrapper: the app it starts can outlive it, so it is ended by its profile.
    spawnSync('pkill', ['-f', `user-data-dir=${profile}`])
    await sleep(1000)
    return log
  }
  return { send, evaluate, close }
}

/** The page's helpers: finding a target, the tab order, where the focus is against a target. */
const PAGE = `(() => {
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' };
  window.__find = (target) => {
    // "selector@2": the second match, counted from 0.
    const nth = /@([0-9]+)$/.exec(target)
    const want = nth ? target.slice(0, nth.index) : target
    if (nth) return [...document.querySelectorAll(want)].filter(visible)[Number(nth[1])] ?? null
    // "~words": the innermost control whose text holds the words.
    if (want.startsWith('~')) return [...document.querySelectorAll('button,a,[role=tab],[role=option],[role=menuitem],[role=row]')].filter(visible).find((e) => e.textContent.includes(want.slice(1))) ?? null
    let el = null
    try { el = document.querySelector(want) } catch {}
    if (el && visible(el)) return el
    const named = (sel) => [...document.querySelectorAll(sel)].filter(visible).find((e) => e.textContent.trim() === want || e.getAttribute('aria-label') === want || e.getAttribute('title') === want)
    return named('button,a,[role=tab],[role=radio],[role=option],[role=menuitem],[role=menuitemradio],[role=checkbox],[role=switch],[role=row],input,select,summary') ?? named('label,th,span,div')
  };
  window.__tabbables = () => [...document.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]')].filter((e) => !e.disabled && e.tabIndex >= 0 && !e.closest('[inert],[aria-hidden="true"]') && visible(e));
  window.__on = (want) => { const t = __find(want); const a = document.activeElement; return !!t && !!a && a !== document.body && (a === t || t.contains(a) || a.contains(t) && a.tagName !== 'MAIN') };
  window.__group = (el) => el?.closest('[role=tablist],[role=radiogroup],[role=menu],[role=listbox],[role=grid],[role=toolbar]') ?? null;
  window.__plan = (want) => { const t = __find(want); if (!t) return null; const list = __tabbables(); const a = document.activeElement; let at = list.indexOf(a); if (at < 0) at = list.findIndex((e) => e.contains(a)); const g = __group(t); let to = list.indexOf(t); if (to < 0) to = list.findIndex((e) => t.contains(e) || e.contains(t)); if (to < 0 && g) to = list.findIndex((e) => g.contains(e)); if (to < 0) return { unreachable: true }; const n = list.length; const fwd = at < 0 ? to + 1 : (to - at + n) % n; const back = at < 0 ? n - to + 1 : (at - to + n) % n; return { fwd, back, n, kind: t.getAttribute('role') ?? t.type ?? t.tagName.toLowerCase() } };
  window.__arrow = (want) => { const t = __find(want); const g = __group(t); const a = document.activeElement; if (!g || !g.contains(a) || a === t || t.contains(a)) return null; const items = [...g.querySelectorAll('[role=tab],[role=radio],[role=menuitem],[role=menuitemradio],[role=option],[role=row]')].filter(visible); const i = items.findIndex((e) => e === a || e.contains(a)), j = items.findIndex((e) => e === t || e.contains(t)); if (i < 0 || j < 0) return null; const horizontal = g.getAttribute('aria-orientation') !== 'vertical' && /tablist|radiogroup|toolbar/.test(g.getAttribute('role')); return { n: Math.abs(j - i), key: j > i ? (horizontal ? 'ArrowRight' : 'ArrowDown') : (horizontal ? 'ArrowLeft' : 'ArrowUp') } };
  window.__centre = (want) => { const t = __find(want); if (!t) return null; t.scrollIntoView({ block: 'nearest' }); const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, role: t.getAttribute('role') ?? t.type ?? t.tagName.toLowerCase() } };
  return 'ok'
})()`

async function walkJourney(app, id, j, mode) {
  const { send, evaluate } = app
  const steps = []
  const count = (what) => steps.push(what)
  const key = async (name, mods = 0) => {
    const [k, vk, text, code] = KEYS[name] ?? [
      name.length === 1 ? name : name.replace(/^Key/, ''),
      0
    ]
    const keyCode = code ?? (name.startsWith('Key') ? name : k)
    const kk = name.startsWith('Key') ? name.slice(3).toLowerCase() : k
    for (const type of [text && !mods ? 'keyDown' : 'rawKeyDown', 'keyUp']) {
      if (type === 'keyUp') await sleep(40)
      await send('Input.dispatchKeyEvent', {
        type,
        code: keyCode,
        key: kk,
        windowsVirtualKeyCode: vk || kk.toUpperCase().charCodeAt(0),
        modifiers: mods,
        ...(text && !mods && type === 'keyDown' ? { text } : {})
      })
    }
    await sleep(120)
  }
  const shortcut = async (k) => {
    const parts = k.split('+')
    const mods = parts.slice(0, -1).reduce((m, p) => m | (MODS[p] ?? 0), 0)
    await key(parts.at(-1), mods)
    count(k)
  }
  const settle = () => sleep(600)
  const run = async (list) => {
    for (const s of list) {
      if (s.pointer) {
        if (mode === 'pointer') await run(s.pointer)
        continue
      }
      if (s.keyboard) {
        if (mode === 'keyboard') await run(s.keyboard)
        continue
      }
      if (s.probe) {
        await evaluate(PAGE)
        console.log('probe', JSON.stringify(await evaluate(s.probe)))
        continue
      }
      if (s.until) {
        const t0 = Date.now()
        while (Date.now() - t0 < (s.ms ?? 20000) && !(await evaluate(`!!(${s.until})`)))
          await sleep(100)
        continue
      }
      if (s.done) {
        await evaluate(PAGE)
        const ok = await evaluate(`(async () => !!(await (${s.done})))()`)
        if (!ok) throw new Error(`the end was not reached: ${s.done}`)
        continue
      }
      if (s.type) {
        await send('Input.insertText', { text: s.type })
        count(`type "${s.type}"`)
        await settle()
        continue
      }
      if (s.key && !s.press && !s.rest) {
        await shortcut(s.key)
        await settle()
        continue
      }
      await evaluate(PAGE)
      if (s.rest) {
        if (mode === 'keyboard') {
          if (s.key) await shortcut(s.key)
          continue
        }
        const at = await evaluate(`JSON.stringify(__centre(${JSON.stringify(s.rest)}))`)
        if (!at || at === 'null') throw new Error(`rest: not found ${s.rest}`)
        const { x, y } = JSON.parse(at)
        for (const dx of [-6, -3, 0])
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + dx, y })
        count(`rest on ${s.rest}`)
        await sleep(700)
        continue
      }
      if (s.choose) {
        // A native select: by pointer it opens and its option is picked (two presses); by keyboard the
        // walk reaches it and arrows move its value, each counted.
        const [sel, label] = s.choose
        const want = JSON.stringify(label)
        const at = JSON.parse(
          await evaluate(
            `JSON.stringify((() => { const e = __find(${JSON.stringify(sel)}); if (!e) return null; return { now: e.selectedIndex, to: [...e.options].findIndex((o) => o.textContent.trim() === ${want}) } })())`
          )
        )
        if (!at || at.to < 0) throw new Error(`choose: not found ${sel} ${label}`)
        if (mode === 'pointer') {
          await evaluate(
            `(() => { const e = __find(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(e, e.options[${at.to}].value); e.dispatchEvent(new Event('change', { bubbles: true })) })()`
          )
          count(`open ${sel}`)
          count(`pick ${label}`)
        } else {
          await run([{ press: sel, walkOnly: true }])
          const dir = at.to > at.now ? 'ArrowDown' : 'ArrowUp'
          for (let i = 0; i < Math.abs(at.to - at.now); i++) {
            await key(dir)
            count(dir)
            await sleep(150)
          }
        }
        await settle()
        continue
      }
      if (s.press) {
        if (mode === 'pointer') {
          const at = await evaluate(`JSON.stringify(__centre(${JSON.stringify(s.press)}))`)
          if (!at || at === 'null') throw new Error(`press: not found ${s.press}`)
          const { x, y } = JSON.parse(at)
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
          for (const type of s.dry ? [] : ['mousePressed', 'mouseReleased']) {
            if (type === 'mouseReleased') await sleep(60)
            await send('Input.dispatchMouseEvent', {
              type,
              x,
              y,
              button: 'left',
              buttons: type === 'mousePressed' ? 1 : 0,
              clickCount: 1
            })
          }
          count(`press ${s.press}`)
          await settle()
          continue
        }
        if (s.key) {
          await shortcut(s.key)
          await settle()
          continue
        }
        // The walk: the shorter way round the tab order, then arrows inside a group, each key checked.
        const plan = JSON.parse(
          await evaluate(`JSON.stringify(__plan(${JSON.stringify(s.press)}))`)
        )
        if (!plan) throw new Error(`press: not found ${s.press}`)
        if (plan.unreachable) throw new Error(`press: no tab stop reaches ${s.press}`)
        const back = plan.back < plan.fwd
        let n = 0
        // One arrow phase a press: arrows move within the group the focus has reached, and the page
        // is given time to draw what an arrow selects before the focus is read again.
        let arrowed = false
        while (!(await evaluate(`__on(${JSON.stringify(s.press)})`))) {
          const g = arrowed
            ? null
            : await evaluate(`JSON.stringify(__arrow(${JSON.stringify(s.press)}))`)
          if (g && g !== 'null') {
            arrowed = true
            const { n: k, key: dir } = JSON.parse(g)
            // An arrow counts only if it moved the focus: some groups (1.4.1's category tabs) take
            // no arrow keys and are walked by Tab instead.
            for (let i = 0; i < k; i++) {
              await evaluate(`window.__was = document.activeElement`)
              await key(dir)
              await sleep(300)
              await evaluate(PAGE)
              if (await evaluate(`document.activeElement === window.__was`)) break
              count(dir)
              if (await evaluate(`__on(${JSON.stringify(s.press)})`)) break
            }
            if (await evaluate(`__on(${JSON.stringify(s.press)})`)) break
          }
          if (++n > MAX_WALK) throw new Error(`press: ${MAX_WALK} tabs did not reach ${s.press}`)
          await key('Tab', back ? MODS.shift : 0)
          count(back ? 'Shift+Tab' : 'Tab')
          await evaluate(PAGE)
        }
        if (s.walkOnly) continue
        const kind = plan.kind
        const activate = /checkbox|switch|radio/.test(kind) ? 'Space' : 'Enter'
        // A dry press is counted and not made (J6 stops at Download; the load is measured apart).
        if (!s.dry) await key(activate)
        count(activate)
        await settle()
      }
    }
  }
  await run(j.steps)
  return steps
}

/** Steps written short: "Tab×6, Enter". */
const short = (steps) => {
  const parts = []
  for (const s of steps) {
    const last = parts.at(-1)
    if (last && last.s === s) last.n++
    else parts.push({ s, n: 1 })
  }
  return parts.map((p) => (p.n > 1 ? `${p.s}×${p.n}` : p.s)).join(', ')
}

const results = {}
const modes = onlyMode ? [onlyMode] : ['pointer', 'keyboard']
const ids = onlyIds ? onlyIds.split(',') : Object.keys(journeys)
for (const id of ids) {
  const j = journeys[id]
  for (const mode of modes) {
    const app = await launch()
    let steps = null
    let error = null
    try {
      await sleep(j.launchWait ?? 9000)
      await app.send('Emulation.setDeviceMetricsOverride', {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false
      })
      await sleep(500)
      steps = await walkJourney(app, id, j, mode)
    } catch (err) {
      error = String(err.message ?? err).slice(0, 400)
    }
    const shot = await app.send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(out, `${id}-${mode}.png`), Buffer.from(shot.result.data, 'base64'))
    const log = await app.close()
    writeFileSync(join(out, `${id}-${mode}.log`), log)
    results[`${id} ${mode}`] = error
      ? { error, after: steps }
      : { count: steps.length, steps: short(steps) }
    console.log(id, mode, JSON.stringify(results[`${id} ${mode}`]))
  }
}
writeFileSync(join(out, 'journeys.json'), JSON.stringify(results, null, 2) + '\n')
process.exit(0)
