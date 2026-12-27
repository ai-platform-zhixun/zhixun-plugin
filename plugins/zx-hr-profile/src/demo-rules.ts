import { isOrg, scenario, topics, type Meaning, type Topic, type Degree, type Story } from './demo-catalog.ts'

export const refreshModes=['定时','手动'] as const
export type Signal = {kind:Meaning;op:'≥'|'≤';limit:string}
export type Plan = {
  focusOnly?:boolean
  signals:Signal[]
  id:string; topic:Topic; focus:number; names:string[]; enabled:boolean[]; version:number
  degree:Degree; scope:string; prompt:string; purpose:'情况与建议'|'只看事实'; frequency:typeof refreshModes[number]
  inputs:string[]
  cycle:'每日'|'每周'|'每月'; day:number; time:string
}
export type Job = {id:number; plan:Plan; phase:number}
export function newPlan(topic:Topic,focus=0):Plan {
  const recipe=scenario(topic)
  return {topic,id:topic,signals:recipe.stages.map(s=>({kind:s.meaning??'事实',op:'≥',limit:''})),names:recipe.stages.map(s=>s.name),focus,version:1,
    enabled:recipe.stages.map(()=>true),degree:'硕士及以上',scope:'全部对象',inputs:recipe.stages[focus].fields,
    cycle:'每月',day:1,time:'09:00',purpose:'情况与建议',prompt:'',frequency:topic==='performance'||topic==='handover'?'手动':'定时'}
}
export const initialPlans=()=>topics.map(t=>newPlan(t))
export const recipeOf=(p:Plan)=>scenario(p.topic,p.degree)
export function flow(p:Plan){
  return recipeOf(p).stages.map((stage,i)=>({...stage,name:p.names[i]}))
}
// Archived tag analyses use the same input records as the comprehensive reports.
const questions:Record<Topic,string[]>={
  education:['最高学历是否符合统计口径？','高学历人员在组织中的占比是多少？'],
  performance:['三年考核是否完整且连续优秀？','骨干是否已首次独立牵头？','首次带队的项目是否验收？','首次带队项目的交付率是多少？'],
  load:['月日均工时是否达到阈值？','高负荷是否持续三个月？','组织内有多少人持续高负荷？'],
  handover:['未来一年有哪些退休安排？','接替人能否独立主持恢复？','哪些岗位的交接仍需验证？'],
  application:['哪些成果已经登记？','哪些成果已正式采纳？','成果转化为实际应用的比例是多少？']
}
export function resultTitle(p:Plan){
  return p.focusOnly?questions[p.topic][p.focus]:recipeOf(p).title
}
export function scopeRows(p:Plan){
  const rows=recipeOf(p).stories.filter(s=>s.values.length>p.focus&&(p.scope==='全部对象'||p.scope===s.subject))
  if(!p.focusOnly)return rows
  return rows.map(row=>{
    const value=row.values[p.focus]
    const note=row.evidence[p.focus]
    const conclusion=/^其中/.test(note)?row.evidence[p.focus-1]+note:note
    const finding=p.topic==='education'&&p.focus===0&&!isOrg(row.subject)?row.finding:
      value==='资料不足'||value==='待核对'?value+'。'+conclusion:conclusion
    return {...row,finding,advice:''}
  })
}
export function promptFor(p:Plan){
  if(p.focusOnly)return '依据「'+p.names[p.focus]+'」和它引用的标签，回答“'+resultTitle(p)+'”给出源记录与统计口径，资料不足时说明缺口。'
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
export function withSignal(p:Plan,patch:Partial<Signal>):Plan{
  return {...p,signals:p.signals.map((s,i)=>i===p.focus?{...s,...patch}:s)}
}
export function signalError(p:Plan){
  const {unit}=recipeOf(p).stages[p.focus]
  const {kind,limit}=p.signals[p.focus]
  if(!unit||kind==='事实')return ''
  const n=Number(limit)
  if(!limit.trim()||!Number.isFinite(n)||n<0)return '请填写非负的触发阈值。'
  if(unit==='%'&&n>100)return '比例阈值应在 0% 至 100% 之间。'
  if(unit!=='%'&&!Number.isSafeInteger(n))return '数量阈值应为整数。'
  return ''
}
export function signalRule(p:Plan){
  const {unit,trigger}=recipeOf(p).stages[p.focus]
  const {kind,op,limit}=p.signals[p.focus]
  if(kind==='事实')return '仅记录事实'
  return unit?'结果 '+op+' '+limit+unit:'员工结果为「'+(trigger??'命中')+'」'
}
export function signalFor(p:Plan,row:Story,i:number):Meaning|null{
  const {kind,op,limit}=p.signals[i]
  const value=row.values[i]
  if(!value||kind==='事实')return null
  const {target,unit,trigger}=recipeOf(p).stages[i]
  if(target==='员工')return !isOrg(row.subject)&&value===(trigger??'命中')?kind:null
  if(!unit||!isOrg(row.subject)||!value.endsWith(unit)||signalError(focusPlan(p,i)))return null
  const raw=value.slice(0,-unit.length).trim()
  if(!raw||!Number.isFinite(Number(raw)))return null
  return (op==='≥'?Number(raw)>=Number(limit):Number(raw)<=Number(limit))?kind:null
}
export function chain(p:Plan,row:Story){
  return flow(p).slice(0,row.values.length).map((stage,i)=>({...stage,value:row.values[i],evidence:row.evidence[i]}))
}
// Each tag owns one editable row. Jobs keep immutable snapshots of the whole chain.
export function catalogPlans(){
  return initialPlans().flatMap(base=>base.names.map((_,i)=>focusPlan(base,i)))
}
export const sameTag=(a:Plan,b:Plan)=>a.id===b.id&&a.focus===b.focus
export const weekDays=['周一','周二','周三','周四','周五','周六','周日']
export function refreshText(p:Plan){
  if(p.frequency==='手动')return p.frequency
  const at=p.cycle==='每周'?'每'+weekDays[p.day-1]:p.cycle==='每月'?'每月 '+p.day+' 日':'每日'
  return '定时 · '+at+' '+p.time
}
function sameInputs(a:Plan,b:Plan){
  return a.degree===b.degree&&a.names.every((name,i)=>name===b.names[i])
}
function sameChain(a:Plan,b:Plan){
  return sameInputs(a,b)&&a.signals.every((x,i)=>{
    const y=b.signals[i]
    return x.kind===y.kind&&(x.kind==='事实'||(x.op===y.op&&x.limit===y.limit))
  })
}
export function resolvePlan(p:Plan,plans:Plan[]):Plan{
  const inputs=p.names.map((_,i)=>i===p.focus?p:plans.find(v=>v.id===p.topic&&v.focus===i)??p)
  const next={...p,signals:inputs.map((v,i)=>v.signals[i]),names:inputs.map((v,i)=>v.names[i]),enabled:inputs.map((v,i)=>v.enabled[i]),degree:inputs[0].degree}
  return sameInputs(p,next)?next:{...next,prompt:''}
}
export function completedFor(p:Plan,jobs:Job[]){
  return jobs.find(j=>j.phase===3&&!j.plan.focusOnly&&j.plan.id===p.id&&sameChain(j.plan,p)&&
    (sameTag(j.plan,p)?j.plan.version===p.version:p.version===1&&j.plan.scope==='全部对象')&&
    scopeRows(j.plan).some(row=>row.values[p.focus]!==undefined))
}
export function blockers(snapshot:Plan,plans:Plan[]){
  const saved=plans.find(p=>sameTag(p,snapshot))
  const current=saved&&resolvePlan(saved,plans)
  if(!current||current.version!==snapshot.version||!sameChain(snapshot,current))return '标签版本已更新，请从标签管理重新创建任务。'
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
