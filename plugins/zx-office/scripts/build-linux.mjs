#!/usr/bin/env node
import {buildLinuxSheets,verifyPair,fileHash,xlsxBinary} from './xlsx-build.mjs'
import {linuxCheckpoints} from './linux-checkpoint.mjs'
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {chmod, cp, mkdir, readFile, rm, writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {dirname, join, resolve} from 'node:path'
import {assertLinuxHost, linuxSidecarArchitecture} from '../src/linux-runtime.ts'
import {buildTargetManifest, parseBuildTarget, resolveBuildLayout} from './build-target.mjs'
import {version} from './version.mjs'

function option(argv, name) {
  const prefix = name + '='
  for (let index = 0; index < argv.length; index++) {
    if (argv[index] === name) return argv[index + 1]
    if (argv[index].startsWith(prefix)) return argv[index].slice(prefix.length)
  }
  return undefined
}

async function main() {
  const argv = process.argv.slice(2)
  const target = parseBuildTarget(argv)
  if (target !== 'linux-x64') throw Error('build-linux.mjs only builds linux-x64')
  assertLinuxHost(process.platform, process.arch)
  const root = resolve(import.meta.dirname, '..')
  const layout = resolveBuildLayout('linux-x64', {pluginRoot: root, version, platform: process.platform, arch: process.arch})
  const sharedRoot = join(root, 'runtime', 'native-brand-' + version)
  if (!existsSync(join(sharedRoot, 'shell', 'out', 'main', 'index.js'))) {
    throw Error('Missing shared JS runtime runtime/native-brand-' + version)
  }
  const source=option(argv,'--xlsx-source')
  const windows=option(argv,'--xlsx-windows')
  if(source!==undefined||windows!==undefined){
    if(!source||windows!==fileHash(join(sharedRoot,xlsxBinary+'.exe')))throw Error('Windows 表格引擎与本次构建不匹配')
  }
  const sidecarPath = source?buildLinuxSheets(root,source):resolve(option(argv, '--sidecar') ?? process.env.ZX_OFFICE_LINUX_SIDECAR
    ?? join(homedir(), '.local', 'zhixun-build', 'xlsx-target', 'release', 'xlsx-sidecar'))
  const sidecarBytes = await readFile(sidecarPath).catch(error => {
    throw Error('Linux xlsx-sidecar not found; pass --sidecar or ZX_OFFICE_LINUX_SIDECAR: ' + String(error))
  })
  linuxSidecarArchitecture(sidecarBytes)
  const sidecarSha256 = createHash('sha256').update(sidecarBytes).digest('hex')

  await rm(layout.engineRoot, {recursive: true, force: true})
  await cp(sharedRoot, layout.engineRoot, {recursive: true, force: true, filter: path => !path.endsWith('.exe')})
  const sidecarDest = join(layout.engineRoot, 'sheets', 'native', 'xlsx-engine', 'target', 'release', 'xlsx-sidecar')
  await mkdir(dirname(sidecarDest), {recursive: true})
  await writeFile(sidecarDest, sidecarBytes, {mode: 0o755})
  await chmod(sidecarDest, 0o755)

  const mainFile = join(layout.engineRoot, 'shell', 'out', 'main', 'index.js')
  let mainCode = await readFile(mainFile, 'utf8')
  const windowsSidecar = 'path.join(APPS_ROOT, "sheets", "native", "xlsx-engine", "target", "release", "xlsx-sidecar.exe")'
  const linuxSidecar = 'path.join(APPS_ROOT, "sheets", "native", "xlsx-engine", "target", "release", "xlsx-sidecar")'
  if (!mainCode.includes(windowsSidecar)) throw Error('SIDECAR_BIN hook not found in the shared shell build')
  mainCode = mainCode.split(windowsSidecar).join(linuxSidecar)
  await writeFile(mainFile, linuxCheckpoints(mainCode))

  const engineRevision = (await readFile(join(sharedRoot, 'baseline.txt'), 'utf8')).trim()
  if (!/^[0-9a-f]{40}$/.test(engineRevision)) throw Error('baseline.txt does not name the pinned engine commit')
  const manifest = {
    ...buildTargetManifest({target, engineRevision, pluginVersion: version}),
    ...(source?{xlsxPair:verifyPair({source,windows,linux:sidecarSha256},windows,sidecarSha256,source)}:{}),
    sharedRuntime: 'runtime/native-brand-' + version,
    artifacts: [{path: 'engine/sheets/native/xlsx-engine/target/release/xlsx-sidecar', bytes: sidecarBytes.length, sha256: sidecarSha256}],
  }
  await writeFile(join(layout.stageRoot, 'build-manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  console.log(JSON.stringify({target, stageRoot: layout.stageRoot, engineRoot: layout.engineRoot, sidecarSha256, engineRevision}, null, 2))
}

await main()
