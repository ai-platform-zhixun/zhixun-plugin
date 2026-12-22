#!/usr/bin/env node
import {desktopPath} from "./dev-paths.mjs"
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {kw as defaultKw, upstream as defaultUpstream} from './dev-paths.mjs'
import {upstreamModulePaths} from './upstream.mjs'

export const INPUT_SCHEMA_VERSION=1

/** Fields a trusted T01 manifest pins. Working-tree digests and tool versions are evidence, not pins. */
export const PINNED_FIELDS=Object.freeze([
  'plugin.name',
  'plugin.version',
  'repositories.desktop.head',
  'repositories.server.head',
  'engine.kwRevision',
  'engine.upstreamRevision',
  'engine.patchBaseRevision',
  'engine.patches',
  'engine.upstreamModules',
  'win32.native',
  'win32.licenses',
  'artifact.sha256',
  'artifact.bytes',
])

const scriptRoot=fileURLToPath(new URL('..',import.meta.url))
const desktopRoot=desktopPath
const serverRoot=resolve(desktopRoot,'../zhixun-server')
const MAX_GIT_OUTPUT=256*1024*1024

function sha256(data){return createHash('sha256').update(data).digest('hex')}
function sha256File(path){return sha256(readFileSync(path))}
function fileEvidence(path){return existsSync(path)?{exists:true,bytes:statSync(path).size,sha256:sha256File(path)}:{exists:false}}

function gitResult(cwd,args,options={}){
  const result=spawnSync('git',['-C',cwd,...args],{encoding:options.encoding??'utf8',input:options.input,maxBuffer:MAX_GIT_OUTPUT,...(options.shell?{shell:true}:{})})
  if(result.error)throw result.error
  if(result.status!==0&&!options.allowFailure)throw Error(`git ${args.join(' ')} failed in ${cwd}: ${String(result.stderr).trim().slice(0,500)}`)
  return result
}

function gitOutput(cwd,args,options={}){return gitResult(cwd,args,options).stdout.toString(options.encoding==='buffer'?undefined:'utf8').trim()}

function workingTreeEvidence(cwd){
  const status=gitResult(cwd,['status','--porcelain=v1','-z','--untracked-files=all'],{encoding:'buffer'}).stdout
  const diff=gitResult(cwd,['diff','--binary','--no-ext-diff','HEAD'],{encoding:'buffer'}).stdout
  const entries=status.toString('utf8').split('\0').filter(Boolean)
  const untracked=entries.filter(entry=>entry.startsWith('?? ')).map(entry=>entry.slice(3)).sort()
  const digest=createHash('sha256').update('status\0').update(status).update('\0diff\0').update(diff)
  for(const path of untracked){
    const file=join(cwd,path)
    digest.update('\0untracked\0').update(path).update('\0')
    if(existsSync(file)&&statSync(file).isFile())digest.update(sha256File(file))
  }
  return {digest:digest.digest('hex'),entries:entries.length,untracked:untracked.length}
}

function repoEvidence(cwd){
  return {head:gitOutput(cwd,['rev-parse','HEAD']),workingTree:workingTreeEvidence(cwd)}
}

function patchId(cwd,sha){
  const diff=gitResult(cwd,['show','--format=','--binary',sha],{encoding:'buffer'}).stdout
  const output=gitResult(cwd,['patch-id','--stable'],{input:diff,encoding:'utf8'}).stdout.trim()
  const value=output.split(/\s+/)[0]
  if(!/^[0-9a-f]{40}$/.test(value))throw Error(`git patch-id gave no stable id for ${sha}`)
  return value
}

export function parsePeMachine(bytes){
  const buffer=Buffer.from(bytes)
  if(buffer.length<70||buffer.toString('ascii',0,2)!=='MZ')throw Error('Not a PE file: missing MZ header')
  const pe=buffer.readUInt32LE(0x3c)
  if(pe+24>buffer.length||buffer.toString('ascii',pe,pe+4)!=='PE\0\0')throw Error('Not a PE file: missing PE signature')
  switch(buffer.readUInt16LE(pe+4)){
    case 0x8664:return 'x64'
    case 0xaa64:return 'arm64'
    case 0x14c:return 'ia32'
    default:return `unknown:${buffer.readUInt16LE(pe+4).toString(16)}`
  }
}

function nativeEvidence(path,role,relativePath){
  if(!existsSync(path))return {role,relativePath,...fileEvidence(path),architecture:null}
  const bytes=readFileSync(path)
  return {role,relativePath,exists:true,bytes:bytes.length,sha256:sha256(bytes),architecture:parsePeMachine(bytes)}
}

