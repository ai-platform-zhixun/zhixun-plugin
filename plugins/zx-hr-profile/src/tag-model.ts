export const kinds = {
  education:'学历判定', reviews:'考核优秀次数', ratio:'工时饱和度', field:'字段映射', insight:'本地洞察模板', ai:'AI 提示词',
}
export const subjects = { person:'人员', department:'部门', unit:'单位', group:'集团' }
export const fields = { education:'画像学历分组', post:'岗位', reviews:'三年考核', hours:'月度工时', outputs:'成果采用', tenure:'司龄' }
export const methods = {
  education:'条件规则', reviews:'条件规则', ratio:'公式计算', field:'字段映射', insight:'本地模板', ai:'提示词',
}
export const categories = {
  education:'规则标签', reviews:'规则标签', ratio:'计算指标', field:'基础属性', insight:'洞察结论', ai:'洞察结论',
}
export type Kind = keyof typeof kinds
export type Subject = keyof typeof subjects
export type Field = keyof typeof fields
export interface Config {
  name:string; description:string; kind:Kind; subject:Subject
  option:string | number | string[] | number[]; fields:Field[]; text:string
}
export type Version = {version:number; config:Config; scope:string}
export interface Tag {
  group:string
  id:string; stamp:number; version:number; draft:Config|null; live:Config|null; scope:string
  history:Version[]; enabled:boolean; updated:string
}
export interface Member { key:string; name:string; detail:string; unit:string }
export interface Result extends Member { value:string; evidence:string[]; missing:boolean }
export interface Task {
  id:string; version:number; name:string; time:string; revision:string; scope:string
  count:number; missing:number; hits:number|null; action:'publish'|'run'
}
export interface Group { id:string; name:string }
export interface Workspace {tags:Tag[]; tasks:Task[]; units:string[]; groups:Group[]}

export function initial(kind:Kind):Config {
  const option = {education:['硕士','博士'],reviews:2,ratio:[11,7],field:'education',insight:'',ai:''}[kind]
  const text = kind === 'insight' ? '岗位：{{岗位}}\n考核表现：{{三年考核}}\n成果：{{成果采用}}' :
    kind === 'ai' ? '请根据所选记录总结员工的优势与待发展项。每条结论列出依据及时间。证据不足时标为资料不足，不推测原因。' : ''
  return {name:'',description:'',kind,subject:kind==='ratio'?'department':'person',option,text,fields:text?['post','reviews','outputs']:[]}
}
export const configOf = (row:Tag) => row.draft ?? row.live!
export const tagStatus = (row:Tag) => row.live ? row.enabled ? '已发布' : '已停用' : '草稿'

export function ruleSummary(c:Config) {
  if(c.kind==='reviews') return '2023—2025 年至少 '+c.option+' 次优秀'
  if(c.kind==='education') return '画像学历分组属于'+(c.option as string[]).join('、')
  if(c.kind==='field') return fields[c.option as Field]
  if(c.kind==='ratio') {
    const [month,hours]=c.option as number[]
    return '2026 年 '+month+' 月工时合计 ÷（有效工作日合计 × '+hours+' 小时）× 100%'
  }
  return c.text
}

export function validTagRequest(b:Record<string,unknown>) {
  const only=(...keys:string[]) => Object.keys(b).length===keys.length+2 && keys.every(k=>Object.hasOwn(b,k))
  const id=(x:unknown) => typeof x==='string' && /^[0-9a-f]{32}$/.test(x)
  const sample=(x:unknown)=>Array.isArray(x) && x.length>0 && x.length<=20 &&
    x.every(k=>typeof k==='string' && /^[0-9a-f]{24}$/.test(k))
  if (b.action==='list') return only()
  const groupName=(v:unknown)=>typeof v==='string' && v.length<=48 && !!v.trim()
  if (b.action==='groupAdd') return only('name') && groupName(b.name)
  if (b.action==='groupRename') return only('id','previous','name') && id(b.id) && groupName(b.previous) && groupName(b.name)
  if (b.action==='groupRemove') return only('id','previous') && id(b.id) && groupName(b.previous)
  if (b.action==='move') return only('group','items') && (id(b.group)||b.group==='') &&
    Array.isArray(b.items) && b.items.length>0 && b.items.length<=50 && b.items.every(pair=>
      Array.isArray(pair) && pair.length===2 && id(pair[0]) && Number.isSafeInteger(pair[1]) && pair[1]>=0)
  if (b.action==='pick') return only('subject','query') && typeof b.subject==='string' && Object.hasOwn(subjects,b.subject) &&
    typeof b.query==='string' && b.query.length<=48
  if (b.action==='results') return only('task','offset') && id(b.task) && Number.isSafeInteger(b.offset) && Number(b.offset)>=0
  if (!Number.isSafeInteger(b.stamp) || Number(b.stamp)<0) return false
  if (b.action==='save') {
    const validKeys=only('id','stamp','config') || (only('id','stamp','config','group') && (b.group===''||id(b.group)))
    if(!validKeys || !(id(b.id)||b.id==='') || !b.config ||
      typeof b.config!=='object' || Array.isArray(b.config)) return false
    const c=b.config as Config
    return Object.keys(c).length===7 && typeof c.name==='string' && typeof c.description==='string' &&
      typeof c.text==='string' && Array.isArray(c.fields) && c.fields.every(f=>typeof f==='string' && Object.hasOwn(fields,f)) &&
      typeof c.kind==='string' && Object.hasOwn(kinds,c.kind) && typeof c.subject==='string' &&
      Object.hasOwn(subjects,c.subject) && Object.hasOwn(c,'option')
  }
  if (!id(b.id)) return false
  if (b.action==='validate') return only('id','stamp','keys') && sample(b.keys)
  if (b.action==='publish') return only('id','stamp','scope','approved') && sample(b.approved) &&
    typeof b.scope==='string' && b.scope.length<=100
  return ['run','toggle'].includes(String(b.action)) && only('id','stamp') && typeof b.action==='string'
}
