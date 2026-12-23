import {buildClient} from './build-client.mjs'
import {kw, requireKw as require} from './dev-paths.mjs'
import { join, resolve } from 'node:path'
import { mkdir, copyFile, cp, access, rm, lstat } from 'node:fs/promises'
import { version } from './version.mjs'
import { parseBuildTarget, resolveBuildLayout } from './build-target.mjs'
const root = resolve(import.meta.dirname,'..')
const buildTarget = parseBuildTarget(process.argv)
const buildLayout = resolveBuildLayout(buildTarget, { pluginRoot: root, version })
if (buildTarget === 'linux-x64') throw Error('Linux 构建入口由 T03 实现；T02 只验证独立目标路径')
const { build } = require('esbuild')
const common = { absWorkingDir:root, bundle:true, logLevel:'warning' }
await cp(join(root,'src/skills/open-source-review/SKILL.md'),join(root,'dist/skills/open-source-review/SKILL.md'))
// Previews are embedded in the client. Never package generic PNGs beside a local master.
await cp(join(root,'src/skills/committee-minutes'),join(root,'dist/skills/committee-minutes'),{
  recursive:true,filter:path=>!path.endsWith('.png')&&!path.endsWith('__pycache__')
})
await build({ ...common, entryPoints:['src/index.ts'], outfile:'dist/index.js', platform:'node', format:'esm',
  nodePaths:[join(kw,'node_modules')],minify:true,
  banner:{js:"import {createRequire as zxRequire} from 'node:module';const require=zxRequire(import.meta.url)"},
  target:'node24', define:{ OFFICE_VERSION: JSON.stringify(version) } })
if (!process.argv.includes('--host')) {
  await buildClient('dist/client.js','desktop')
  await mkdir(join(root,'release'),{ recursive:true })
  for(const file of ['LICENSE','NOTICE']) await copyFile(join(kw,file),join(root,'dist',file))
  const source=buildLayout.engineRoot
  await copyFile(join(source,'docs/committee-minutes.docx'),join(root,'dist/skills/committee-minutes/assets/template.docx'))
  const engine=join(root,'dist','engine')
  const assets=['LICENSE','NOTICE','LICENSE-UNICODE.txt','baseline.txt','ribbon-baseline.txt',
    'shell/package.json','shell/out/main','shell/out/preload','shell/out/renderer','shell/web-preloads',
    ...['docs','sheets','slides'].flatMap(app=>[app+'/out/renderer',app+'/out/preload']),
    'sheets/native/xlsx-engine/target/release/xlsx-sidecar.exe',
    'sheets/native/win-clipboard-helper/target/release/win-clipboard-helper.exe']
  for(const file of assets)await access(join(source,file))
  if((await lstat(engine).catch(()=>null))?.isSymbolicLink())throw Error('Unexpected engine link')
  await rm(engine,{recursive:true,force:true})
  for(const file of assets)await cp(join(source,file),join(engine,file),{recursive:true,
    filter:async path=>{
      if((await lstat(path)).isSymbolicLink())throw Error('Unexpected runtime link')
      return !path.endsWith('.map')
    }})
  await cp(join(root,'third-party/knowwork'),join(engine,'knowwork'),{recursive:true})
}