function optionalVersion(command,args=[]){
  const run=process.platform==='win32'&&/\.(?:cmd|bat)$/i.test(command)
    ? spawnSync(process.env.ComSpec??'cmd.exe',['/d','/s','/c',[command,...args].join(' ')],{encoding:'utf8'})
    : spawnSync(command,args,{encoding:'utf8'})
  const result=run
  if(result.error||result.status!==0)return null
  return String(result.stdout).trim().split(/\r?\n/)[0]||null
}

function packageVersion(path){
  try{return JSON.parse(readFileSync(path,'utf8')).version??null}catch{return null}
}

function collectTools(){
  return {
    node:process.version,
    platform:process.platform,
    arch:process.arch,
    git:optionalVersion('git',['--version']),
    npm:optionalVersion(process.platform==='win32'?'npm.cmd':'npm',['--version']),
    pwsh:optionalVersion('pwsh',['-NoProfile','-Command','$PSVersionTable.PSVersion.ToString()']),
    rustc:optionalVersion('rustc',['--version']),
    cargo:optionalVersion('cargo',['--version']),
    electron:packageVersion(join(desktopRoot,'apps/desktop/node_modules/electron/package.json')),
  }
}

function collectCandidate(version){
  const root=join(desktopRoot,'apps/desktop/.desktop-build','zx-office-'+version)
  const manifestPath=join(root,'preview-plugins.json')
  let manifest=null
  if(existsSync(manifestPath)){
    try{
      const parsed=JSON.parse(readFileSync(manifestPath,'utf8'))
      const entry=Array.isArray(parsed.plugins)?parsed.plugins.find(item=>item.name==='zx-office'):undefined
      manifest={exists:true,...fileEvidence(manifestPath),edition:parsed.edition??null,officeVersion:entry?.version??null,artifact:entry?.artifact??null}
    }catch(error){
      manifest={exists:true,parseError:String(error)}
    }
  }else manifest={exists:false}
  const installerPath=join(root,'unsigned-artifacts','DCE SUPER HARNESS.exe')
  return {root,manifest,installer:fileEvidence(installerPath)}
}

function collectPilot(version){
  const path=join(desktopRoot,'apps/desktop/config/windows-packaging/pilot-preinstalled-plugins.json')
  try{
    const manifest=JSON.parse(readFileSync(path,'utf8'))
    const entry=manifest.plugins?.find(item=>item.name==='zx-office')
    return {exists:true,pinnedOfficeVersion:entry?.version??null,artifact:entry?.artifact??null,matchesWorkingVersion:entry?.version===version}
  }catch{
    return {exists:false}
  }
}

function moduleEvidence(root,list){
  return list.map(({path})=>{
    const full=join(root,path)
    return {path,...fileEvidence(full)}
  })
}

/**
 * Collect the read-only T01 input evidence. Paths are stored as repository-relative
 * labels; machine-local absolute roots never enter the report.
 */
