import {kw, requireKw as require} from './dev-paths.mjs'
import {execFileSync} from 'node:child_process'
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
  await build({ ...common, entryPoints:['src/client.tsx'], outfile:'dist/client.js', platform:'browser', format:'cjs',
    target:'es2022', define:(await import('./minutes-pages.mjs')).minutesPages, jsx:'automatic', external:['react','react/jsx-runtime'], loader:{ '.css':'text', '.png':'dataurl' },
    banner:{ js:"window.__ModuleLoader__.load({ id:'zx-office', factory(require) {const module={exports:{}};const exports=module.exports;" },
    footer:{ js:'return module.exports; } });' } })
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
  const tools=resolve(kw,'../KnowWork')
  const base='runtime-host/plugins/dsh-host'
  const files=['LICENSE',base+'/skills/office-pptx/SKILL.md',
    ...['ooxml.py','soffice.py','validate.py'].map(file=>base+'/skills/resources/office/'+file)]
  execFileSync('git',['diff','--quiet','9a8cceff005c88200ad0ef8297cb158e8298e076','--',...files],{cwd:tools})
  await mkdir(join(engine,'knowwork'))
  for(const file of files)await copyFile(join(tools,file),join(engine,'knowwork',file.split('/').at(-1)))
}
