import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { compile } from 'tailwindcss'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { guideIds } from '../src/methods.ts'
import { readGuide } from '../src/bridge.mjs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
// Recalculate against the local fixed roster before shipping either preview.
if (existsSync('data/engine/hr-data.duckdb')) {
  const python=process.env.ZHIXUN_HR_PYTHON || (process.platform==='win32'?'data/python/Scripts/python.exe':'python3')
  execFileSync(python,['-B','-X','utf8','scripts/personnel-rollup.py'],{windowsHide:true,stdio:'inherit'})
}
const demo = process.argv[2] === '--demo-faces'
  ? await (await import('./demo-faces.mjs')).prepareFaces(process.argv[3], process.argv[4])
  : undefined
const dist = demo?.dist ?? 'dist'
// No preflight or global utility classes in the shared host document.
const utilities = await compile('@tailwind utilities;')
const tokens = (await readFile('src/ui.tsx', 'utf8')).split(/[\s'"]+/)
const scopedUtilities = utilities.build(tokens).replace(/^\./gm, '.zx-hr [data-slot].')
const { name } = JSON.parse(await readFile('package.json', 'utf8'))
const fileReader = (await Promise.all(
  ['profile_metrics.py', 'roster_cases.py', 'portrait_source.py', 'profile_queries.py', 'standard_semantics.py', 'standard_catalog.py', 'profile_store.py', 'tag_workflow.py', 'field_rules.py', 'portrait_v2.py', 'read_profile.py'].map((file) =>
    readFile(new URL('../runtime/' + file, import.meta.url), 'utf8'),
  ),
)).join('\n').replaceAll('\r\n', '\n')
const digests = Object.fromEntries(
  await Promise.all(
    guideIds.map(async (id) => [
      id,
      createHash('sha256')
        .update(await readGuide(id))
        .digest('hex'),
    ]),
  ),
)
await build({
  entryPoints: ['src/index.ts'],
  outfile: join(dist, 'index.js'),
  format: 'esm',
  platform: 'node',
  bundle: true,
  define: {
    __HR_GUIDES__: JSON.stringify(digests),
    __HR_FILE_READER__: JSON.stringify(fileReader),
  },
  target: 'node24',
})
await build({
  entryPoints: ['src/client.tsx'],
  outfile: join(dist, 'client.js'),
  define: { __HR_UTILITIES__: JSON.stringify(scopedUtilities), __HR_DEMO_FACES__: JSON.stringify(demo?.faces ?? {}), __HR_STYLES__: JSON.stringify(demo?.styles ?? {}) },
  bundle: true,
  platform: 'browser',
  format: 'cjs',
  jsx: 'automatic',
  target: 'chrome86',
  external: ['react', 'react/jsx-runtime'],
  loader: { '.css': 'text', '.png': 'dataurl' },
  banner: {
    js:
      'window.__ModuleLoader__.load({id:' +
      JSON.stringify(name) +
      ',factory:(require)=>{var module={exports:{}};var exports=module.exports;',
  },
  footer: { js: 'return module.exports;}});' },
})
