// Runs the built app on a scratch profile with remote debugging, follows a list of steps over the
// DevTools protocol and saves screenshots. Build first; in WSL set ELECTRON_DISABLE_SANDBOX=1.
// example: node scripts/drive.mjs /tmp/metis-profile scripts/smoke-steps.json /tmp/metis-shots
// usage: node drive.mjs <profile dir> <steps.json> <shots dir>
// steps: {size:[w,h]} {wait:ms} {click:"text or selector"} {press:"text or selector"} (a real
//        mouse click) {hover:"exact text"} {type:"text"}
//        {select:["select or team chooser title", "value"]} {eval:"js"} {shot:"name"}
//        {media:[{name:"prefers-reduced-motion", value:"reduce"}]} emulates the system's settings
//        {newDocument:"js"} runs the script at the start of every page loaded after it; {reload:true}
//        {key:[code, key, keyCode, modifiers, text]} {drag:[x1, y1, x2, y2, "selector"?]}
//        {jump:"text"} Ctrl+K, then the text typed once the box's input has the focus;
//        {jumpEnter:"text"} Enter in the box, once its input holds the text
// A click or a hover on nothing fails the run too, unless the step says {optional: true}, and then it
// is said and passed over.
// A press or a drag that finds nothing to act on fails the run (exit 1), naming the step: a press with
// no element, none of it in the window, or covered by another at the point pressed (named); a drag
// whose start point is off the page, or not on the element named. A key step fails only when it is
// malformed (no code or key) or the protocol refuses it: whether the page acted on a key is not
// checked, since a key with nothing focused is legitimate (Ctrl+K on the body). A drive that went on
// would report steps it never did. A jump step fails by name when the box's input never takes the
// focus, or holds other than what was typed: a key lost there would otherwise reach the page, or an
// Enter act on a box holding nothing.
// check: node drive.mjs --check <steps.json>... reads the files and names every step the drive does
// not have, and an `optional` beside neither click nor hover, where it would change nothing, without
// starting the app; it exits 1 if there is one, or if no file is given.
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

// Every step the loop below acts on. A step it did not know used to be skipped without a word, so a
// check written with one passed without having run: now the whole file is refused before the app starts.
const STEPS = new Set([
  'size',
  'media',
  'newDocument',
  'reload',
  'wait',
  'click',
  'hover',
  'press',
  'type',
  'key',
  'drag',
  'select',
  'eval',
  'shot',
  'jump',
  'jumpEnter',
  // Beside click or hover: a target that may be missing, said and passed over.
  'optional'
])

/** The steps of a file the drive does not have, as "step 3: {press}"; empty when it can run. */
function unknownSteps(file) {
  const steps = JSON.parse(readFileSync(file, 'utf8'))
  if (!Array.isArray(steps)) return ['the file is not a list of steps']
  return steps.flatMap((s, i) => {
    if (s === null || typeof s !== 'object' || Array.isArray(s))
      return [`step ${i + 1}: not a step (${JSON.stringify(s)})`]
    const bad = Object.keys(s).filter((k) => !STEPS.has(k))
    if (bad.length) return [`step ${i + 1}: {${bad.join(', ')}}`]
    // An optional press, key or wait would read as a step allowed to miss, which it is not.
    if ('optional' in s && !s.click && !s.hover)
      return [`step ${i + 1}: {optional} acts only beside click or hover`]
    return []
  })
}

if (process.argv[2] === '--check') {
  // No file is no check: it must not read as one passed.
  let failed = process.argv.length < 4
  if (failed) console.log('--check reads the step files given after it: none was given')
  for (const file of process.argv.slice(3)) {
    let bad
    try {
      bad = unknownSteps(file)
    } catch (err) {
      bad = [`unreadable: ${err.message}`]
    }
    if (bad.length) {
      failed = true
      console.log(`${file}: ${bad.join('; ')}`)
    }
  }
  process.exit(failed ? 1 : 0)
}

const [profile, stepsFile, shots] = process.argv.slice(2).map((p) => resolve(p))
{
  const bad = unknownSteps(stepsFile)
  if (bad.length) {
    console.log(`${stepsFile} names steps the drive does not have: ${bad.join('; ')}`)
    process.exit(1)
  }
}
const APP = resolve(process.env.APP ?? '.')
mkdirSync(shots, { recursive: true })
// Two sessions can drive an app at once, each on its own port (DRIVE_PORT).
const port = Number(process.env.DRIVE_PORT ?? 9333)
const args = [
  APP,
  `--user-data-dir=${profile}`,
  `--remote-debugging-port=${port}`,
  '--ozone-platform=x11'
]
const child = spawn(join(APP, 'node_modules/.bin/electron'), args, {
  stdio: ['ignore', 'pipe', 'pipe']
})
let log = ''
child.stdout.on('data', (d) => (log += d))
child.stderr.on('data', (d) => (log += d))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// The jump box's input, as the page reads it: whether it has the focus, and what it holds.
const BOX_INPUT = `(() => { const i = document.querySelector('[data-jump-box] input'); return i ? { focused: document.activeElement === i, value: i.value } : null })()`

