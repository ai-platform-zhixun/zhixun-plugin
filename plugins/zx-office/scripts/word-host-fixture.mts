import {desktopFile} from "./dev-paths.mjs"
/** Offline composition of the real Word session endpoint, AgentLoop and editor. */
import { Context } from '@deepseek-ai/cordis'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import { mountAgentLoopTestDependencies } from '@deepseek-ai/dsh-agent-loop-testkit'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
const { MockAdapter, textResponse }=await import(desktopFile('packages/core/agent-loop/tests/mock-adapter.ts').href)
import { apply } from '../src/index.ts'
import { randomUUID } from 'node:crypto'
import { join,dirname } from 'node:path'
import { mkdir,writeFile,readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

export async function mountWordFixture(file:string,profile:string){
  const host=new Context()
  await mountAgentLoopTestDependencies(host)
  await host.plugin(AgentLoop,{agents:[]})
  const adapter=new MockAdapter([textResponse('请保留环比口径。')])
  host.effect(()=>host.llm.registerAdapter(['mock'],adapter))
  const agents=new Map()
  const titles=new Map()
  let preferred={provider:'mock',model:'mock'}
  const create=async({sessionId,workspaceId}:{sessionId:string;workspaceId?:string})=>{
    if(workspaceId!==undefined)assert.equal(workspaceId,'documents')
    agents.set(sessionId,await host.agentLoop.create(SessionId(sessionId),{...preferred}))
    return {sessionId}
  }
  const source=randomUUID()
  await create({sessionId:source})
  titles.set(source,'经营月报')
  const origin=agents.get(source)
  origin.followup(createUserMessage({source:{kind:'user'},content:[{type:'text',text:'生成经营月报'}]}))
  await origin.whenIdle()
  const agentIdle=async()=>{
    for(let i=0;i<100;i++){
      await origin.whenIdle()
      if(origin.session.deriveMessages().at(-1)?.content.at(-1)?.text==='已保存。')return
      await new Promise(resolve=>setTimeout(resolve,50))
    }
  }
  const project=join(profile,'projects')
  const log=join(project,'default/chats/legacy.jsonl')
  await mkdir(dirname(log),{recursive:true})
  const index=join(project,'index.json')
  const old=JSON.stringify({seq:1,role:'user',text:'只读旧记录'})+'\n'
  const mapping=JSON.stringify({projects:[],fileMap:{[file]:'default'},chatIdByPath:{[file]:'legacy'}})
  await writeFile(index,mapping)
  await writeFile(log,old)
  let route:(request:Request)=>Promise<Response>
  let dispose:()=>Promise<void>
  const services={
    llm:host.llm,
    connection:{fetch:{register(input:{fetch:(request:Request)=>Promise<Response>}){
      route=input.fetch
      return async()=>{}
    }}},
    sessionQuery:{readEvent:async()=>({target:{type:'deliverables/presented',data:{files:[{path:'contract.docx'}]}},session:{cwd:dirname(file)}})},
    workspaceFiles:{stat:async()=>({absolutePath:file})},
    workspaceRegistry:{
      defaultWorkspaceId:'a',archivedSessionIds:[],
      create:async (path:string,title:string)=>{
        assert.equal(path,join(dirname(profile),'workspace'))
        assert.equal(title,'文档工作区')
        return {id:'documents'}
      },
      resolveByPath:async()=>({id:'documents'}),
      get:(id:string)=>id==='a'?{sessionIds:[source]}:id==='documents'
        ?{sessionIds:[...agents.keys()].filter(key=>key!==source)}:undefined
    },
    sessions:{flush:async()=>true},
    sessionController:{create,resolveAgent:async(id:string)=>({agent:agents.get(id)}),
      modelCatalog:async()=>({managedSelection:true,default:preferred,failures:[],
        groups:[{id:'mock',name:'测试服务',models:[{id:'mock',name:'初始模型'},{id:'other',name:'备用模型'}]}]}),
      setManagedModel:async({sessionId,provider,model}:{sessionId?:string;provider:string;model:string})=>{
        preferred={provider,model}
        if(sessionId)agents.get(sessionId).model.select(preferred)
        return {selected:preferred}
      },
      rename:async({sessionId,title}:{sessionId:string;title:string})=>titles.set(sessionId,title),
      list:async()=>({items:[...titles].map(([sessionId,title])=>({sessionId,projections:{values:{title}}}))})}
  }
  const previous=process.env.DSH_HOME
  process.env.DSH_HOME=dirname(dirname(profile))
  try{
    apply({get:(name:keyof typeof services)=>services[name],on:host.on.bind(host),emit:host.emit.bind(host),
      logger:{warn:()=>{}},effect:(start:()=>()=>Promise<void>)=>{dispose=start()}} as unknown as Parameters<typeof apply>[0])
  }finally{
    if(previous===undefined)delete process.env.DSH_HOME
    else process.env.DSH_HOME=previous
  }
  return {
    source,
    async call(input:Record<string,unknown>){
      const res=await route(new Request('http://127.0.0.1/api/zx-office',{
        method:'POST',headers:{'Content-Type':'application/json',cookie:'isolated=1'},
        body:JSON.stringify({...input,origin:'dsh-app://app'})
      }))
      return {status:res.status,body:await res.json()}
    },
    async saved(){
      await agentIdle()
      const messages=origin.session.deriveMessages().flatMap((row:{content:{text?:string}[]})=>row.content.map(part=>part.text))
      assert.ok(messages.some((s:string)=>s?.includes('已应用，未保存。')))
      assert.equal(messages.filter((s:string)=>s==='已保存。').length,1)
    },
    async verify(){
      assert.equal(adapter.requests.length,1)
      assert.equal(agents.size,3)
      assert.equal(await readFile(log,'utf8'),old)
      assert.equal(await readFile(index,'utf8'),mapping)
    },
    async close(){await dispose();await host.fiber.dispose()}
  }
}
