import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { staffKey, staffStyles } from '../src/staff-styles.ts'
import { thumbnails } from './demo-faces.mjs'

const faces = await thumbnails(process.env.HR_FACE_DIR)
let input = ''
for await (const part of process.stdin.setEncoding('utf8')) input += part
const rows = JSON.parse(input)
const styles = staffStyles(rows, faces)
assert.equal(Object.keys(styles).length, 1532)
const demo = await readFile(join(process.env.HR_FACE_PACKAGE, 'dist/client.js'), 'utf8')
const normal = await readFile('dist/client.js', 'utf8')
for (const src of Object.values(faces)) assert.ok(demo.includes(src) && !normal.includes(src))
const mapping = text => JSON.parse(text.match(/var define_HR_STYLES_default = (\{[^\n]*?\});/)?.[1] ?? 'null')
assert.ok(JSON.stringify(mapping(demo)) === JSON.stringify(styles))
assert.deepEqual(mapping(normal), {})
const output = await build({
  entryPoints: ['src/Illustration.tsx'], bundle:true, write:false, format:'cjs',
  platform:'node', external:['react','react/jsx-runtime'], jsx:'automatic',
})
const mod = {exports:{}}
new Function('module','require',output.outputFiles[0].text)(mod,createRequire(import.meta.url))
const vectors = Object.values(styles).map(index => renderToStaticMarkup(createElement(mod.exports.Illustration,{index})))
const groups = [0, 0]
const photos = [0, 0]
for (const [id, group] of rows) {
  assert.equal(styles[staffKey(id)], group)
  if (Object.hasOwn(faces, id)) photos[group]++
  else groups[group]++
}
assert.deepEqual(groups, [899, 627])
assert.deepEqual(photos, [1, 5])
assert.equal(new Set(vectors).size, 2)
const browser = await chromium.launch({channel:'msedge',args:['--disable-background-networking']})
try {
  const page = await browser.newPage({offline:true})
  const count = await page.evaluate(async shapes => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 26
    const ctx = canvas.getContext('2d')
    const drawn = new Set()
    const image = new Image()
    for (const shape of shapes) {
      const svg = shape.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replaceAll('="100%"','="26"')
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      await image.decode()
      ctx.clearRect(0,0,26,26)
      ctx.save()
      ctx.beginPath()
      ctx.arc(13,13,13,0,2*Math.PI)
      ctx.clip()
      ctx.drawImage(image,0,0,26,26)
      ctx.restore()
      drawn.add(canvas.toDataURL())
    }
    return drawn.size
  }, [...new Set(vectors)])
  assert.equal(count, 2)
  console.log('PASS 899 male and 627 female placeholders, 2 distinct icons at 26px, 6 JPGs, ordinary build isolated')
} finally {
  await browser.close()
}
