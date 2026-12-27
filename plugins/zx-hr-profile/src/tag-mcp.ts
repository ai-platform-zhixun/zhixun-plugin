import {scenarios} from './reading-examples.ts'

export type SubjectType='组织'|'员工'
export type SystemType='travel'|'finance'|'custom'
export type Field={meaning?:string;key:string;label:string;unit:string}
type SystemConfig={kind:SystemType;name:string;endpoint:string;tool:string;month:string;key:string}
export type McpDraft=SystemConfig&{fields:Field[];selected:string[];response:string}
export type Binding=SystemConfig&{sourceId?:string;revision?:number;sample?:boolean;fields:Field[];rows:{code:string;values:(number|null)[]}[]}
export const systems={travel:'差旅系统',finance:'财务系统',custom:'自定义系统'}
export const keyFor=(target:SubjectType)=>target==='组织'?'org_code':'employee_no'

// These opaque identifiers are scoped to the curated local cases, not personnel numbers.
const cases=scenarios.map(s=>({name:s.name,code:s.id,type:s.id.startsWith('staff-')?'员工':'组织'}))
export const codeFor=(name:string)=>cases.find(v=>v.name===name)?.code
export function sampleResponse(kind:SystemType,target:SubjectType){
  const rows=cases.filter(v=>v.type===target).map(({code})=>{
    const trips=code==='group'?287:code==='dept'?8:code==='staff-mu'?1:0
    const values=kind==='travel'?{trips,travel_days:code==='group'?null:code==='dept'?22:trips*2}:
      kind==='finance'?{claims:code==='group'?164:code==='dept'?5:trips,pending:code==='group'?12:code==='dept'?1:0}:{count:1}
    return {[keyFor(target)]:code,month:'2026-11',...values}
  })
  return JSON.stringify({jsonrpc:'2.0',id:1,result:{structuredContent:{rows}}},null,2)
}
export function preset(kind:SystemType,target:SubjectType):McpDraft{
  const fields=kind==='travel'?[{key:'trips',label:'出差人次',unit:'人次'},{key:'travel_days',label:'出差天数',unit:'人天'}]:
    kind==='finance'?[{key:'claims',label:'报销单数',unit:'单'},{key:'pending',label:'待审核单数',unit:'单'}]:
    [{key:'count',label:'记录数',unit:'条'}]
  return {kind,name:kind==='custom'?'':systems[kind],key:keyFor(target),month:'2026-11',
    endpoint:kind==='custom'?'':'https://'+kind+'.example/mcp',
    tool:kind==='travel'?'get_travel_summary':kind==='finance'?'get_claim_summary':'',
    fields,selected:[fields[0].key],response:sampleResponse(kind,target)}
}

export function requestFor(link:SystemConfig,code:string){
  return {jsonrpc:'2.0',id:1,method:'tools/call',params:{name:link.tool,arguments:{[link.key]:code,month:link.month}}}
}

export function toDraft(b:Binding,target:SubjectType):McpDraft{
  const rows=b.rows.map(r=>({[b.key]:r.code,month:b.month,...Object.fromEntries(b.fields.map((f,i)=>[f.key,r.values[i]]))}))
  const fields=b.kind==='custom'?b.fields:preset(b.kind,target).fields
  // A pasted response is never replaced or expanded with values from a different source.
  const response=b.sample?sampleResponse(b.kind,target):JSON.stringify({jsonrpc:'2.0',id:1,result:{structuredContent:{rows}}},null,2)
  return {...b,fields,selected:b.fields.map(f=>f.key),response}
}

function parseRows(text:string):Record<string,unknown>[]{
  if(text.length>64000)throw new Error('返回内容不能超过 64,000 个字符。')
  let value
  try{value=JSON.parse(text)}catch{throw new Error('请检查返回内容的 JSON 格式。')}
  if(value?.error||value?.result?.isError)throw new Error('工具返回错误，请核对工具和参数。')
  const rows=value?.result?.structuredContent?.rows
  if(value?.jsonrpc!=='2.0'||!Array.isArray(rows)||!rows.length||rows.length>500||
    !rows.every(v=>v&&typeof v==='object'&&!Array.isArray(v)))throw new Error('需要 MCP 工具返回的 result.structuredContent.rows，包含 1 至 500 条记录。')
  return rows
}

