import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { createRequire } from 'node:module'
import { staffStyles } from '../src/staff-styles.ts'

const require = createRequire(import.meta.url)
const demo = 'data:image/jpeg;base64,QUJD'
const actual = 'data:image/png;base64,RUZH'
async function renderer(faces, styles = {}) {
  const result = await build({
    entryPoints: ['src/Face.tsx'], bundle: true, platform: 'node', format: 'cjs',
    external: ['react', 'react/jsx-runtime'], write: false, jsx: 'automatic',
    define: { __HR_DEMO_FACES__: JSON.stringify(faces), __HR_STYLES__: JSON.stringify(styles) },
  })
  const mod = { exports: {} }
  new Function('module', 'require', result.outputFiles[0].text)(mod, require)
  return (code, photo) => renderToStaticMarkup(createElement(mod.exports.Face, { code, photo, name:'同名' }))
}
test('match exact staff codes only, even for identical names', async () => {
  const face = await renderer({ '007': demo })
  assert.ok(face('007').includes(demo))
  for (const id of [7, '7', '007 ', 'toString', null, undefined, '008']) {
    assert.doesNotMatch(face(id), /<img/)
    assert.match(face(id), />同</)
  }
  assert.ok(face('007', actual).includes(actual))
  assert.doesNotMatch(face('007', 'https://example.invalid/photo'), /https:/)
})
test('ordinary package keeps local photos and initials without any demo mapping', async () => {
  const face = await renderer({})
  assert.doesNotMatch(face('007'), /<img/)
  assert.ok(face('007', actual).includes(actual))
  assert.doesNotMatch(face('007', 'data:image/svg+xml;base64,QUJD'), /<img/)
})

test('staff without photos share exactly one icon per registered gender across the whole roster', async () => {
  const staff = Array.from({length:1532}, (_, i) => ['S'+i, Number(i%3===0)])
  staff[10][0] = '工号-010'
  const photos = Object.fromEntries(staff.slice(0,6).map(([id])=>[id, demo]))
  const styles = staffStyles(staff, photos)
  assert.deepEqual(styles, staffStyles(staff.slice().reverse(), photos))
  const render = await renderer(photos, styles)
  const svg = staff.slice(6).map(([id])=>render(id))
  assert.equal(new Set(svg).size, 2)
  assert.equal(render('S6'), render('S9'))
  assert.notEqual(render('S6'), render('S7'))
  assert.equal(render('S7'), render('工号-010'))
  assert.ok(svg.every(s => s.includes('<svg') && !s.includes('<img')))
  assert.ok(render('S1').includes(demo))
  assert.ok(render('S9', actual).includes(actual))
  assert.doesNotMatch(render('unknown'), /<svg|<img/)
  assert.throws(()=>staffStyles([...staff, staff[0]], photos))
  assert.throws(()=>staffStyles(staff, {missing:demo}))
  assert.throws(()=>staffStyles([['S6',null]], {}))
})
