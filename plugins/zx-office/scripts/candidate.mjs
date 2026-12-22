import {desktopFile,desktopPath} from "./dev-paths.mjs"
// Isolated candidate only. Start with the approved baseline and keep all release pins unchanged on disk.
const {createBasicOfficeManifest}=await import(desktopFile('apps/desktop/scripts/create-basic-office-manifest.mjs').href)
import {join,resolve} from 'node:path'
import {access,mkdir,readFile,writeFile,rm,mkdtemp} from 'node:fs/promises'
import {version} from './version.mjs'
import assert from 'node:assert/strict'
const plugins=resolve(desktopPath,'plugin-project')
const target=resolve(plugins,'../apps/desktop/.desktop-build/zx-office-'+version)
const json=async path=>JSON.parse(await readFile(path,'utf8'))
await mkdir(target,{recursive:true})
const stage=await mkdtemp(join(target,'selection-'))
try{
  const input=join(stage,'baseline.json')
  const output=join(stage,'approved.json')
  await writeFile(input,await readFile(join(plugins,'dsh-skills-manager-original/release/office-baseline/plugins.json')))
  await createBasicOfficeManifest(input,output)
  const base=await json(output)
  const entry=name=>base.plugins.find(item=>item.name===name)
  const pinned=await json(resolve(plugins,'../apps/desktop/config/windows-packaging/pilot-preinstalled-plugins.json'))
  assert.deepEqual(entry('zx-office'),pinned.plugins.find(p=>p.name==='zx-office'))
  Object.assign(entry('zx-office'),{version,artifact:'release/zx-office-'+version+'.tgz'})
  // The office home and drawer share the single-entry contract. Pair the
  // candidate with the local drawer version, leaving the release pins intact.
  const drawer=entry('dsh-worktable')
  const pkg=await json(join(plugins,drawer.directory,'01_content/package.json'))
  assert.equal(pkg.name,drawer.name)
  assert.match(pkg.version,/^\d+\.\d+\.\d+$/)
  Object.assign(drawer,{version:pkg.version,artifact:'release/'+drawer.name+'-'+pkg.version+'.tgz'})
  delete entry('@michengai/dsh-skills-manager').artifactOverride
  const add=async(name,files,dependencyArtifacts=[])=>{
    const {version}=await json(join(plugins,name,'package.json'))
    base.plugins.push({name,directory:name,version,artifact:'release/'+name+'-'+version+'.tgz',patch:'cordis.patch.yml',files,dependencyArtifacts})
  }
  await add('zx-code-workbench',['dist/client.js','dist/index.js','dist/typescript.cjs','dist/LICENSE.typescript.txt','dist/NOTICE.typescript.txt'])
  await add('zx-visual-workbench',['LICENSE','dist/index.js','dist/client.js','dist/spreadsheet.js','dist/assets/icon.svg'],['release/zx-visual-workbench-echarts-samples-1.0.0.tgz'])
  for(const p of base.plugins)for(const f of [p.artifactOverride??p.artifact,...p.dependencyArtifacts??[]])await access(join(plugins,p.directory,f))
  await writeFile(join(target,'preview-plugins.json'),JSON.stringify({...base,edition:'integrated-preview'},null,2)+'\n')
}finally{await rm(stage,{recursive:true,force:true})}
