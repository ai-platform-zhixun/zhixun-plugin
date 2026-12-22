import {setTimeout as delay} from 'node:timers/promises'

// Separate model requests share only the current task and its authorised sources.
// Collect all results before issuing one guarded editor command.
type Tool={name:string;description:string;inputSchema:Record<string,unknown>}
type Event={type:string;text?:string;toolCall?:{name:string;input:Record<string,unknown>};error?:string;retryable?:boolean;zxTruncated?:boolean;zxActivity?:string;zxBatch?:Record<string,string|number|boolean>}
export function batches(tool:Tool){
  const entries=Object.entries(tool.inputSchema.properties??{})
  if(entries.length<=24||entries.length>160)return [tool]
  const chunks:typeof entries[]=[]
  for(const [key,definition] of entries){
    const group=String((definition as {description:string}).description).split(' ')[0]
    const index=['基本信息','必要性'].includes(group)?0:group==='选型'?(key.startsWith('T4R')?1:2):
      ['安全','合规','管理'].includes(group)?3:group==='附录'?5:4
    const chunk=chunks[index]??=[]
    chunk.push([key,definition])
  }
  return chunks.filter(Boolean).map(chunk=>({...tool,inputSchema:{...tool.inputSchema,
    properties:Object.fromEntries(chunk),required:chunk.map(([k])=>k)}}))
}

// Keep the instructions for the requested cells. A template-wide checklist on
// every call made the model reproduce unrelated chapters inside individual cells.
export function batchPrompt(system:string,tool:Tool){
  const rules:Record<string,string[]>={
    基本信息:['项目名称','封皮区分'],必要性:['项目名称','必要性写'],
    选型:['比选列','说明来源','逐一检查'],安全:['安全核对'],合规:['合规分别'],
    管理:['管理写明'],风险:['风险表','逐一检查'],审议:['审议段','逐一检查'],附录:['逐一检查','审议段','材料索引']
  }
  const groups=new Set(Object.values(tool.inputSchema.properties??{}).map(p=>String((p as {description:string}).description).split(' ')[0]))
  const include=[...groups].flatMap(g=>rules[g]??[])
  const body=system.split('\n').filter(line=>!line.startsWith('- ')||!Object.values(rules).flat().some(k=>line.startsWith('- '+k))||include.some(k=>line.startsWith('- '+k)))
  const comparison=Object.values(tool.inputSchema.properties??{}).some(p=>String((p as {description:string}).description).startsWith('选型 安全与许可'))
  if(comparison)body.push('比选表的“安全与许可”行属于比选范围，须逐方案写限制和使用条件。它与单独的安全审查表分开，禁止修改安全审查表时仍应填写指定的比选单元格。仅写该方案的安全风险、许可状态与使用限制，不写成本、性能或排期。材料不足写待核及影响。')
  return body.join('\n')+'\n本批只填'+[...groups].join('、')+'的指定字段。每格只回答该栏问题，直接写事实，避免复述别栏。不要插入标题、换行或逐项分析。缺失信息直接写待核。现在调用工具。'
}

