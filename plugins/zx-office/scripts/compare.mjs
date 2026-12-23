import {wordSample} from './dev-paths.mjs'
import { spawn } from 'node:child_process'
import { constants } from 'node:fs'
import { mkdir, copyFile, writeFile, readFile, access } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { createRequire } from 'node:module'
import { once } from 'node:events'

const repo=process.env.ZX_OFFICE_REFERENCE
if(!repo)throw Error('对照实验需要通过 ZX_OFFICE_REFERENCE 指定外部原版目录')
const profile = resolve(import.meta.dirname,'../.evidence/reference-profile')
const doc = resolve(profile,'../原版对照.docx')
const app = join(repo,'apps/shell')
const electron = createRequire(join(repo,'package.json'))('electron')
await access(join(app,'out/main/index.js'))
await mkdir(profile,{recursive:true})
try {
  await copyFile(wordSample,doc,constants.COPYFILE_EXCL)
} catch (err) {
  if (err.code !== 'EEXIST') throw err
}
const file = join(profile,'app-settings.json')
const prefs = await readFile(file,'utf8').then(JSON.parse,err=>{
  if (err.code !== 'ENOENT') throw err
  return {}
})
await writeFile(file,JSON.stringify({...prefs,onboardingSeen:true,mcpEnabled:false,mcpBackground:false,autoUpdateCheck:false}))
const env = {...process.env,GENOFFICE_USER_DATA:profile,GENOFFICE_LANG:'zh-CN',GENOFFICE_NO_SPARE_VIEW:'1'}
delete env.ELECTRON_RUN_AS_NODE
const child = spawn(electron,[app,doc],{cwd:repo,env,stdio:'ignore',detached:true})
await once(child,'spawn')
child.unref()
