import assert from 'node:assert/strict'

export function sessionHost(){
  const hooks={}, groups={finance:{sessionIds:[]},sales:{sessionIds:[]}}
  const agents=new Map(),titles=new Map()
  const services={
    workspaceRegistry:{get:id=>groups[id],archivedSessionIds:[]},
    sessions:{flush:async()=>true},
    sessionController:{
      async create({sessionId:id,workspaceId}){
        const log=[]
        const session={id,deriveMessages:()=>log}
        let abort
        let model
        const agent={session,status:'idle',whenIdle:async()=>{},model:{current:()=>model,select:value=>{model=value}},cancel(){abort.abort()},
          async followup(message){
            agent.status='running'
            abort=new AbortController()
            const signal=abort.signal
            await hooks['agent/pre-step']({agent,messages:[message],turn:1,signal,modelSelection:agent.model?.current()},async()=>({kind:'enter'}))
            log.push(message)
            hooks['session/event'](session,{type:'user/message',seq:log.length-1,data:message})
            try{
              const stream=hooks['llm/stream']({sessionId:id,signal},()=>assert.fail('duplicate model call'))
              for await(const chunk of stream)if(chunk.type==='block-end')log.push({role:'assistant',content:[chunk.block]})
            }catch(e){if(!signal.aborted)throw e}
            finally{agent.status='idle';hooks['session/event'](session,{type:'turn/end',data:{turn:1}})}
          }}
        agents.set(id,agent)
        groups[workspaceId].sessionIds.push(id)
        return {sessionId:id}
      },
      async rename({sessionId,title}){titles.set(sessionId,title)},
      async resolveAgent(id){return {agent:agents.get(id)}},
      async list(){return {items:[...agents.keys()].map(sessionId=>({sessionId,projections:{values:{title:titles.get(sessionId)}}}))}}
    }
  }
  return {hooks,groups,services,agents,titles}
}
