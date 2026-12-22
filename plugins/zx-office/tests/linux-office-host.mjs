import {materialProbe,slideProbe,sheetProbe} from './material-probe.mjs'
// Isolated DSH boundary for the actual installed Web plugin. This file is never packaged.
import {existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {sessionHost} from './session-host.mjs'
import {setTimeout as sleep} from 'node:timers/promises'

const {hooks,services}=sessionHost()
const preferred={provider:'offline',model:'alpha'}
services.agentDefaultModel={currentSelection:()=>preferred}
services.workspaceRegistry.create=async()=>({id:'finance'})
const {ModelController}=await import(pathToFileURL(process.argv[3]))
new ModelController(services)
services.llm={
  listProviders:()=>[{id:'offline',name:'本地测试'}],
  listModels:async()=>[{id:'alpha',name:'模型甲'},{id:'beta',name:'模型乙'}],
  resolveModelInfo:async()=>({}),
  resolveCallConfig:async()=>({}),
  async *stream({model,signal,system,messages,tools}){
    const text=messages.findLast(message=>message.role==='user')?.content.map(part=>part.text).join(' ')||''
    const tool=sheetProbe({system,messages,tools})??slideProbe({system,messages,tools})
    if(tool){yield* tool;return}
    const reply=materialProbe({system,messages,tools})
    if(reply){
      yield {type:'text-delta',index:0,text:reply}
      yield {type:'finish',reason:{kind:'stop'}}
      return
    }
    const probe=text.match(/OfficeWriteProbe-(docs|sheets|slides)(?:\[([^\]]+)\])?/)
    if(probe&&tools?.length&&messages.at(-1)?.role==='user'){
      const [name,args]={
        docs:['insert_content',{afterBlockIndex:0,html:'<p>OfficeToolWrite</p>'}],
        sheets:['propose_operations',{summary:'写入 C3',operations:[{op:'set_cell',sheetId:probe[2],address:'C3',value:79}]}],
        slides:['apply_ops',{ops:[{op:'setNotes',target:{slide:0},text:'OfficeToolWrite'}]}]
      }[probe[1]]
      if(!tools.some(tool=>tool.name===name)){
        console.log('missing requested tool',name,tools.map(tool=>tool.name).join(',').slice(0,230))
      }else{
        yield {type:'block-end',index:0,block:{type:'tool-call',name,id:crypto.randomUUID(),arguments:JSON.stringify(args)}}
        yield {type:'finish',reason:{kind:'tool-calls'}}
        return
      }
    }
    if(probe&&messages.at(-1)?.role==='tool')console.log('write receipt',probe[1],messages.at(-1).isError?'rejected':'accepted')
    if(system.startsWith('fixture-cancel'))await sleep(15000,null,{signal})
    yield {type:'text-delta',index:0,text:'OfficeResult-'+model}
    yield {type:'finish',reason:{kind:'stop'}}
  }
}
const live=process.argv[4]==='live'||process.argv[4]==='write'
const dispose=live?await (await import('./live-office.mjs')).useLiveModel(services,process.argv[4]):undefined
const registryModule=new URL('./registry.mjs',pathToFileURL(process.argv[3]))
const registry=!live&&existsSync(registryModule)?await (await import(registryModule.href)).testRegistry():undefined
if(registry){
  services.skills=registry.skills
  process.once('SIGUSR2',async()=>{await registry.remove();console.log('registry removed')})
}
process.env.ZX_OFFICE_LINUX_BUNDLE=process.cwd()
const {apply}=await import(pathToFileURL(process.argv[2]))
let stop
await apply({get:key=>services[key],on:(name,fn)=>{hooks[name]=fn},effect:fn=>{stop=fn()}},registry?.config)
if(!stop)throw Error('未注册宿主生命周期')
process.once('SIGTERM',async()=>{await stop();await registry?.close();await dispose?.();console.log('PASS Linux host disposal')})
