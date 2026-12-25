import assert from 'node:assert/strict'
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { staffStyles } from '../src/staff-styles.ts'

// Explicit Windows demo only. Never read a directory from the panel or the employee service.
export async function thumbnails(folder) {
  const entries = await readdir(folder, { withFileTypes: true })
  assert.equal(entries.length, 6, 'Expected exactly six staff PNGs')
  assert.ok(entries.every(e => e.isFile() && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}\.png$/.test(e.name)), 'Invalid staff PNG')
  const browser = await chromium.launch({ channel: 'msedge', args: ['--disable-background-networking'] })
  try {
    const page = await browser.newPage({ offline: true })
    const faces = {}
    for (const entry of entries) {
      const image = await readFile(join(folder, entry.name))
      assert.ok(image.length <= 5 * 1024 * 1024 && image.subarray(0, 8).toString('hex') === '89504e470d0a1a0a')
      const width = image.readUInt32BE(16)
      assert.ok(width >= 192 && width <= 4096 && width === image.readUInt32BE(20))
      const src = await page.evaluate(async base64 => {
        const img = new Image()
        img.src = 'data:image/png;base64,' + base64
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 192
        const ctx = canvas.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, 0, 0, 192, 192)
        return canvas.toDataURL('image/jpeg', 0.91)
      }, image.toString('base64'))
      assert.ok(src.startsWith('data:image/jpeg;base64,') && src.length < 65536)
      faces[entry.name.slice(0, -4)] = src
    }
    assert.equal(new Set(Object.values(faces)).size, 6, 'Duplicate staff photo')
    return faces
  } finally {
    await browser.close()
  }
}

export async function prepareFaces(folder, output) {
  assert.ok(folder && output, 'Provide staff PNG directory and separate output root')
  const faces = await thumbnails(folder)
  assert.ok(!process.stdin.isTTY, 'Pipe the fixed demo roster as JSON on stdin')
  let input = ''
  for await (const part of process.stdin.setEncoding('utf8')) {
    input += part
    assert.ok(input.length < 200000, 'Roster too large')
  }
  const rows = JSON.parse(input)
  assert.ok(Array.isArray(rows) && rows.length === 1532, 'Expected the verified demo cohort')
  const styles = staffStyles(rows, faces)
  assert.equal(Object.keys(styles).length, 1532)
  const pkg = JSON.parse(await readFile('package.json', 'utf8'))
  const parent = resolve(output, 'plugins')
  await mkdir(parent, { recursive: true })
  const target = join(parent, pkg.name)
  await mkdir(target)
  pkg.version += '-portraits.5'
  await writeFile(join(target, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
  for (const part of pkg.files.filter(f => f !== 'dist')) await cp(part, join(target, part), { recursive: true })
  await mkdir(join(target, 'release'))
  return { faces, styles, dist: join(target, 'dist') }
}
