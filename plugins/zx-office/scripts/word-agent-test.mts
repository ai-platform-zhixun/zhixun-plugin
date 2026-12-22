import {desktopFile} from "./dev-paths.mjs"
/** Exercise the real host inbox, stream and Session, with no provider network. */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Context } from '@deepseek-ai/cordis'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import { mountAgentLoopTestDependencies } from '@deepseek-ai/dsh-agent-loop-testkit'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
const { MockAdapter, textResponse }=await import(desktopFile('packages/core/agent-loop/tests/mock-adapter.ts').href)
import { WordSessions, type WordHost } from '../src/word-sessions.ts'

const host=new Context()
await mountAgentLoopTestDependencies(host)
await host.plugin(AgentLoop,{agents:[]})
const adapter=new MockAdapter([textResponse('财务已确认环比口径。'),textResponse('回到主聊。')])
host.effect(()=>host.llm.registerAdapter(['mock'],adapter))
const agent=await host.agentLoop.create(SessionId(randomUUID()),{provider:'mock',model:'mock'})
const send=(text:string)=>agent.followup(createUserMessage({source:{kind:'user'},content:[{type:'text',text}]}))
const scope={session:agent.session.id,workspace:'finance',doc:randomUUID()}
const services={
  workspaceRegistry:{get:()=>({sessionIds:[agent.session.id]}),archivedSessionIds:[]},
  sessionController:{resolveAgent:async()=>({agent})},
  sessions:{flush:async()=>true}
}
const words=new WordSessions({
  on:host.on.bind(host),
  get:(name:keyof typeof services)=>services[name]
} as unknown as WordHost,':memory:')
const request=(op:string,input:object={})=>words.request({...scope,op,...input},AbortSignal.timeout(4000))
try{
  send('口径是什么？')
  await agent.whenIdle()
  words.link(scope.workspace,scope.doc,scope.session)
  const job=await request('start',{text:'改两段',name:'经营月报.docx'}) as {run:string}
  assert.equal(words.modelContext(job.run).lines.at(-1)?.text,'财务已确认环比口径。')
  await request('progress',{run:job.run,text:'已应用'})
  await request('finish',{run:job.run,text:'已应用，未保存。',mutated:true})
  await agent.whenIdle()
  assert.equal(adapter.requests.length,1)
  send('回访')
  await agent.whenIdle()
  assert.equal(adapter.requests.length,2)
  const rows=await request('read') as {text:string}[]
  assert.deepEqual(rows.map(m=>m.text),['口径是什么？','财务已确认环比口径。','Word · 经营月报.docx\n改两段','已应用，未保存。','回访','回到主聊。'])
  assert.equal(await request('saved',{run:job.run,name:'经营月报.docx'}),true)
  await agent.whenIdle()
  assert.equal(await request('saved',{run:job.run,name:'经营月报.docx'}),false)
  assert.equal((await request('read') as {text:string}[]).at(-1)?.text,'已保存。')
  const note='只比较十一月的已结算订单'
  const confirmed=await request('start',{text:'复核',name:'经营月报.docx',previous:scope.session,note}) as {run:string}
  await request('finish',{run:confirmed.run,text:'已核对。'})
  await agent.whenIdle()
  assert.ok((await request('summary') as string).startsWith(note))
  const pending=await request('start',{text:'第二项',name:'经营月报.docx'}) as {run:string}
  assert.equal(words.modelContext(pending.run).note,note)
  assert.ok(words.modelContext(pending.run).lines.every(line=>!line.text.includes(note)))
  await request('cancel',{run:pending.run})
  await agent.whenIdle()
  assert.equal(adapter.requests.length,2)
  console.log('PASS real AgentLoop, main → Word → main, one history, no duplicate request, stop')
}finally{
  words.close()
  await host.fiber.dispose()
}
