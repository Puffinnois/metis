// Builds the renderer's components as a library for the design sync: dist/index.js, dist/metis.css
// and a .d.ts tree. Run from the repository root: node .design-sync/kit/build.mjs
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const types = join(here, 'dist/types')

await build({ configFile: join(here, 'vite.config.mjs'), logLevel: 'warn' })

// Declarations. A type error does not stop the emit; the app's own typecheck is where errors fail.
const tsc = spawnSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', join(here, 'tsconfig.json')], {
  cwd: root,
  encoding: 'utf8'
})
if (tsc.stdout.trim()) console.error(tsc.stdout.trim())

// tsc leaves the `@/` and `@shared/` aliases in what it emits; nothing downstream knows them.
const ALIAS = { '@/': join(types, 'src/renderer/src'), '@shared/': join(types, 'src/shared') }
const SPEC = /(from\s+|import\(\s*|import\s+)(['"])(@\/|@shared\/)([^'"]+)\2/g
function rewrite(text, fromDir) {
  return text.replace(SPEC, (_m, lead, quote, alias, rest) => {
    let rel = relative(fromDir, join(ALIAS[alias], rest)).split('\\').join('/')
    if (!rel.startsWith('.')) rel = './' + rel
    return `${lead}${quote}${rel}${quote}`
  })
}
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p)
    else if (p.endsWith('.d.ts')) writeFileSync(p, rewrite(readFileSync(p, 'utf8'), dirname(p)))
  }
}
walk(types)

// The entry's declarations land under a dot folder (it mirrors the repository); give them a plain home.
const entry = readFileSync(join(here, 'index.ts'), 'utf8')
  .split('\n')
  .filter((line) => line.startsWith('export '))
  .join('\n')
mkdirSync(types, { recursive: true })
writeFileSync(join(types, 'index.d.ts'), rewrite(entry, types) + '\n')
console.error('kit built: ' + relative(root, join(here, 'dist')))
