export const sourceOps = {
  raw:'字段原值', number:'原始数值', years:'截至基准日满年数', percent:'占月度实际工时比例',
  sum:'合计', avg:'平均值', min:'最小值', max:'最大值', distinct:'按人员和字段值去重计数',
}
export type SourceOp = keyof typeof sourceOps
export type SourceRule = {path:string; op:SourceOp; other:string; period:string; cmp:string; value:string}
export const sourceOption = (c:Config) => c.option as SourceRule
export const kinds = {
  source:'按字段制作',
  education:'学历判定', reviews:'考核优秀次数', ratio:'工时饱和度', field:'字段映射', insight:'本地洞察模板', ai:'AI 提示词',
  formula:'引用数值运算',condition:'引用标签判定',combine:'标签组合',manual:'人工认定',
}
export const subjects = { person:'员工', department:'部门', unit:'单位', group:'集团' }
export const fields = { education:'登记学历分组', post:'岗位', reviews:'三年考核', hours:'月度工时', outputs:'成果采用', tenure:'现单位任职年限',unit:'登记单位简称',department:'行政部门名称',orgPath:'人员组织路径' }
export const methods = {
  source:'业务字段',
  education:'条件规则', reviews:'条件规则', ratio:'公式计算', field:'字段映射', insight:'本地模板', ai:'提示词',
  formula:'数值运算',condition:'标签比较',combine:'逻辑组合',manual:'人工认定',
}
export type Pin=[id:string,version:number]
export type LinkRule={ refs:Pin[]; op:string; value:string }
export const taxonomy=[
  {title:'基础属性',icon:'M4 4h16v16H4z M4 10h16M10 10v10'},
  {title:'计算指标',icon:'M20 5H6l7 7-7 7h14M20 5v3m0 8v3'},
  {title:'特征判定',icon:'M3 5h18v14H3z M8 12l3 3 5-6'},
  {title:'智能洞察',icon:'M9 18h6m-5 3h4M8 15c0-2-3-2-3-6a7 7 0 1 1 14 0c0 4-3 4-3 6H8zM12 15v-5'},
] as const
export const template='本地摘要模板'
const [attr,calc,decide,ai]=taxonomy.map(t=>t.title)
export const categories:Record<Kind,string>={
  source:attr,field:attr,ratio:calc,formula:calc,condition:decide,education:decide,reviews:decide,combine:decide,manual:decide,ai,insight:template,
}
export const categoryOf=(c:Config)=>c.kind!=='source'?categories[c.kind]:
  booleanTag(c)?decide:numeric(c)?calc:attr