export function collectOfficeInputs(roots={}){
  const plugin=roots.pluginRoot??scriptRoot
  const desktop=roots.desktopRoot??desktopRoot
  const server=roots.serverRoot??serverRoot
  const kw=roots.kwRoot??defaultKw
  const upstream=roots.upstreamRoot??defaultUpstream
  const knowwork=roots.knowworkRoot??resolve(defaultKw,'../KnowWork')
  const pkg=JSON.parse(readFileSync(join(plugin,'package.json'),'utf8'))
  const version=pkg.version
  const kwHead=gitOutput(kw,['rev-parse','HEAD'])
  const upstreamHead=gitOutput(upstream,['rev-parse','HEAD'])
  const patchBase=gitOutput(kw,['rev-parse','2a1735d^{commit}'])
  const patchCommits=gitOutput(kw,['rev-list','--reverse',`${patchBase}..${kwHead}`]).split(/\r?\n/).filter(Boolean)
  const patches=patchCommits.map(sha=>({sha,patchId:patchId(kw,sha),subject:gitOutput(kw,['show','-s','--format=%s',sha])}))
  const modulePaths=Object.values(upstreamModulePaths)
  const native=[
    nativeEvidence(join(plugin,'dist/engine/sheets/native/xlsx-engine/target/release/xlsx-sidecar.exe'),'xlsx-sidecar','dist/engine/sheets/native/xlsx-engine/target/release/xlsx-sidecar.exe'),
    nativeEvidence(join(plugin,'dist/engine/sheets/native/win-clipboard-helper/target/release/win-clipboard-helper.exe'),'win-clipboard-helper','dist/engine/sheets/native/win-clipboard-helper/target/release/win-clipboard-helper.exe'),
  ]
  const licensePaths=['dist/LICENSE','dist/NOTICE','dist/engine/LICENSE','dist/engine/NOTICE','dist/engine/LICENSE-UNICODE.txt']
  const artifactPath=join(plugin,'release','zx-office-'+version+'.tgz')
  return {
    schemaVersion:INPUT_SCHEMA_VERSION,
    kind:'zx-office-input-check',
    task:'T01',
    capturedAt:new Date().toISOString(),
    plugin:{name:pkg.name,version,manifestSha256:sha256File(join(plugin,'package.json'))},
    repositories:{desktop:repoEvidence(desktop),server:repoEvidence(server)},
    engine:{
      kwRevision:kwHead,
      upstreamRevision:upstreamHead,
      patchBaseRevision:patchBase,
      patches,
      upstreamModules:moduleEvidence(upstream,modulePaths.map(path=>({path}))),
      referenceHeads:{
        genofficeKw:{head:kwHead,dirty:workingTreeEvidence(kw).entries>0},
        genoffice:{head:upstreamHead,dirty:workingTreeEvidence(upstream).entries>0},
        knowwork:{head:gitOutput(knowwork,['rev-parse','HEAD']),dirty:workingTreeEvidence(knowwork).entries>0},
      },
    },
    win32:{native,licenses:licensePaths.map(relativePath=>({relativePath,...fileEvidence(join(plugin,relativePath))}))},
    artifact:{relativePath:'release/zx-office-'+version+'.tgz',...fileEvidence(artifactPath)},
    candidate:collectCandidate(version),
    pilot:collectPilot(version),
    tools:collectTools(),
  }
}

function valueAt(object,path){
  return path.split('.').reduce((value,key)=>value===undefined?undefined:value[key],object)
}

function leafDifferences(actual,expected,path,out){
  if(Array.isArray(actual)&&Array.isArray(expected)){
    if(actual.length!==expected.length)out.push(`${path}.length`)
    const length=Math.min(actual.length,expected.length)
    for(let index=0;index<length;index++)leafDifferences(actual[index],expected[index],`${path}[${index}]`,out)
    return out
  }
  if(actual&&expected&&typeof actual==='object'&&typeof expected==='object'){
    for(const key of new Set([...Object.keys(actual),...Object.keys(expected)]))leafDifferences(actual[key],expected[key],`${path}.${key}`,out)
    return out
  }
  if(Buffer.isBuffer(actual)||Buffer.isBuffer(expected)){
    if(!Buffer.isBuffer(actual)||!Buffer.isBuffer(expected)||!actual.equals(expected))out.push(path)
    return out
  }
  if(JSON.stringify(actual)!==JSON.stringify(expected))out.push(path)
  return out
}

/** Compare the fields that make up the trusted T01 baseline. Returns one entry per pinned field. */
export function comparePinnedInputs(actual,trusted){
  if(!trusted||trusted.schemaVersion!==INPUT_SCHEMA_VERSION)throw Error('Unsupported or missing trusted input manifest schema')
  const differences=[]
  for(const field of PINNED_FIELDS){
    const actualValue=valueAt(actual,field)
    const expectedValue=valueAt(trusted,field)
    if(JSON.stringify(actualValue)!==JSON.stringify(expectedValue)){
      const leaves=leafDifferences(actualValue,expectedValue,field,[])
      const detail=leaves.length?leaves.join(', '):field
      differences.push({field,message:`Input mismatch: ${detail}`,expected:expectedValue,actual:actualValue})
    }
  }
  return differences
}

