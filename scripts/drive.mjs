// Runs the built app on a scratch profile with remote debugging, follows a list of steps over the
// DevTools protocol and saves screenshots. Build first; in WSL set ELECTRON_DISABLE_SANDBOX=1.
// example: node scripts/drive.mjs /tmp/metis-profile scripts/smoke-steps.json /tmp/metis-shots
// usage: node drive.mjs <profile dir> <steps.json> <shots dir>
// steps: {size:[w,h]} {wait:ms} {click:"text or selector"} {press:"text or selector"} (a real
//        mouse click) {hover:"exact text"} {type:"text"}
//        {select:["select or team chooser title", "value"]} {eval:"js"} {shot:"name"}
//        {media:[{name:"prefers-reduced-motion", value:"reduce"}]} emulates the system's settings
//        {newDocument:"js"} runs the script at the start of every page loaded after it; {reload:true}
//        {key:[code, key, keyCode, modifiers, text]} {drag:[x1, y1, x2, y2]}
// check: node drive.mjs --check <steps.json>... reads the files and names every step the drive does
// not have, without starting the app; it exits 1 if there is one.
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
  'shot'
])

/** The steps of a file the drive does not have, as "step 3: {press}"; empty when it can run. */
function unknownSteps(file) {
  const steps = JSON.parse(readFileSync(file, 'utf8'))
  if (!Array.isArray(steps)) return ['the file is not a list of steps']
  return steps.flatMap((s, i) => {
    if (s === null || typeof s !== 'object' || Array.isArray(s))
      return [`step ${i + 1}: not a step (${JSON.stringify(s)})`]
    const bad = Object.keys(s).filter((k) => !STEPS.has(k))
    return bad.length ? [`step ${i + 1}: {${bad.join(', ')}}`] : []
  })
}

if (process.argv[2] === '--check') {
  let failed = false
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
    console.log(`[page ${stamp()}] console.${p.type}: ${text.slice(0, 500)}`)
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
const find = (what) => `(() => {
  const want = ${JSON.stringify(what)}
  let el = null
  try { el = document.querySelector(want) } catch {}
  const named = (sel) => [...document.querySelectorAll(sel)].find((e) => e.textContent.trim() === want)
  // Controls first: a wrapper whose only text is its button's would match too.
  return el ?? named('button,[role=tab]') ?? named('th,label,span,div')
})()`

for (const s of JSON.parse(readFileSync(stepsFile, 'utf8'))) {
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
  if (s.click)
    console.log(
      s.click,
      await evaluate(
        `(() => { const el = ${find(s.click)}; if (!el) return 'NOT FOUND'; el.click(); return 'clicked' })()`
      )
    )
  if (s.hover) {
    const at = await evaluate(
      `(() => { const el = ${find(s.hover)}; if (!el) return null; const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`
    )
    if (!at) console.log(s.hover, 'NOT FOUND')
    else
      for (const dx of [-3, 0])
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0] + dx, y: at[1] })
  }
  // {press:"text or selector"}: a real click at the element's centre, moved to, pressed and released
  // through the input pipeline, so hover cards, pointer handlers and focus see what a hand does.
  // `click` calls the element's click() and skips all of that.
  if (s.press) {
    const at = await evaluate(
      `(() => { const el = ${find(s.press)}; if (!el) return null; el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`
    )
    if (!at) console.log(s.press, 'NOT FOUND')
    else {
      const [x, y] = at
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
  // {key:["KeyN", "N", 78, modifiers, text]} modifiers: alt 1, ctrl 2, meta 4, shift 8. With text
  // ("\r" for Enter) the key types it, which is what activates a focused button.
  if (s.key) {
    const [code, key, vk, modifiers, text] = s.key
    // Held 40 ms, as a hand does: a radio group (Radix) chooses an option only while its arrow is down.
    for (const type of [text ? 'keyDown' : 'rawKeyDown', 'keyUp']) {
      if (type === 'keyUp') await sleep(40)
      await send('Input.dispatchKeyEvent', {
        type,
        code,
        key,
        windowsVirtualKeyCode: vk,
        modifiers,
        ...(text && type === 'keyDown' ? { text } : {})
      })
    }
  }
  // {drag:[x1,y1,x2,y2]}
  if (s.drag) {
    const [x1, y1, x2, y2] = s.drag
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
