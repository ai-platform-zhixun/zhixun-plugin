import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, realpath, rename, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { version } from './version.mjs'

const cwd = resolve(import.meta.dirname, '..')
const npm = process.env.npm_execpath
assert.ok(npm, 'Use npm.cmd run pack:offline')
const check = process.argv.includes('--check')
if (!check) execFileSync(process.execPath, ['scripts/build.mjs'], { cwd, stdio: 'inherit' })
const stage = await mkdtemp(join(cwd, 'release', 'verify-'))
try {
  const [pack] = JSON.parse(execFileSync(process.execPath,
    [npm, 'pack', '--offline', '--ignore-scripts', '--json', '--pack-destination', stage],
    { cwd, encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024 }))
  assert.equal(pack.filename, 'zx-office-' + version + '.tgz')
  const archive = join(stage, pack.filename)
  const bytes = await readFile(archive)
  assert.ok(bytes.length <= 64 * 1024 * 1024, 'Exceeds the plugin artifact size limit')
  assert.ok(pack.unpackedSize <= 128 * 1024 * 1024 && bytes.readUInt32LE(bytes.length - 4) <= 128 * 1024 * 1024,
    'Exceeds the expanded market archive limit')
  execFileSync('tar', ['-xzf', archive, '-C', stage], { windowsHide: true })
  const files = new Set(['package.json', 'cordis.patch.yml', 'README.md'])
  for (const file of await readdir(join(cwd, 'dist'), {recursive: true, withFileTypes: true})) {
    if (!file.isFile()) continue
    const path = join(file.parentPath, file.name).slice(cwd.length + 1).replaceAll('\\', '/')
    assert.ok(/^dist\/(?:LICENSE|NOTICE|client\.js|index\.js|engine\/.+|skills\/committee-minutes\/.+|skills\/open-source-review\/SKILL\.md)$/.test(path), 'Unexpected asset ' + path)
    files.add(path)
  }
  assert.deepEqual(new Set(pack.files.map(f => f.path)), files)
  for (const file of files) {
    const actual = await readFile(join(stage, 'package', file))
    assert.ok(actual.equals(await readFile(join(cwd, file))), file)
    if (file.endsWith('.js') || file.endsWith('.cjs')) {
      assert.ok(!actual.includes('KnowWork-research') && !actual.includes('AI_Project') && !actual.includes(cwd.replaceAll('\\','/')) && !actual.includes(cwd), 'Developer path in ' + file)
    }
  }
  const destination = join(cwd, 'release', pack.filename)
  if (check) assert.ok(bytes.equals(await readFile(destination)), 'Repacked bytes differ from the release')
  else await rename(archive, destination)
  console.log({ file: pack.filename, bytes: bytes.length, expanded: pack.unpackedSize, files: files.size,
    sha256: createHash('sha256').update(bytes).digest('hex') })
} finally {
  assert.equal(dirname(await realpath(stage)), await realpath(join(cwd, 'release')))
  await rm(stage, { recursive: true, force: true, maxRetries: 4 })
}
