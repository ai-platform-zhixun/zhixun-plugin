import {execFileSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import {mkdir,mkdtemp,readFile,writeFile,rm,copyFile,rename} from 'node:fs/promises'
import {kw,requireKw} from './dev-paths.mjs'
import {version} from './version.mjs'
import {buildClient} from './build-client.mjs'
const {build}=requireKw('esbuild')
const root=resolve(import.meta.dirname,'..')
const release=join(root,'release')
const runtime=join(root,'runtime/linux-x64',version)
const manifest=JSON.parse(await readFile(join(root,'package.json')))
const stage=JSON.parse(await readFile(join(runtime,'build-manifest.json')))
if(stage.plugin.version!==version||stage.engine.revision!==(await readFile(join(root,'runtime/native-brand-'+version+'/baseline.txt'),'utf8')).trim())throw Error('两端编辑器版本不同')
await mkdir(release,{recursive:true})
const temp=await mkdtemp(join(release,'web-'))
const pkg=join(temp,'package')
const common={absWorkingDir:root,bundle:true,nodePaths:[join(kw,'node_modules')],logLevel:'warning'}
try{
  await mkdir(join(pkg,'lib'),{recursive:true})
  await copyFile(join(root,'cordis.patch.yml'),join(pkg,'cordis.patch.yml'))
  await writeFile(join(pkg,'package.json'),JSON.stringify({
    name:manifest.name,version,description:manifest.description,type:'module',
    files:['lib','cordis.patch.yml'],exports:{'.':'./lib/index.js','./client':'./lib/client.js','./package.json':'./package.json'},
    engines:{dsh:'0.3.0-rc.2'},peerDependencies:{react:'18.3.1'},
    dsh:{bundle:manifest.dsh.bundle,client:{platform:'web',immediately:true,inject:['@deepseek-ai/dsh-client-ui-layout']}}
  },null,2))
  await copyFile(join(root,'src/web/host.mjs'),join(pkg,'lib/index.js'))
  await buildClient(join(pkg,'lib/client.js'),'web')
  const node={...common,platform:'node',format:'cjs',target:'node24'}
  await build({...node,entryPoints:['src/web/service.ts'],outfile:join(temp,'server.cjs'),
    define:{'import.meta.url':'moduleURL'},banner:{js:"const moduleURL=require('node:url').pathToFileURL(__filename).href;"},
    alias:{'@genoffice/project-store':join(kw,'packages/project-store/src/index.ts'),'@office/wire':join(kw,'apps/shell/src/web/serialize.ts')}})
  for(const file of ['open-source-review/SKILL.md','committee-minutes/SKILL.md',
    ...['gb-t-9704-2012','layout','examples'].map(name=>'committee-minutes/references/'+name+'.md')]){
    const dest=join(temp,'skills',file)
    await mkdir(resolve(dest,'..'),{recursive:true})
    await copyFile(join(root,'src/skills',file),dest)
  }
  const blanks=join(temp,'blanks.cjs')
  await build({...node,stdin:{resolveDir:kw,contents:`
    export {buildBlankDocx as docx} from './packages/docx-engine/src/blank.ts'
    export {createBlankPptx as pptx} from './packages/pptx-engine/src/blank.ts'
    export {blankXlsxBuffer as xlsx} from './packages/xlsx-gateway/src/gateway/csv-import-xlsx.ts'`},outfile:blanks})
  for(const [ext,make] of Object.entries(requireKw(blanks)))await writeFile(join(temp,'blank.'+ext),await make())
  const web='zx-office-'+version+'-web.tgz',linux='zx-office-engine-'+version+'-linux-x64.tar.gz'
  const archive=(file,args)=>execFileSync('tar',['-czf',join(temp,file),'-C',temp,...args],{windowsHide:true})
  archive(web,['package'])
  await copyFile(join(root,'src/web/launch.mjs'),join(temp,'launch.mjs'))
  archive(linux,['skills','launch.mjs','server.cjs','blank.docx','blank.xlsx','blank.pptx','-C',runtime,'build-manifest.json','engine'])
  await rename(join(temp,linux),join(release,linux))
  console.log(linux)
  await rename(join(temp,web),join(release,web))
  console.log(web)
}finally{await rm(temp,{recursive:true,force:true,maxRetries:4})}
