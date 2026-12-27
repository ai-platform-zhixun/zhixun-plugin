import { scenario, topics, type Topic, type Degree, type Story } from './demo-catalog.ts'

export const refreshModes=['定时','手动'] as const
export type Plan = {
  id:string; topic:Topic; focus:number; names:string[]; enabled:boolean[]; version:number
  degree:Degree; scope:string; prompt:string; purpose:'情况与建议'|'只看事实'; frequency:typeof refreshModes[number]
  inputs:string[]
}
export type Job = {id:number; plan:Plan; phase:number}
export function newPlan(topic:Topic,focus=0):Plan {
  const recipe=scenario(topic)
  return {topic,id:topic,names:recipe.stages.map(s=>s.name),focus,version:1,
    enabled:recipe.stages.map(()=>true),degree:'硕士及以上',scope:'全部对象',inputs:recipe.stages[focus].fields,
    purpose:'情况与建议',prompt:'',frequency:topic==='performance'||topic==='handover'?'手动':'定时'}
}
export const initialPlans=()=>topics.map(t=>newPlan(t))
export const recipeOf=(p:Plan)=>scenario(p.topic,p.degree)
export function flow(p:Plan){
  return recipeOf(p).stages.map((stage,i)=>({...stage,name:p.names[i]}))
}
export function scopeRows(p:Plan){
  return recipeOf(p).stories.filter(s=>s.values.length>p.focus&&(p.scope==='全部对象'||p.scope===s.subject))
}
export function promptFor(p:Plan){
  const recipe=recipeOf(p)
  const base='围绕“'+recipe.question+'”回答。按'+recipe.period+'，引用「'+p.names.join('」「')+'」。'
  const rule=p.topic==='education'?'学历范围为'+p.degree+'，说明分子、分母，不能由学历推断能力。':
    p.topic==='performance'?'区分连续优秀、首次带队和已验收。缺少年份不能判低绩效，未验收不等于延期。':
    p.topic==='load'?'区分单月和持续高负荷，列出排班与请假依据。':
    p.topic==='handover'?'从演练记录提取接替人独立主持的依据。区分参与、巡检和指挥，无记录写待验证。':
    '获奖和采纳按成果去重，区分使用、试用和待评审。'
  return base+'\n核对'+recipe.stages[p.focus].source+'中的'+p.inputs.join('、')+'。'+rule+'\n'+(p.purpose==='情况与建议'?'先给结论，再给出一条可跟进的行动。':'只列可验证事实，不给建议。')
}
export function displayRule(p:Plan,idx:number){
  const {stages}=recipeOf(p)
  const {rule,refs}=stages[idx]
  // Only upstream tags may change the rule text. “最高学历” is a source field.
  const renamed=new Map(refs.map(i=>[stages[i].name,p.names[i]]))
  if(!renamed.size)return rule
  const keys=Array.from(renamed.keys()).sort((a,b)=>b.length-a.length)
  return rule.replace(new RegExp(keys.join('|'),'g'),name=>renamed.get(name)??name)
}
export function chain(p:Plan,row:Story){
  return flow(p).slice(0,row.values.length).map((stage,i)=>({...stage,value:row.values[i],evidence:row.evidence[i]}))
}
export function blockers(snapshot:Plan,plans:Plan[]){
  const current=plans.find(p=>p.id===snapshot.id)
  if(!current||current.version!==snapshot.version)return '标签版本已更新，请从标签管理重新创建任务。'
  const disabled=current.names.filter((_,i)=>!current.enabled[i])
  return disabled.length?'请先启用「'+disabled.join('」「')+'」，再运行该任务。':''
}
export function fork(base:Plan,focus:number,id:string):Plan{
  const names=[...base.names]
  names[focus]+='（新建）'
  return {...base,id,names,focus,version:1,enabled:names.map(()=>true),scope:'全部对象',prompt:'',inputs:flow(base)[focus].fields}
}
export function focusPlan(base:Plan,focus:number):Plan{
  if(focus===base.focus)return base
  const stage=flow(base)[focus]
  return {...base,focus,inputs:stage.fields,prompt:'',scope:'全部对象'}
}
export const phaseLabels=['待运行','取数完成','标签已生成','洞察已生成']
export const actions=['运行任务','生成标签','生成洞察']