export function validateBinding(d:McpDraft,target:SubjectType,subjects:string[]):Binding{
  const name=d.name.trim(),endpoint=d.endpoint.trim(),tool=d.tool.trim()
  if(!/^[\p{L}\d _.-]{1,32}$/u.test(name))throw new Error('请填写系统名称，最多 32 个字符。')
  let url
  try{url=new URL(endpoint)}catch{throw new Error('请输入完整的 HTTPS 服务地址。')}
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||endpoint.length>256)
    throw new Error('仅支持 HTTPS 地址，地址中不能包含凭据、参数或片段。')
  if(!/^(get|list|read|query|search)[_.-][A-Za-z0-9_.-]{1,80}$/.test(tool))
    throw new Error('请填写以 get、list、read、query 或 search 开头的查询工具名，例如 get_travel_summary。')
  if(d.key!==keyFor(target))throw new Error('关联对象已改变，请重新配置。')
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.month))throw new Error('请选择统计月份。')
  const fields=d.fields.filter(f=>d.selected.includes(f.key)).map(f=>({...f}))
  if(!fields.length||new Set(fields.map(f=>f.key)).size!==fields.length)throw new Error('请勾选至少一个不重复的字段。')
  if(fields.some(f=>!/^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(f.key)||['month','employee_no','org_code','constructor','prototype'].includes(f.key)||
    !/^[\p{L}\d _.-]{1,24}$/u.test(f.label.trim())||!/^[\p{L}%]{0,6}$/u.test(f.unit)))
    throw new Error('请核对字段标识、中文名称和单位。')
  const codes=new Set(subjects.map(codeFor).filter(Boolean))
  const seen=new Set<string>()
  const rows:Binding['rows']=[]
  for(const row of parseRows(d.response)){
    const code=row[d.key]
    if(typeof code!=='string'||typeof row.month!=='string')throw new Error('缺少关联编码或统计月份。')
    if(row.month!==d.month||!codes.has(code))continue
    if(seen.has(code))throw new Error('同一对象同月有重复记录，请先汇总。')
    seen.add(code)
    const values=fields.map(({key})=>{
      const value=row[key]
      if(value==null)return null
      if(typeof value!=='number'||!Number.isFinite(value))throw new Error(key+' 需要数值。')
      return value
    })
    rows.push({code,values})
  }
  if(!rows.length)throw new Error('没有匹配的对象，请检查关联编码和月份。')
  if(fields.some((_,i)=>rows.every(r=>r.values[i]===null)))throw new Error('所选字段缺少有效值，请调整字段或更换返回内容。')
  return {kind:d.kind,name,endpoint:url.href,tool,month:d.month,key:d.key,fields,rows,sample:d.response===sampleResponse(d.kind,target)}
}


