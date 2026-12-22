import { randomBytes, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import type { GenerateOptions, StreamChunk } from '@zx-build/dsh/llm/llm/src/types.ts'
import { editorHistory } from './word-context.ts'
import {fitAssessment,measure,type Assessment} from './skills/open-source-review/materials.ts'
import {batchPrompt,generateAssessment} from './skills/open-source-review/batch.ts'
import type { WordSessions } from './word-sessions.ts'

type Target = Pick<GenerateOptions,'provider'|'model'|'reasoningEffort'>
export type ModelHost = {
  get(service:'agentDefaultModel'): { currentSelection(): Target } | undefined
  get(service:'llm'): {
    stream(options:GenerateOptions): AsyncIterable<StreamChunk>
    resolveModelInfo?(provider:string,model:string,signal:AbortSignal):Promise<{context?:{contextWindow:number};defaultMaxTokens?:number}>
  } | undefined
}
type Tool = { name:string; description:string; inputSchema:Record<string,unknown> }
type Call = { id:string; name:string; input:Record<string,unknown> }
type Turn = {role:'user';text:string;images?:unknown[]} |
  {role:'assistant';text:string;reasoning?:string;toolCalls?:Call[]} |
  {role:'tool';results:{id:string;output:string;isError?:boolean}[]}
type Request = {system:string;messages:Turn[];tools?:Tool[];maxTokens?:number;zxModelTurn?:string;zxRun?:string;zxSlides?:boolean;zxSelectionOnly?:boolean;zxNoHistory?:boolean;zxAssessment?:Assessment}
type WordLookup=Pick<WordSessions,'modelContext'>&Partial<Pick<WordSessions,'assessmentProgress'|'editorModel'>>
const blocked = new Set(['web_search','image_search','analyze_media','insert_image','generate_image','create_document'])
const textBlock = (text:string) => ({type:'text' as const,text})
function history(messages:Turn[],target:Target) {
  const result:Record<string,unknown>[]=[]
  for(const msg of messages) {
    if(msg.role==='tool') {
      for(const r of msg.results) result.push({id:randomUUID(),role:'tool',source:{kind:'tool',callId:r.id},
        toolCallId:r.id,isError:!!r.isError,content:[textBlock(r.output)]})
    } else if(msg.role==='assistant') {
      const content:unknown[]=[]
      if(msg.reasoning) content.push({type:'reasoning',text:msg.reasoning})
      if(msg.text) content.push(textBlock(msg.text))
      for(const c of msg.toolCalls??[]) content.push({type:'tool-call',id:c.id,name:c.name,arguments:JSON.stringify(c.input)})
      result.push({id:randomUUID(),role:'assistant',source:{kind:'model',provider:target.provider,model:target.model},content})
    } else if(msg.role==='user' && typeof msg.text==='string') {
      if(msg.images?.length) throw Error('media')
      result.push({id:randomUUID(),role:'user',source:{kind:'user'},content:[textBlock(msg.text)]})
    } else throw Error('message')
  }
  return result as unknown as GenerateOptions['messages']
}

// Provider messages may contain request content. Only expose classified failures and HTTP status.
function modelFailure(code:string,status?:number) {
  const reason=status===401||status===403||/^(AUTH|ACCOUNT_SIGN_IN_REQUIRED|ACCOUNT_TOKEN_INVALID|INVALID_CREDENTIAL|MISSING_CREDENTIAL)$/.test(code)?'模型访问被拒绝，请检查账号权限。':
    status===404||/^(UNKNOWN_MODEL|MODEL_UNSUPPORTED|INVALID_MODEL_INFO|INVALID_CONFIG|NO_ADAPTER)$/.test(code)?'当前模型或服务地址不可用，请核对模型设置或重新选择。':
    status===429||code==='RATE_LIMIT'?'模型请求受限，请稍后重试。':
    status && status>=500?'模型服务暂时不可用。':
    code==='MALFORMED_RESPONSE'?'模型返回的操作格式不完整，本批未执行。':
    code==='EMPTY_RESPONSE'?'模型未返回内容，请稍后重试。':
    /context|length/i.test(code)?'内容超过模型上限，请精简材料或缩小处理范围。':
    /timeout|timed_out/i.test(code)?'模型服务响应超时。':
    /abort/i.test(code)?'模型服务中止了本次请求。':
    /network|connect|fetch|stream_closed|transport/i.test(code)?'模型连接中断，请检查连接。':'模型未能完成本次请求。'
  return {type:'error',...(code==='MALFORMED_RESPONSE'&&!status?{errorCode:'malformed'}:{}),error:reason+(status?' (HTTP '+status+')':''),
    retryable:status===429||!!(status&&status>=500)||/timeout|timed_out|network|connect|fetch|stream_closed|transport/i.test(code)}
}

// Session routing, memory and model selection are resolved on the host, never from editor settings.
export async function* modelEvents(host:ModelHost|undefined,input:Request, signal:AbortSignal,words?:WordLookup,fixed?:Target) {
  // The editor already confirmed the atomic write. Do not ask the model to invent
  // a second operation or an account of the user's save status.
  if(input.zxAssessment&&(!input.zxRun||!input.zxNoHistory||input.zxSelectionOnly||input.tools?.some(t=>t.name!=='fill_assessment'))){
    yield {type:'error',error:'本轮材料未绑定，请重新发送。'}
    return
  }
  const result=input.messages.at(-1),previous=input.messages.at(-2)
  if(input.zxRun&&input.zxNoHistory&&!input.tools?.length&&result?.role==='tool'&&previous?.role==='assistant'&&
    previous.toolCalls?.length===1&&result.results.length===1){
    const receipt=result.results[0]
    const call=previous.toolCalls[0]
    const report=call.name==='fill_assessment'&&/^已更新 [1-9]\d* 处，尚未保存。$/.test(receipt.output)
    if(!receipt.isError&&receipt.id===call.id&&report){
      signal.throwIfAborted()
      if(!words)throw Error('本轮未绑定。')
      words.modelContext(input.zxRun)
      const text=receipt.output+'请核对修改内容和待核事项，确认后另存。'
      yield {type:'delta',text}
      yield {type:'done',stopReason:'stop'}
      return
    }
  }
  if(input.zxRun&&input.zxNoHistory&&input.tools?.length===1&&input.tools[0]?.name==='fill_assessment'){
    let limited=false
    const batches=generateAssessment(input.tools[0],signal,(tool,abort)=>singleTurn(host,{
      ...input,tools:[tool],system:batchPrompt(input.system,tool)
    },abort,words,()=>{limited=true}))
    for await(const event of batches){
      if(event.toolCall&&limited)yield {type:'delta',text:scopeNotice}
      yield event
    }
    return
  }
  yield* singleTurn(host,input,signal,words,undefined,fixed)
}
const scopeNotice='材料较长，本轮按相关片段核对，未覆盖全文。\n'
async function* singleTurn(host:ModelHost|undefined,input:Request, signal:AbortSignal,words?:WordLookup,onLimited?:()=>void,fixed?:Target) {
  // The Word agent fixes its route at the start of the turn, including all tool continuations.
  const bound=input.zxRun!==undefined?words?.modelContext(input.zxRun):undefined
  const target=bound?.model??fixed??host?.get('agentDefaultModel')?.currentSelection()
  const llm=host?.get('llm')
  if(!target?.model || !target.provider || !llm) {
    yield {type:'error',error:'请先在智询中配置默认模型。'}
    return
  }
  if(input.messages.some(m=>m.role==='user' && m.images?.length)) {
    yield {type:'error',error:'工作台已关闭云端图片分析，请改用文字描述。'}
    return
  }
  const tools=(input.tools??[]).filter(t=>!blocked.has(t.name)).map(t=>({
    name:t.name,description:t.description,parameters:t.inputSchema
  }))
  const calls=new Map<number,{id:string;name:string;arguments:string}>()
  const deltas=new Set<number>()
  let stopReason='stop'
  let finished=false
  const system=input.system+'\n只使用提供的本地编辑工具。禁止网页检索、远程图片、外链和云端媒体操作。'
  let maxTokens=input.maxTokens
  let messages=input.messages
  let sessionId:GenerateOptions['sessionId']
  if(input.zxRun!==undefined){
    if(!words||typeof input.zxRun!=='string')throw Error('本轮未绑定。')
    const info=await llm.resolveModelInfo?.(target.provider,target.model,signal)
    const context=words.modelContext(input.zxRun)
    sessionId=context.session as GenerateOptions['sessionId']
    const reserve=Math.max(1024,input.maxTokens||info?.defaultMaxTokens||4096)
    try{
      if(input.zxAssessment){
        const i=messages.findLastIndex(m=>m.role==='user')
        const user=messages[i]
        if(!user||user.role!=='user')throw Error('缺少本轮写作要求。')
        // Reasoning and tool arguments share the provider's output allowance.
        const window=info?.context?.contextWindow
        const automatic=Math.max(4096,Math.min(8192,Math.floor((window||32768)/4)))
        maxTokens=Math.min(65536,input.maxTokens||info?.defaultMaxTokens||automatic)
        if(!Number.isSafeInteger(maxTokens)||maxTokens<1)throw Error('模型输出长度无效，请检查模型配置。')
        const focus=tools.length?JSON.stringify(tools):user.text
        const base=measure({system,messages:history(messages,target),tools})
        const selected=fitAssessment(input.zxAssessment,focus,base,info?.context?.contextWindow,maxTokens)
        if(selected.limited){
          if(onLimited)onLimited()
          else yield {type:'delta',text:scopeNotice}
        }
        messages=messages.with(i,{...user,text:user.text+selected.text})
      }else if(!input.zxSelectionOnly&&!input.zxNoHistory)messages=[...editorHistory(context,info?.context?.contextWindow,reserve,{system:input.system,messages,tools}),...messages]
    }catch(error){
      yield {type:'error',error:error instanceof Error?error.message:'请缩小选区后重试。'}
      return
    }
  }
  for await (const chunk of llm.stream({...target, signal,...(sessionId?{sessionId}:{}),
    system,
    messages:history(messages,target),tools,
    ...(Number.isSafeInteger(maxTokens) && Number(maxTokens)>0 ? {maxTokens:Math.min(65536,Number(maxTokens))}:{})
  })) {
    signal.throwIfAborted()
    // Usage belongs to the gateway. Never relay it into editor IPC or chat history.
    if(chunk.type==='usage') continue
    if(chunk.type==='text-delta'||chunk.type==='reasoning-delta') {
      deltas.add(chunk.index)
      yield {type:chunk.type==='text-delta'?'delta':'reasoning',text:chunk.text}
    } else if(chunk.type==='tool-call-delta') {
      if((input.zxSlides||input.zxRun||input.zxModelTurn)&&chunk.argumentsDelta.trim()) yield {type:'ping',zxActivity:'arguments'}
      const old=calls.get(chunk.index)
      calls.set(chunk.index,{name:chunk.name||old?.name||'',id:chunk.id||old?.id||'',arguments:(old?.arguments??'')+chunk.argumentsDelta})
    } else if(chunk.type==='block-end') {
      const b=chunk.block
      if(b.type==='tool-call') calls.set(chunk.index,b)
      if(!deltas.has(chunk.index) && (b.type==='text'||b.type==='reasoning')) yield {type:b.type==='text'?'delta':'reasoning',text:b.text}
    } else if(chunk.type==='finish') {
      if(chunk.reason.kind==='error'||chunk.reason.kind==='aborted'){
        const failure=chunk.reason.failure
        yield modelFailure(chunk.reason.kind==='aborted'?'aborted':failure.code,failure.status)
        return
      }
      stopReason=chunk.reason.kind.replaceAll('-','_')
      finished=true
    }
  }
  if(!finished) {
    yield {type:'error',error:'模型响应提前中断，未收到结束标记。',retryable:true}
    return
  }
  if(input.zxAssessment&&stopReason==='max_tokens'){
    yield {type:'error',zxTruncated:true,error:'本批模型输出达到上限，未提交编辑。请缩小本轮填写或核对范围。'}
    return
  }
  // The editor executes a batch only after all calls are complete. Never
  // pass the first edit through when the next one is truncated or invalid.
  if(stopReason==='max_tokens'&&calls.size){
    yield {type:'error',error:'模型输出达到上限，本批未执行。请缩小处理范围。'}
    return
  }
  if(!calls.size&&stopReason==='tool_calls'){
    yield modelFailure('MALFORMED_RESPONSE')
    return
  }
  const batch:Call[]=[]
  const ids=new Set<string>()
  for(const call of calls.values()){
    let args
    try{args=JSON.parse(call.arguments||'{}')}catch{args=null}
    if(!tools.some(t=>t.name===call.name)||!call.id||ids.has(call.id)||
      !args||Array.isArray(args)||typeof args!=='object'){
      yield input.zxAssessment?{type:'error',zxTruncated:true,error:'模型返回的字段不完整，未提交编辑。'}:
        modelFailure('MALFORMED_RESPONSE')
      return
    }
    ids.add(call.id)
    batch.push({id:call.id,name:call.name,input:args})
  }
  for(const toolCall of batch)yield {type:'tool-call',toolCall}
  yield {type:'done',stopReason}
}

export async function startModelBridge(host?:ModelHost,words?:WordLookup) {
  const secret=randomBytes(32).toString('hex')
  // One live workbook and one live deck. Each tool loop keeps the host's initial route.
  const turns=new Map<'slides'|'sheets',{id:string;target:Target}>()
  const server=createServer(async(req,res)=>{
    if(req.method!=='POST'||req.url!=='/model'||req.headers.authorization!=='Bearer '+secret||req.headers.origin) {
      res.writeHead(403).end()
      return
    }
    const controller=new AbortController()
    res.on('close',()=>controller.abort())
    const signal=controller.signal
    let slides=false,assessment=false
    const deadline=setTimeout(()=>{
      if(!res.destroyed&&res.headersSent&&!res.writableEnded)
        res.end(JSON.stringify({type:'error',error:'连续 3 分钟未收到模型进展，请重试。',retryable:false})+'\n')
      controller.abort()
    },180_000)
    deadline.unref()
    try {
      const parts:Buffer[]=[]
      let size=0
      for await (const part of req) {
        if((size+=part.length)>16*1024*1024){res.writeHead(413).end();return}
        parts.push(part)
      }
      const input=JSON.parse(Buffer.concat(parts).toString())
      slides=input.zxSlides===true
      assessment=!!input.zxRun&&input.zxNoHistory===true&&(input.tools?.[0]?.name==='fill_assessment'||
        !input.tools?.length&&typeof input.system==='string'&&input.system.includes('为技术架构委员会起草会前评估'))
      let lastProgress=0
      res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'})
      res.flushHeaders()
      const kind=input.zxEditor??(slides?'slides':input.zxModelTurn?'sheets':'docs')
      if(kind!=='docs'&&kind!=='slides'&&kind!=='sheets')throw Error('Invalid editor')
      let fixed:Target|undefined=input.zxRun===undefined?words?.editorModel?.(kind):undefined
      if(input.zxModelTurn!==undefined&&input.zxRun===undefined){
        if(kind==='docs'||typeof input.zxModelTurn!=='string'||!/^[-a-f0-9]{36}$/.test(input.zxModelTurn))throw Error('Invalid turn')
        const previous=turns.get(kind)
        fixed=previous&&previous.id===input.zxModelTurn?previous.target:fixed??host?.get('agentDefaultModel')?.currentSelection()
        if(fixed)turns.set(kind,{id:input.zxModelTurn,target:fixed})
      }
      for await (const event of modelEvents(host,input,signal,words,fixed)) {
        signal.throwIfAborted()
        if((slides||assessment||kind==='sheets') && (event.type==='tool-call'||('zxActivity' in event&&event.zxActivity==='arguments')||
          ('text' in event && event.text?.trim()))){
          deadline.refresh()
          // A large report can outlive the session's ten-minute inactivity timer.
          // Only actual output renews the current job. Do not renew on pings.
          if(assessment&&Date.now()-lastProgress>=30_000){
            words?.assessmentProgress?.(input.zxRun)
            lastProgress=Date.now()
          }
        }
        if(!res.write(JSON.stringify(event)+'\n')) await once(res,'drain',{signal})
      }
    } catch (error) {
      if(!res.destroyed&&!res.writableEnded) {
        const code=error instanceof Error&&'code' in error&&typeof error.code==='string'?error.code:
          error instanceof SyntaxError?'MALFORMED_RESPONSE':error instanceof Error?error.name:'unknown'
        const failure=modelFailure(code)
        res.write(JSON.stringify(failure)+'\n')
      }
    } finally { clearTimeout(deadline);res.end() }
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const address=server.address()
  if(!address||typeof address==='string'){server.close();throw Error('本地模型服务启动失败')}
  return {port:address.port,secret,close(){server.close();server.closeAllConnections()}}
}