// Keep the six business groups, but reduce the number of simultaneous fields
// in each request. Even halves avoid a trailing request for just one cell.
function halves(tool:Tool){
  const entries=Object.entries(tool.inputSchema.properties??{})
  const mid=Math.ceil(entries.length/2)
  return [entries.slice(0,mid),entries.slice(mid)].map(rows=>({...tool,inputSchema:{
    ...tool.inputSchema,properties:Object.fromEntries(rows),required:rows.map(([key])=>key)
  }}))
}
export async function* generateAssessment(tool:Tool,signal:AbortSignal,
  generate:(part:Tool,abort:AbortSignal)=>AsyncIterable<Event>){
  const controller=new AbortController()
  const abort=AbortSignal.any([signal,controller.signal])
  const parts=batches(tool).flatMap(part=>Object.keys(part.inputSchema.properties??{}).length>14?halves(part):[part])
  const fields:Record<string,unknown>=Object.create(null)
  const active=new Map<number,Promise<{i:number;next:IteratorResult<Event>}>>()
  async function* request(part:Tool,depth=0):AsyncGenerator<Event>{
    // Stage a part until the stream ends cleanly. Never replay a completed sibling.
    let staged=false
    for(let attempt=0;attempt<2;attempt++){
      abort.throwIfAborted()
      const keys=Object.keys(part.inputSchema.properties??{})
      const received:Record<string,unknown>=Object.create(null)
      const started=Date.now()
      let failure:Event|undefined
      let progress=false
      for await(const event of generate(part,abort)){
        abort.throwIfAborted()
        if(event.type==='error'){failure=event;break}
        if(event.toolCall){
          const call=event.toolCall
          if(call.name!==part.name)throw Error('模型返回了未授权的工具。')
          for(const key of keys)if(Object.hasOwn(call.input,key)){
            if(Object.hasOwn(received,key)&&received[key]!==call.input[key]){
              yield {type:'error',error:'同一字段出现不同内容，请核对后重试。'}
              return
            }
            received[key]=call.input[key]
          }
        }
        if(event.text?.trim()||event.zxActivity||event.toolCall){
          progress=true
          yield {type:'ping',zxActivity:'arguments'}
        }
      }
      abort.throwIfAborted()
      const missing=keys.filter(key=>!Object.hasOwn(received,key))
      const count=keys.length-missing.length
      if(process.env.ZX_WORD_EVIDENCE==='1'){
        yield {type:'ping',zxBatch:{first:keys[0],expected:keys.length,received:count,progress,attempt,depth,
          ms:Date.now()-started,end:failure?.zxTruncated?'truncated':failure?'interrupted':missing.length?'missing':'complete'}}
      }
      if(failure){
        if(!count&&failure.zxTruncated&&depth<2&&keys.length>1){
          for(const subset of halves(part))yield* request(subset,depth+1)
          return
        }
        if(attempt||count||!failure.retryable){yield failure;return}
        await delay(1500,undefined,{signal:abort})
        continue
      }
      if(count){
        staged=true
        yield {type:'tool-call',toolCall:{name:part.name,input:received}}
      }
      if(!missing.length)return
      if(attempt){
        yield {type:'error',error:staged?'模型未返回完整字段，原文未改。请缩小填写范围后重试。':'模型没有返回要求填写的字段，原文未改。请指定章节重试。'}
        return
      }
      const properties=Object.fromEntries(Object.entries(part.inputSchema.properties??{}).filter(([k])=>missing.includes(k)))
      part={...part,inputSchema:{...part.inputSchema,properties,required:missing}}
    }
  }
  const streams=parts.map(part=>request(part)[Symbol.asyncIterator]())
  const advance=(i:number)=>active.set(i,streams[i].next().then(next=>({i,next})))
  try{
    let scheduled=0
    while(scheduled<Math.min(3,streams.length))advance(scheduled++)
    while(active.size){
      const {i,next}=await Promise.race(active.values())
      abort.throwIfAborted()
      if(next.done){
        active.delete(i)
        if(scheduled<streams.length)advance(scheduled++)
        continue
      }
      const e=next.value as Event
      if(e.type==='error'){yield {type:'error' as const,error:e.error||'生成中断，原文未改。'};return}
      if(e.toolCall)Object.assign(fields,e.toolCall.input)
      else if(e.type==='ping')yield e
      advance(i)
    }
    if(!Object.keys(fields).length||Object.keys(tool.inputSchema.properties??{}).some(key=>!Object.hasOwn(fields,key))){
      yield {type:'error' as const,error:'模型没有返回要求填写的字段，原文未改。请指定章节重试。'}
      return
    }
    yield {type:'tool-call' as const,toolCall:{name:tool.name,id:crypto.randomUUID(),input:fields}}
    yield {type:'done' as const,stopReason:'tool_calls'}
  }finally{
    controller.abort()
    await Promise.allSettled([...active.values()])
    await Promise.allSettled(streams.map(stream=>stream.return?.()))
  }
}