/** Waits up to `ms` for the box's input to satisfy `ok`; the last reading, and the time taken. */
async function boxUntil(ok, ms) {
  const t0 = Date.now()
  let last = null
  while (Date.now() - t0 <= ms) {
    last = await evaluate(BOX_INPUT)
    if (last && ok(last)) return { last, after: Date.now() - t0 }
    await sleep(20)
  }
  return { last, after: -1 }
}

async function pressKey(code, key, vk, modifiers, text) {
  for (const type of [text ? 'keyDown' : 'rawKeyDown', 'keyUp']) {
    if (type === 'keyUp') await sleep(40)
    const r = await send('Input.dispatchKeyEvent', {
      type,
      code,
      key,
      windowsVirtualKeyCode: vk,
      modifiers,
      ...(text && type === 'keyDown' ? { text } : {})
    })
    if (r.error) await fail(`key ${key}: the protocol refused it (${r.error.message})`)
  }
}

async function jump(text) {
  await pressKey('KeyK', 'k', 75, 2)
  const open = await boxUntil((b) => b.focused, 3000)
  if (open.after < 0)
    await fail(
      `jump ${JSON.stringify(text)}: the box's input ${open.last ? 'never took the focus' : 'never appeared'}`
    )
  console.log(`jump: the input had the focus ${open.after} ms after Ctrl+K's release`)
  await send('Input.insertText', { text })
  const held = await boxUntil((b) => b.value === text, 1000)
  if (held.after < 0)
    await fail(
      `jump ${JSON.stringify(text)}: the box's input holds ${JSON.stringify(held.last?.value ?? null)}`
    )
}

async function jumpEnter(text) {
  const b = await evaluate(BOX_INPUT)
  if (!b) await fail(`jumpEnter ${JSON.stringify(text)}: no box open`)
  else if (!b.focused || b.value !== text)
    await fail(
      `jumpEnter ${JSON.stringify(text)}: the box's input ${b.focused ? '' : 'has not the focus and '}holds ${JSON.stringify(b.value)}`
    )
  await pressKey('Enter', 'Enter', 13, 0, String.fromCharCode(13))
}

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
if (!target) {
  console.log('the app did not start\n', log.slice(-2000))
  child.kill()
  process.exit(1)
}
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let finished = false
// The page went away mid-step (its renderer crashed, or the app quit): say so and keep the app's
// log, which the end of the steps would otherwise have written.
ws.addEventListener('close', async () => {
  if (finished) return
  console.log(`the page closed during a step at ${new Date().toISOString()}`)
  await sleep(1500)
  writeFileSync(join(shots, 'app.log'), log)
  child.kill('SIGTERM')
  process.exit(1)
})
let id = 0
const pending = new Map()
// What the page says as it goes, stamped, so a step that dies leaves its last words: errors and
// warnings in its console, uncaught exceptions, a crashed renderer.
const stamp = () => new Date().toISOString()
const pageEvent = (m) => {
  const p = m.params ?? {}
  if (m.method === 'Inspector.targetCrashed') console.log(`[page ${stamp()}] the renderer crashed`)
  if (m.method === 'Inspector.detached') console.log(`[page ${stamp()}] detached: ${p.reason}`)
  if (m.method === 'Runtime.exceptionThrown') {
    const d = p.exceptionDetails ?? {}
    console.log(`[page ${stamp()}] uncaught: ${d.exception?.description ?? d.text}`)
  }
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(p.type)) {
    const text = (p.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ')
    // Dev mode's line on why a page changed carries a stack: kept whole.
    const room = text.startsWith('[nav]') ? 3000 : 500
    console.log(`[page ${stamp()}] console.${p.type}: ${text.slice(0, room)}`)
  }
  // A console.trace: its frames, by function, where it was called.
  if (m.method === 'Runtime.consoleAPICalled' && p.type === 'trace') {
    const text = (p.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ')
    const frames = (p.stackTrace?.callFrames ?? []).map((f) => f.functionName || '(anonymous)')
    console.log(`[page ${stamp()}] console.trace: ${text} | ${frames.slice(0, 30).join(' < ')}`)
  }
  if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(p.entry?.level)) {
    console.log(`[page ${stamp()}] ${p.entry.level}: ${String(p.entry.text).slice(0, 500)}`)
  }
}
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m)
    pending.delete(m.id)
  } else if (m.method) pageEvent(m)
})
const send = (method, params = {}) =>
  new Promise((r) => {
    const n = ++id
    pending.set(n, r)
    ws.send(JSON.stringify({ id: n, method, params }))
  })