export const outputTypes={
  source:'从数据源选字段',
  education:'命中判定',ratio:'数值计算',field:'字段值',ai:'结构化分析',insight:'文本摘要',
}
export function outputKey(kind:Kind):keyof typeof outputTypes {
  if(kind==='source'||kind==='field'||kind==='insight'||kind==='ai')return kind
  return kind==='formula'||kind==='ratio'?'ratio':'education'
}
export const outputLabel=(c:Config)=>c.kind==='source' ? (booleanTag(c)?'命中判定':numeric(c)?'数值计算':'字段值') : outputTypes[outputKey(c.kind)]
export const comparisons:Record<string,string>={ge:'≥',gt:'>',le:'≤',lt:'<',eq:'等于',ne:'不等于'}
export const operators:Record<string,string>={add:'加',sub:'减',mul:'乘',div:'除以'}
export const linked=(c:Config):LinkRule=>typeof c.option==='object'&&!Array.isArray(c.option)&&'refs' in c.option?c.option:{refs:[],op:'',value:''}
export const numeric=(c:Config)=>c.kind==='source'? !sourceOption(c).cmp && sourceOption(c).op!=='raw':c.kind==='ratio'||c.kind==='formula'||(c.kind==='field'&&c.option==='tenure')
export const booleanTag=(c:Config)=>c.kind==='source'?!!sourceOption(c).cmp:['condition','combine','manual','education','reviews'].includes(c.kind)
export const multiSubject=(kind:Kind)=>['source','ratio','condition','formula','combine','manual'].includes(kind)
export function pinName([key,v]:Pin,tags:Tag[]){
  const row=tags.find(t=>t.id===key)
  const name=row?.version===v?row.live?.name:row?.history.find(h=>h.version===v)?.config.name
  return (name||'标签不可用')+' v'+v+(row?.version!==v?'（已换版）':!row.enabled?'（已停用）':'')
}
export function compatible(c:Config,up:Config){
  if(up.subject!==c.subject||up.kind==='insight'||up.kind==='ai')return false
  return c.kind==='combine'?booleanTag(up):c.kind==='formula'?numeric(up):true
}
export function feeds(source:Tag, target:string|undefined, tags:Tag[],seen=new Set<string>()):boolean{
  if(!target||seen.has(source.id))return false
  if(source.id===target)return true
  seen.add(source.id)
  return !!source.live&&linked(source.live).refs.some(([id])=>{
    const t=tags.find(s=>s.id===id)
    return t&&feeds(t,target,tags,seen)
  })
}
export type Kind = keyof typeof kinds
export type Subject = keyof typeof subjects
export type Field = keyof typeof fields
export interface Binding {
  rule?: { count:number; ops:SourceOp[]; periods:string[]; reason:string }
  id:string;source:string;tableName:string;column:string;kind:string;label:string;unit:string;note:string;stamp:number;valid:boolean
}
export interface Config {
  bindings?:string[]
  name:string; description:string; kind:Kind; subject:Subject
  option:string | number | string[] | number[] | [number,number,"exact"] | LinkRule | SourceRule; fields:Field[]; text:string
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
export interface Workspace {bindings:Binding[];tags:Tag[]; tasks:Task[]; units:string[]; groups:Group[]}

export function initial(kind:Kind):Config {
  const option = {source:{path:'',op:'raw',other:'',period:'',cmp:'',value:''} as SourceRule,education:['硕士','博士'],reviews:2,ratio:[11,7],field:'education',insight:'',ai:{refs:[],op:'',value:''},
    formula:{refs:[],op:'mul',value:''},condition:{refs:[],op:'ge',value:''},combine:{refs:[],op:'all',value:''},manual:[]}[kind]
  const text = kind === 'insight' ? '岗位：{{岗位}}\n考核表现：{{三年考核}}\n成果：{{成果采用}}' :
    ''
  return {name:'',description:'',kind,subject:kind==='ratio'?'department':'person',option,text,fields:text?['post','reviews','outputs']:[]}
}
export const configOf = (row:Tag) => row.draft ?? row.live!
export const tagStatus = (row:Tag) => row.live ? row.enabled ? '已发布' : '已停用' : '草稿'

export function ruleSummary(c:Config,tags:Tag[]=[],bindings:Binding[]=[]) {
  if(c.kind==='source'){
    const r=sourceOption(c)
    const field=bindings.find(b=>b.source+'.'+b.column===r.path)
    return [field?.label||r.path,r.period,sourceOps[r.op],r.cmp&&comparisons[r.cmp],r.value].filter(Boolean).join(' · ')
  }
  const {refs,op,value}=linked(c)
  const names=refs.map(pin=>pinName(pin,tags))
  if(c.kind==='manual')return '认定对象 '+(c.option as string[]).length+' 项 · '+c.text
  if(c.kind==='combine')return names.join(op==='all'?' 且 ':' 或 ')
  if(c.kind==='condition'||c.kind==='formula')return [names[0],(c.kind==='formula'?operators:comparisons)[op],value].join(' ')

  if(c.kind==='reviews') return '2023—2025 年至少 '+c.option+' 次优秀'
  if(c.kind==='education') return '登记学历分组属于'+(c.option as string[]).join('、')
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
  if (b.action==='define') return only('source','column','label','unit','note','stamp')&&
    Number.isSafeInteger(b.stamp)&&Number(b.stamp)>=0&&
    Object.entries({source:128,column:128,label:48,unit:16,note:240}).every(([key,max])=>{
      const v=b[key]
      return typeof v==='string'&&v.length<=max&&!v.includes('\0')&&(['note','unit'].includes(key)||!!v.trim())
    })
  if (b.action==='list') return only()
  const groupName=(v:unknown)=>typeof v==='string' && v.length<=48 && !!v.trim()
  if (b.action==='groupAdd') return only('name') && groupName(b.name)
  if (b.action==='groupRename') return only('id','previous','name') && id(b.id) && groupName(b.previous) && groupName(b.name)
  if (b.action==='groupRemove') return only('id','previous') && id(b.id) && groupName(b.previous)
  if (b.action==='move') return only('group','items') && (id(b.group)||b.group==='') &&
    Array.isArray(b.items) && b.items.length>0 && b.items.length<=50 && b.items.every(pair=>
      Array.isArray(pair) && pair.length===2 && id(pair[0]) && Number.isSafeInteger(pair[1]) && pair[1]>=0)
  if (b.action==='pick') return (only('subject','query')||
    (only('subject','query','scope')&&typeof b.scope==='string'&&b.scope.length<=100)||(only('subject','query','keys')&&
    Array.isArray(b.keys)&&b.keys.length<=80&&b.keys.every(k=>typeof k==='string'&&/^[a-f0-9]{24}$/.test(k)))) && typeof b.subject==='string' && Object.hasOwn(subjects,b.subject) &&
    typeof b.query==='string' && b.query.length<=48
  if (b.action==='results') return only('task','offset') && id(b.task) && Number.isSafeInteger(b.offset) && Number(b.offset)>=0
  if (!Number.isSafeInteger(b.stamp) || Number(b.stamp)<0) return false
  if (b.action==='save') {
    const validKeys=only('id','stamp','config') || (only('id','stamp','config','group') && (b.group===''||id(b.group)))
    if(!validKeys || !(id(b.id)||b.id==='') || !b.config ||
      typeof b.config!=='object' || Array.isArray(b.config)) return false
    const c=b.config as Config
    if(['condition','formula','combine'].includes(c.kind)||(c.kind==='ai'&&c.option!=='')){
      const x=c.option as LinkRule
      if(!x||typeof x!=='object'||Object.keys(x).length!==3||typeof x.op!=='string'||typeof x.value!=='string'||
        !Array.isArray(x.refs)||x.refs.length>10||!x.refs.every(pin=>Array.isArray(pin)&&pin.length===2&&id(pin[0])&&Number.isSafeInteger(pin[1])&&pin[1]>0))return false
    }
    if(c.kind==='source'){
      const r=sourceOption(c)
      if(!r||typeof r!=='object'||Object.keys(r).length!==6||
        ![r.path,r.op,r.other,r.period,r.cmp,r.value].every(x=>typeof x==='string'&&x.length<=128)||
        !Object.hasOwn(sourceOps,r.op)||!(/^(core|mart)\.[a-z_]+\.[a-z_]+$/.test(r.path))||
        (r.cmp!==''&&!Object.hasOwn(comparisons,r.cmp)))return false
    }
    if(c.kind==='manual'&&(!Array.isArray(c.option)||c.option.length>80||!c.option.every(k=>typeof k==='string'&&/^[+-][0-9a-f]{24}$/.test(k))))return false
    const withRefs=Object.hasOwn(c,'bindings')
    if(withRefs&&(c.kind!=='ai'||!Array.isArray(c.bindings)||c.bindings.length>20||
        !c.bindings.every(id)||new Set(c.bindings).size!==c.bindings.length))return false
    return Object.keys(c).length===(withRefs?8:7) && typeof c.name==='string' && typeof c.description==='string' &&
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
