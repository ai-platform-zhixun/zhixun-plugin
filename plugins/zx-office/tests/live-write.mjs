import {randomUUID} from 'node:crypto'

// This scope exists only in the opt-in test host. Never forward an editor's
// system instructions, arbitrary tool descriptions, files or prior messages.
const prompts={
  docs:'请在第一段后新增一个完整的中文句子，通知大家周三参加项目复盘。句中保留编号 OfficeToolWrite 和“周三”，保留原段落。',
  sheets:'请将 C3 改为 42 和 37 的合计数值，保留 A1，其他单元格不变。',
  slides:'请为第一页撰写一句中文演讲备注，提醒大家周四确认进度。备注中保留编号 OfficeToolWrite 和“周四”，不要改动页面正文。'
}
export function writePrompt(kind){
  if(!Object.hasOwn(prompts,kind))throw Error('不支持的合成测试')
  return prompts[kind]
}
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
const one=properties=>({type:'array',items:object(properties),minItems:1,maxItems:1})
const string={type:'string'}
const integer={type:'integer',enum:[0]}
const specifications={
  docs:{name:'insert_content',description:'在从零开始的段落索引之后插入一段 HTML，以 p 为段落标签。',
    parameters:object({afterBlockIndex:integer,html:string})},
  sheets:{name:'propose_operations',description:'按当前表标识和单元格地址写入数字。',
    parameters:object({summary:string,operations:one({op:{type:'string',enum:['set_cell']},sheetId:string,address:string,value:{type:'number'}})})},
  slides:{name:'apply_ops',description:'slide 为从零开始的幻灯片序号，第一页为 0。text 是纯文本备注。',
    parameters:object({ops:one({op:{type:'string',enum:['setNotes']},target:object({slide:{type:'integer',enum:[0],description:'从 0 计数，第一页为 0'}}),text:string})})}
}
function validWrite(kind,data,id){
  const sentence=(text,day)=>typeof text==='string'&&text.includes('OfficeToolWrite')&&text.includes(day)&&!/[<>]/.test(text)
  if(kind==='docs')return data?.afterBlockIndex===0&&sentence(/^<p>([^<>]+)<\/p>$/.exec(data.html)?.[1],'周三')
  if(kind==='sheets'){
    const op=data?.operations?.[0]
    return data?.operations?.length===1&&op?.op==='set_cell'&&op.sheetId===id&&op.address==='C3'&&op.value===79
  }
  const op=data?.ops?.[0]
  return data?.ops?.length===1&&op?.op==='setNotes'&&op.target?.slide===0&&sentence(op.text,'周四')
}

export function liveWriteStream(llm,report=console.log){
  const issued=new Set(),receipts=new Map()
  function refuse(reason){
    report('LIVE deny '+reason)
    throw Error('仅允许本次合成写入测试')
  }
  return async function* stream(input){
    if(input.provider!=='mimo-token-plan'||input.model!=='mimo-v2.6-flash')refuse('provider')
    const {signal,provider,model,messages}=input
    const last=messages.at(-1)
    let kind,text,tools,id,received=false
    if(last?.role==='tool'){
      kind=receipts.get(last.toolCallId)
      if(!kind||last.isError)refuse('receipt')
      receipts.delete(last.toolCallId)
      report('LIVE receipt '+kind)
      text='合成文件的本地修改已应用。请只回复“已修改，请核对后保存”。'
      tools=[]
    }else{
      if(messages.length!==1||last?.role!=='user'||last.content.length!==1||last.content[0].type!=='text')refuse('messages')
      const raw=last.content[0].text
      const matches=Object.keys(prompts).filter(key=>raw.includes(prompts[key]))
      if(matches.length!==1)refuse('prompt')
      kind=matches[0]
      const spec=specifications[kind]
      if(issued.has(kind)||!input.tools?.some(tool=>tool.name===spec.name))refuse('tool')
      text=prompts[kind]
      if(kind==='sheets'){
        id=raw.match(/\[SheetId=([a-zA-Z0-9_-]{1,80})\]/)?.[1]
        if(!id)refuse('sheet')
        text+=' 当前合成表的 sheetId 为 '+id+'。'
      }
      tools=[structuredClone(spec)]
      issued.add(kind)
    }
    const clean={model,provider,signal,tools,maxTokens:1536,
      system:tools.length?'你是编辑助手。请直接调用所提供的本地修改工具一次，不要解释或增加其他操作。':'你是编辑助手。',
      messages:[{id:randomUUID(),role:'user',source:{kind:'user'},content:[{type:'text',text}]}]}
    if(tools.length)report('LIVE request '+kind)
    for await(const event of llm.stream(clean)){
      if(event.type==='finish'&&event.reason.kind==='error'){
        const {code,status}=event.reason.failure??{}
        const reason=status===429||code==='RATE_LIMIT'?'limit':
          status>=500?'service':status===401||status===403?'access':
          /timeout|abort/i.test(code)?'timeout':/fetch|network|connection|socket|connect/i.test(code)?'network':'failure'
        report('LIVE error '+kind+' '+reason)
        // Only the editor decides to retry. A failed acknowledgement must not authorize a second write.
        if(tools.length&&!received)issued.delete(kind)
      }
      if(event.type==='block-end'&&event.block?.type==='tool-call'){
        if(!event.block.id||tools[0]?.name!==event.block.name)refuse('toolresponse')
        const data=JSON.parse(event.block.arguments)
        if(received||!validWrite(kind,data,id))refuse('arguments')
        received=true
        receipts.set(event.block.id,kind)
        report('LIVE model tool '+kind+' '+event.block.name)
      }
      yield event
    }
  }
}