for (const domain of ['Runtime', 'Log', 'Inspector']) await send(`${domain}.enable`)
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  // By value, a thrown Error reads as `{}`: a step that fails has to say so.
  const thrown = r.result?.exceptionDetails
  if (thrown) return `THREW: ${thrown.exception?.description ?? thrown.text}`
  return r.result?.result?.value
}
let stepNo = 0
/** Stops the run: the step it failed on and why, the app's log kept, exit 1. */
const fail = async (why) => {
  finished = true
  console.log(`FAILED at step ${stepNo}: ${why}`)
  writeFileSync(join(shots, 'app.log'), log)
  ws.close()
  child.kill('SIGTERM')
  await sleep(1500)
  child.kill('SIGKILL')
  process.exit(1)
}
/** What is drawn at a point, as a short name: its tag, id or test data, and its first words. */
const describeAt = `(el) => !el ? 'nothing (the point is off the page)' : el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + [...el.attributes].filter((a) => a.name.startsWith('data-') || a.name === 'role' || a.name === 'aria-label').slice(0, 3).map((a) => '[' + a.name + '="' + a.value.slice(0, 30) + '"]').join('') + ' "' + (el.textContent ?? '').trim().slice(0, 40) + '"'`
const find = (what) => `(() => {
  const want = ${JSON.stringify(what)}
  let el = null
  try { el = document.querySelector(want) } catch {}
  const named = (sel) => [...document.querySelectorAll(sel)].find((e) => e.textContent.trim() === want)
  // Controls first: a wrapper whose only text is its button's would match too.
  return el ?? named('button,[role=tab]') ?? named('th,label,span,div')
})()`