export type Audience=SubjectType|'组织与员工'
export type SourceDraft=McpDraft&{audience:Audience}
export type ManagedSource={id:string;revision:number;bindings:Binding[]}
export type Directory={systems:ManagedSource[];notes:Record<string,string>}
const targets=(a:Audience):SubjectType[]=>a==='组织与员工'?['组织','员工']:[a]
const meanings:Record<string,string>={
  trips:'统计月内已完成的出差人次，按出差单去重',
  travel_days:'按实际出差日期汇总人天，跨月按日期拆分',
  claims:'统计月内已提交的报销单数，不含撤回单据',
  pending:'月末仍处于审核流程中的报销单数',
  count:'统计月内有效记录的数量'
}
function mergeResponses(texts:string[]){
  const rows=texts.flatMap(parseRows)
  return JSON.stringify({jsonrpc:'2.0',id:1,result:{structuredContent:{rows}}},null,2)
}
export function sourcePreset(kind:SystemType,audience:Audience='组织与员工'):SourceDraft{
  const d=preset(kind,targets(audience)[0])
  const fields=d.fields.map(f=>({...f,meaning:meanings[f.key]}))
  const response=mergeResponses(targets(audience).map(t=>sampleResponse(kind,t)))
  return {...d,fields,audience,response,selected:fields.map(f=>f.key)}
}
// Generate a new local example only on explicit request. Never merge it into a pasted response.
export function exampleFor(d:SourceDraft){
  const rows=parseRows(sourcePreset(d.kind,d.audience).response).map((row,i)=>{
    const key='org_code' in row?'org_code':'employee_no'
    const values=Object.fromEntries(d.fields.filter(f=>d.selected.includes(f.key)).map((f,j)=>
      [f.key,d.kind==='custom'?(i+1)*(j+1):row[f.key]]))
    return {...values,[key]:row[key],month:d.month}
  })
  return JSON.stringify({jsonrpc:'2.0',id:1,result:{structuredContent:{rows}}},null,2)
}
export function sourceDraft(s:ManagedSource):SourceDraft{
  const b=s.bindings[0]
  const audience=s.bindings.length===2?'组织与员工':b.key==='org_code'?'组织':'员工'
  const d=sourcePreset(b.kind,audience)
  const fields=b.kind==='custom'?b.fields:d.fields.map(f=>b.fields.find(x=>x.key===f.key)??f)
  const response=mergeResponses(s.bindings.map(v=>toDraft(v,v.key==='org_code'?'组织':'员工').response))
  return {...d,name:b.name,tool:b.tool,endpoint:b.endpoint,month:b.month,
    selected:b.fields.map(f=>f.key),fields:fields.map(f=>({...f})),response}
}
export function buildSource(d:SourceDraft,id:string,revision:number):ManagedSource{
  const fields=d.fields.filter(f=>d.selected.includes(f.key))
  if(fields.some(f=>!f.meaning?.trim()||f.meaning.length>100))throw new Error('请填写所选字段的业务语义，最多 100 字。')
  if(new Set(fields.map(f=>f.label.trim())).size!==fields.length)throw new Error('字段名称不能重复。')
  const all=parseRows(d.response)
  const types=targets(d.audience)
  if(all.some(r=>types.filter(t=>typeof r[keyFor(t)]==='string').length!==1||
    ('org_code' in r&&'employee_no' in r)))throw new Error('每条记录须提供一个对应的组织编码或员工编号。')
  const bindings=types.map(t=>{
    const key=keyFor(t)
    const rows=all.filter(r=>typeof r[key]==='string')
    if(!rows.length)throw new Error('缺少'+t+'记录，请核对适用对象。')
    const response=JSON.stringify({jsonrpc:'2.0',id:1,result:{structuredContent:{rows}}},null,2)
    const b=validateBinding({...d,key,response},t,cases.filter(c=>c.type===t).map(c=>c.name))
    return {...b,sourceId:id,revision}
  })
  return {id,revision,bindings}
}
export const initialSystems=()=>[buildSource(sourcePreset('travel'),'travel',1),buildSource(sourcePreset('finance'),'finance',1)]
export function project(source:ManagedSource,target:SubjectType,subjects:string[],selected:string[]):Binding{
  const data=source.bindings.find(b=>b.key===keyFor(target))
  if(!data)throw new Error('系统不支持当前标签对象。')
  const cols=data.fields.map((f,i)=>selected.includes(f.key)?i:-1).filter(i=>i>=0)
  if(!cols.length||cols.length!==selected.length)throw new Error('字段已变更，请重新选择。')
  const codes=new Set(subjects.map(codeFor))
  const rows=data.rows.filter(r=>codes.has(r.code)).map(r=>({code:r.code,values:cols.map(i=>r.values[i])}))
  if(cols.some((_,i)=>!rows.some(r=>r.values[i]!==null)))throw new Error('当前范围没有有效值。')
  return {...data,fields:cols.map(i=>({...data.fields[i]})),rows}
}

export const bindingText=(link:Binding)=>link.name+(link.revision?' v'+link.revision:'')+' · '+link.tool+' · '+link.month+' · '+link.fields.map(f=>f.label).join('、')
export function valueText(link:Binding,subject:string){
  const row=link.rows.find(v=>v.code===codeFor(subject))
  return row?link.fields.map((f,i)=>
    f.label+' '+(row.values[i]==null?'未提供':row.values[i]+f.unit)).join('，'):'未匹配'
}
export function evidenceFor(link:Binding,subject:string){
  return link.name+(link.revision?' v'+link.revision:'')+'（'+link.month+'，'+link.tool+'）'+valueText(link,subject)
}
