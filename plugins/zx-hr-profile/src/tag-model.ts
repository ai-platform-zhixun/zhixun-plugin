export const kinds = {
  education:'学历判定', reviews:'考核优秀次数', ratio:'工时饱和度', field:'字段映射', insight:'本地洞察模板', ai:'AI 提示词',
  formula:'引用数值运算',condition:'引用标签判定',combine:'标签组合',manual:'人工认定',
}
export const subjects = { person:'人员', department:'部门', unit:'单位', group:'集团' }
export const fields = { education:'画像学历分组', post:'岗位', reviews:'三年考核', hours:'月度工时', outputs:'成果采用', tenure:'司龄' }
export const methods = {
  education:'条件规则', reviews:'条件规则', ratio:'公式计算', field:'字段映射', insight:'本地模板', ai:'提示词',
  formula:'数值运算',condition:'标签比较',combine:'逻辑组合',manual:'人工认定',
}
export type Pin=[id:string,version:number]
export type LinkRule={ refs:Pin[]; op:string; value:string }
export const taxonomy=[
  {title:'基础属性类',kind:'field',example:'直接引用岗位、司龄、画像学历分组',icon:'M4 4h16v16H4z M4 10h16M10 10v10'},
  {title:'计算规则类',kind:'ratio',example:'计算工时饱和度，或对数值标签做运算',icon:'M20 5H6l7 7-7 7h14M20 5v3m0 8v3'},
  {title:'条件判定类',kind:'condition',example:'设置学历、考核条件，或比较标签值',icon:'M4 5h16v14H4z M8 12l3 3 5-6'},
  {title:'组合规则类',kind:'combine',example:'要求多个标签全部命中或任一命中',icon:'M3 3h6v6H3zM3 15h6v6H3zM16 9h6v6h-6zM9 6h3v12H9M12 12h4'},
  {title:'人工认定类',kind:'manual',example:'选择对象，登记认定结论与依据',icon:'M4 20h4L21 7l-4-4L4 16z M14 6l4 4M13 20h8'},
  {title:'AI 提取类',kind:'ai',example:'选择字段和引用标签，编写提取提示词',icon:'M4 3h11l5 5v13H4z M14 3v6h6M8 12h8M8 16h5'},
] as const
export const template='本地摘要模板'
const [attr,calc,decide,combine,manual,ai]=taxonomy.map(t=>t.title)
export const categories:Record<Kind,string>={
  field:attr,ratio:calc,formula:calc,condition:decide,education:decide,reviews:decide,combine,manual,ai,insight:template,
}
export const comparisons:Record<string,string>={ge:'≥',gt:'>',le:'≤',lt:'<',eq:'等于',ne:'不等于'}
export const operators:Record<string,string>={add:'加',sub:'减',mul:'乘',div:'除以'}
export const linked=(c:Config):LinkRule=>typeof c.option==='object'&&!Array.isArray(c.option)?c.option:{refs:[],op:'',value:''}
export const numeric=(c:Config)=>c.kind==='ratio'||c.kind==='formula'||(c.kind==='field'&&c.option==='tenure')
export const booleanTag=(c:Config)=>['condition','combine','manual','education','reviews'].includes(c.kind)
export const multiSubject=(kind:Kind)=>['ratio','condition','formula','combine','manual'].includes(kind)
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
export interface Config {
  name:string; description:string; kind:Kind; subject:Subject
  option:string | number | string[] | number[] | LinkRule; fields:Field[]; text:string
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
  const option = {education:['硕士','博士'],reviews:2,ratio:[11,7],field:'education',insight:'',ai:{refs:[],op:'',value:''},
    formula:{refs:[],op:'mul',value:''},condition:{refs:[],op:'ge',value:''},combine:{refs:[],op:'all',value:''},manual:[]}[kind]
  const text = kind === 'insight' ? '岗位：{{岗位}}\n考核表现：{{三年考核}}\n成果：{{成果采用}}' :
    kind === 'ai' ? '请根据所选记录总结员工的优势与待发展项。每条结论列出依据及时间。证据不足时标为资料不足，不推测原因。' : ''
  return {name:'',description:'',kind,subject:kind==='ratio'?'department':'person',option,text,fields:text?['post','reviews','outputs']:[]}
}
export const configOf = (row:Tag) => row.draft ?? row.live!
export const tagStatus = (row:Tag) => row.live ? row.enabled ? '已发布' : '已停用' : '草稿'

export function ruleSummary(c:Config,tags:Tag[]=[]) {
  const {refs,op,value}=linked(c)
  const names=refs.map(pin=>pinName(pin,tags))
  if(c.kind==='manual')return '认定对象 '+(c.option as string[]).length+' 项 · '+c.text
  if(c.kind==='combine')return names.join(op==='all'?' 且 ':' 或 ')
  if(c.kind==='condition'||c.kind==='formula')return [names[0],(c.kind==='formula'?operators:comparisons)[op],value].join(' ')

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
    if(c.kind==='manual'&&(!Array.isArray(c.option)||c.option.length>80||!c.option.every(k=>typeof k==='string'&&/^[+-][0-9a-f]{24}$/.test(k))))return false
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