for (const s of JSON.parse(readFileSync(stepsFile, 'utf8'))) {
  stepNo++
  if (s.size)
    await send('Emulation.setDeviceMetricsOverride', {
      width: s.size[0],
      height: s.size[1],
      deviceScaleFactor: 1,
      mobile: false
    })
  if (s.media) await send('Emulation.setEmulatedMedia', { features: s.media })
  if (s.newDocument) {
    await send('Page.enable', {})
    console.log(
      'newDocument',
      JSON.stringify(
        await send('Page.addScriptToEvaluateOnNewDocument', { source: s.newDocument })
      ).slice(0, 200)
    )
  }
  if (s.reload)
    console.log(
      'reload',
      JSON.stringify(await send('Page.reload', { ignoreCache: false })).slice(0, 200)
    )
  if (s.wait) await sleep(s.wait)
  if (s.click) {
    const done = await evaluate(
      `(() => { const el = ${find(s.click)}; if (!el) return 'NOT FOUND'; el.click(); return 'clicked' })()`
    )
    if (done !== 'clicked' && !s.optional) await fail(`click ${JSON.stringify(s.click)}: NOT FOUND`)
    console.log(s.click, done)
  }
  if (s.hover) {
    const at = await evaluate(
      `(() => { const el = ${find(s.hover)}; if (!el) return null; const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`
    )
    if (!at && !s.optional) await fail(`hover ${JSON.stringify(s.hover)}: NOT FOUND`)
    else if (!at) console.log(s.hover, 'NOT FOUND (optional)')
    else
      for (const dx of [-3, 0])
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0] + dx, y: at[1] })
  }
  // {press:"text or selector"}: a real click at the element's centre, moved to, pressed and released
  // through the input pipeline, so hover cards, pointer handlers and focus see what a hand does.
  // `click` calls the element's click() and skips all of that.
  // It is pressed at the centre of the part of it in the window (an element taller or wider than the
  // window keeps its own centre off screen), and only where it is what the pointer would hit: the
  // element itself or something inside it, not a card or a header drawn over it.
  if (s.press) {
    const at = await evaluate(
      `(() => { const el = ${find(s.press)}; if (!el) return null; el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); const l = Math.max(r.left, 0), t = Math.max(r.top, 0), rr = Math.min(r.right, innerWidth), b = Math.min(r.bottom, innerHeight); if (rr <= l || b <= t) return { off: true }; const x = (l + rr) / 2, y = (t + b) / 2; const top = document.elementFromPoint(x, y); return { x, y, hit: !!top && (top === el || el.contains(top)), top: (${describeAt})(top) } })()`
    )
    if (!at || typeof at !== 'object') await fail(`press ${JSON.stringify(s.press)}: NOT FOUND`)
    else if (at.off) await fail(`press ${JSON.stringify(s.press)}: none of it is in the window`)
    else if (!at.hit)
      await fail(`press ${JSON.stringify(s.press)}: covered at ${at.x}, ${at.y} by ${at.top}`)
    else {
      const { x, y } = at
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      for (const type of ['mousePressed', 'mouseReleased']) {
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
      console.log('pressed', s.press)
    }
  }
  if (s.type) await send('Input.insertText', { text: s.type })
  if (s.jump !== undefined) await jump(s.jump)
  if (s.jumpEnter !== undefined) await jumpEnter(s.jumpEnter)
  // {key:["KeyN", "N", 78, modifiers, text]} modifiers: alt 1, ctrl 2, meta 4, shift 8. With text
  // ("\r" for Enter) the key types it, which is what activates a focused button.
  if (s.key) {
    const [code, key, vk, modifiers, text] = s.key
    if (typeof code !== 'string' || typeof key !== 'string')
      await fail(`key ${JSON.stringify(s.key)}: not a key ([code, key, keyCode, modifiers, text])`)
    // Held 40 ms, as a hand does: a radio group (Radix) chooses an option only while its arrow is down.
    for (const type of [text ? 'keyDown' : 'rawKeyDown', 'keyUp']) {
      if (type === 'keyUp') await sleep(40)
      const r = await send('Input.dispatchKeyEvent', {
        type,
        code,
        key,
        windowsVirtualKeyCode: vk,
        modifiers,
        ...(text && type === 'keyDown' ? { text } : {})
      })
      if (r.error) await fail(`key ${key}: the protocol refused it (${r.error.message})`)
    }
  }
  // {drag:[x1,y1,x2,y2, "selector"?]}: from a point on the page, on the element named if one is.
  if (s.drag) {
    const [x1, y1, x2, y2, on] = s.drag
    const start = await evaluate(
      `(() => { const top = document.elementFromPoint(${Number(x1)}, ${Number(y1)}); const want = ${JSON.stringify(on ?? null)}; const el = want === null ? top : ${on ? find(on) : 'null'}; return { hit: !!top && !!el && (top === el || el.contains(top)), found: want === null || !!el, top: (${describeAt})(top) } })()`
    )
    if (!start || typeof start !== 'object' || !start.found)
      await fail(`drag from ${on ? JSON.stringify(on) : `${x1}, ${y1}`}: NOT FOUND`)
    else if (!start.hit)
      await fail(
        `drag from ${x1}, ${y1}: ${on ? `not on ${JSON.stringify(on)}, but on ` : 'on '}${start.top}`
      )
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1, y: y1 })
    await send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: x1,
      y: y1,
      button: 'left',
      buttons: 1,
      clickCount: 1
    })
    for (let i = 1; i <= 8; i++)
      await send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: x1 + ((x2 - x1) * i) / 8,
        y: y1 + ((y2 - y1) * i) / 8,
        button: 'left',
        buttons: 1
      })
    await send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: x2,
      y: y2,
      button: 'left',
      buttons: 0,
      clickCount: 1
    })
  }
  if (s.select)
    console.log(
      s.select.join(' = '),
      await evaluate(`(() => {
      const el = [...document.querySelectorAll('select')].find((x) => x.title === ${JSON.stringify(s.select[0])})
      if (!el) {
        // A team is picked from a chooser (T1705): open it and take the option of that value.
        const t = [...document.querySelectorAll('[data-team-chooser]')].find((x) => x.dataset.teamChooser === ${JSON.stringify(s.select[0])})
        if (!t) return 'NOT FOUND'
        t.click()
        return new Promise((done) => setTimeout(() => {
          const o = [...document.querySelectorAll('[role=option]')].find((x) => x.dataset.value === ${JSON.stringify(s.select[1])})
          ;(o ?? t).click()
          done(o ? 'set' : 'NO OPTION')
        }, 300))
      }
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(s.select[1])})
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return 'set'
    })()`)
    )
  if (s.eval) console.log('eval:', JSON.stringify(await evaluate(s.eval)))
  if (s.shot) {
    const r = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(shots, `${s.shot}.png`), Buffer.from(r.result.data, 'base64'))
    console.log('shot', s.shot)
  }
}
finished = true
ws.close()
child.kill('SIGTERM')
await sleep(1500)
child.kill('SIGKILL')
writeFileSync(join(shots, 'app.log'), log)
