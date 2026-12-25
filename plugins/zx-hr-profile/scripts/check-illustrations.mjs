import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { staffStyles } from '../src/staff-styles.ts'
import { thumbnails } from './demo-faces.mjs'

const faces = await thumbnails(process.env.HR_FACE_DIR)
let input = ''
for await (const part of process.stdin.setEncoding('utf8')) input += part
const styles = staffStyles(JSON.parse(input), faces)
assert.equal(Object.keys(styles).length, 1526)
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
  }, vectors)
  assert.equal(count, 1526)
  console.log('PASS 1526 distinct round avatars at 26px, 6 exclusive JPGs, standard package has no photos')
} finally {
  await browser.close()
}
