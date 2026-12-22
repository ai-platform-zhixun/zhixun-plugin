import {desktopPath} from "./dev-paths.mjs"
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, realpath, rename, rm, readFile, writeFile } from 'node:fs/promises'
import { createRequire, stripTypeScriptTypes } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { version } from './version.mjs'

// Model a compatible host using only the desktop dependencies and a clean plugin extraction.
const root = resolve(import.meta.dirname, '..')
const host = resolve(desktopPath,'apps/desktop/package.json')
const requireHost = createRequire(host)
const electron = requireHost('electron')
const stage = await mkdtemp(join(tmpdir(), 'zx-office-portable-'))
const packaged = process.argv.includes('--packaged')
const executable = process.execPath
let service
try {
  execFileSync('tar', ['-xzf', join(process.env.ZX_OFFICE_TEST_ARCHIVES||join(root, 'release'), 'zx-office-' + version + '.tgz'), '-C', stage])
  let plugin = join(stage, 'package')
  if (packaged) {
    // A renamed executable switches Electron to packaged resolution. The fixture has
    // no development projects or pre-existing profile and uses the real launcher.
    const desktop = join(stage, 'desktop')
    const app = join(desktop, 'resources/app')
    const modules = join(app, 'dsh/node_modules')
    await cp(dirname(electron), desktop, { recursive:true, filter:path=>!path.endsWith('default_app.asar') })
    process.execPath = join(desktop, 'OfficeFixture.exe')
    await rename(join(desktop, 'electron.exe'), process.execPath)
    await mkdir(modules, {recursive:true})
    await writeFile(join(app,'package.json'), JSON.stringify({name:'zx-fixture',type:'module',main:'entry.js'}))
    const entry = await readFile(join(dirname(host),'src/desktop-entry.ts'),'utf8')
    await writeFile(join(app,'entry.js'), stripTypeScriptTypes(entry))
    const koffi = dirname(requireHost.resolve('koffi'))
    for (const pkg of ['koffi','@koromix/koffi-win32-x64']) {
      await cp(resolve(koffi,'..',pkg), join(modules,pkg), {recursive:true,dereference:true})
    }
    await rename(plugin, join(modules,'zx-office'))
    plugin = join(modules,'zx-office')
    process.env.DSH_OFFICE_ENGINE = '1'
  } else process.env.ZX_TEST_DESKTOP_MANIFEST = host
  const { OfficeService } = await import(pathToFileURL(join(plugin, 'dist/index.js')).href)
  const profile = join(stage, 'isolated profile')
  service = new OfficeService(profile, undefined, undefined, packaged ? undefined : electron)
  const url = new URL(await service.start('dsh-app://app'))
  const auth = await fetch(url, { redirect: 'manual' })
  assert.equal(auth.status, 302)
  const cookie = auth.headers.get('set-cookie').split(';')[0]
  await auth.body?.cancel()
  for (const name of ['docs', 'sheets', 'slides']) {
    const response = await fetch(new URL('/' + name + '/', url), {headers:{ cookie }, redirect:'manual'})
    assert.equal(response.status, 200, name)
    const html = await response.text()
    assert.match(html, /<script\b/i)
    const scripts = Array.from(html.matchAll(/<script[^>]*\bsrc="([^"]+)"/ig))
    assert.ok(scripts.length, name)
    for (const [, src] of scripts) {
      const asset = new URL(src, response.url)
      assert.equal(asset.origin, url.origin)
      const result = await fetch(asset, {headers:{ cookie }, redirect:'manual'})
      assert.equal(result.status, 200, name + ' script')
      await result.body?.cancel()
    }
  }
  const settings = JSON.parse(await readFile(join(profile, 'app-settings.json'), 'utf8'))
  assert.equal(settings.mcpEnabled, false)
  assert.equal(settings.mcpBackground, false)
  console.log('PASS clean package, desktop Electron, three editors, MCP disabled')
} finally {
  service?.close()
  process.execPath = executable
  assert.equal(dirname(await realpath(stage)), await realpath(tmpdir()))
  await rm(stage, { recursive:true, force:true, maxRetries:10, retryDelay:200 })
}