/** Human-readable evidence report. It deliberately omits machine-local absolute paths. */
export function formatOfficeInputReport(report){
  const lines=[
    `plugin: ${report.plugin.name}@${report.plugin.version}`,
    `repositories.desktop: ${report.repositories.desktop.head} workingTree=${report.repositories.desktop.workingTree.digest} entries=${report.repositories.desktop.workingTree.entries}`,
    `repositories.server: ${report.repositories.server.head} workingTree=${report.repositories.server.workingTree.digest} entries=${report.repositories.server.workingTree.entries}`,
    `engine.${report.engine.kwRevision} upstream.${report.engine.upstreamRevision} patchBase.${report.engine.patchBaseRevision}`,
    `patches=${report.engine.patches.length}`,
    ...report.engine.patches.map(patch=>`  ${patch.sha} patch=${patch.patchId} ${patch.subject}`),
    `upstreamModules=${report.engine.upstreamModules.length}`,
    ...report.engine.upstreamModules.map(module=>`  ${module.sha256} ${module.path}`),
    `win32.native=${report.win32.native.length}`,
    ...report.win32.native.map(native=>`  role=${native.role} architecture=${native.architecture} bytes=${native.bytes} sha256=${native.sha256} ${native.relativePath}`),
    `win32.licenses=${report.win32.licenses.length}`,
    ...report.win32.licenses.map(license=>`  ${license.sha256} ${license.relativePath}`),
    `artifact.${report.artifact.sha256} bytes=${report.artifact.bytes} ${report.artifact.relativePath}`,
    `candidate.manifest.exists=${report.candidate.manifest.exists} candidate.installer.exists=${report.candidate.installer.exists}`,
    ...(report.candidate.manifest.exists?[`  candidate.officeVersion=${report.candidate.manifest.officeVersion} sha256=${report.candidate.manifest.sha256}`]:[]),
    ...(report.candidate.installer.exists?[`  candidate.installer.sha256=${report.candidate.installer.sha256} bytes=${report.candidate.installer.bytes}`]:[]),
    `pilot.pinnedOfficeVersion=${report.pilot.pinnedOfficeVersion} matchesWorkingVersion=${report.pilot.matchesWorkingVersion}`,
    `tools: node=${report.tools.node} git=${report.tools.git} npm=${report.tools.npm} electron=${report.tools.electron}`,
  ]
  return lines.join('\n')
}

/** Missing inputs do not prove a mismatch; they mean T01 or later work is still blocked. */
export function inputGaps(report){
  const gaps=[]
  if(!report.artifact.exists)gaps.push('artifact: release archive is missing')
  if(!report.candidate.manifest.exists)gaps.push('candidate.manifest: preview-plugins.json is missing')
  if(report.candidate.manifest.exists&&report.candidate.manifest.officeVersion!==report.plugin.version)gaps.push(`candidate.manifest.officeVersion=${report.candidate.manifest.officeVersion} != plugin ${report.plugin.version}`)
  if(!report.candidate.installer.exists)gaps.push('candidate.installer: installer exe is missing')
  for(const item of report.win32.native)if(!item.exists||item.architecture==='unknown:0'||String(item.architecture).startsWith('unknown:'))gaps.push(`win32.native: ${item.role} architecture is not a supported Windows binary`)
  for(const [name,value] of Object.entries(report.repositories))if(!value.head)gaps.push(`repositories.${name}.head is missing`)
  return gaps
}

function parseArgs(argv){
  const result={json:false,save:null,expect:null}
  for(let index=0;index<argv.length;index++){
    const item=argv[index]
    if(item==='--json')result.json=true
    else if(item==='--save')result.save=argv[++index]
    else if(item==='--expect')result.expect=argv[++index]
    else if(item==='--help'||item==='-h')result.help=true
    else throw Error(`Unknown argument: ${item}`)
  }
  return result
}

function main(){
  const options=parseArgs(process.argv.slice(2))
  if(options.help){
    console.log('Usage: node scripts/check-office-inputs.mjs [--json] [--save <local-report.json>] [--expect <local-trusted.json>]')
    return
  }
  const report=collectOfficeInputs()
  const gaps=inputGaps(report)
  let differences=[]
  if(options.expect){
    const trusted=JSON.parse(readFileSync(options.expect,'utf8'))
    differences=comparePinnedInputs(report,trusted)
  }
  if(options.save){
    mkdirSync(dirname(options.save),{recursive:true})
    writeFileSync(options.save,JSON.stringify(report,null,2)+'\n')
  }
  if(options.json){
    console.log(JSON.stringify({report,differences,gaps},null,2))
  }else{
    console.log(formatOfficeInputReport(report))
    if(differences.length)console.log(`\nMISMATCHES (${differences.length}):\n${differences.map(item=>`- ${item.message}`).join('\n')}`)
    else if(options.expect)console.log('\nTrusted manifest: MATCH')
    if(gaps.length)console.log(`\nGAPS (${gaps.length}):\n${gaps.map(item=>`- ${item}`).join('\n')}`)
    if(!options.expect)console.log('\nTrusted manifest: not supplied (use --expect <local-trusted.json> after recording one)')
  }
  process.exitCode=differences.length?1:gaps.length?2:0
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main()
