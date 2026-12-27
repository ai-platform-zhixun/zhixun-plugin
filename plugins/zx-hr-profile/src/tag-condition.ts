import {isOrg,scenario,type Scenario,type Stage,type Story} from './demo-catalog.ts'
import type {Plan,Signal} from './demo-rules.ts'

export type Condition={base:Plan;op:'≥'|'≤'|'=';value:string}
export const sourceStage=(base:Plan)=>scenario(base.topic,base.degree).stages[base.focus]
const missing=(value:string)=>!value||['待核对','资料不足','不适用'].includes(value)
function inputRows(base:Plan){
  const stage=sourceStage(base)
  return scenario(base.topic,base.degree).stories.filter(row=>
    (stage.target==='组织')===isOrg(row.subject)&&(base.scope==='全部对象'||base.scope===row.subject)&&
    row.values.length>base.focus)
}
export function sourceOptions(base:Plan){
  return [...new Set(inputRows(base).map(row=>row.values[base.focus]).filter(v=>!missing(v)))]
}
export function supportsCondition(p:Plan){
  return !p.condition&&p.enabled[p.focus]&&sourceOptions(p).length>0
}
export function derive(base:Plan,id:string,name=''):Plan{
  if(base.condition)throw new Error('请选择基础标签。')
  const stage=sourceStage(base),focus=base.focus+1
  const value=stage.unit==='%'?'50':stage.unit?'1':sourceOptions(base)[0]??''
  const color:Signal={kind:stage.meaning??'达标',op:'≥',limit:''}
  return {...base,mcp:undefined,condition:{base,op:stage.unit?'≥':'=',value},id,version:1,focus,
    names:[...base.names.slice(0,focus),name],prompt:'',inputs:stage.fields,
    signals:[...base.signals.slice(0,focus),color],enabled:[...base.enabled.slice(0,focus),true]}
}
export function conditionError(p:Plan){
  if(!p.condition)return ''
  const {base,value,op}=p.condition,unit=sourceStage(base).unit
  if(!sourceOptions(base).length)return '引用标签没有可用结果，请更换标签。'
  if(!unit)return op==='='&&sourceOptions(base).includes(value)?'':'请选择一个有效的标签取值。'
  const n=Number(value)
  if(!value.trim()||!Number.isFinite(n)||n<0)return '请填写非负的判定阈值。'
  if(unit==='%'&&n>100)return '占比应在 0% 到 100% 之间。'
  if(unit!=='%'&&!Number.isSafeInteger(n))return '数量应为整数。'
  return ''
}
export function conditionText(c:Condition){
  return c.base.names[c.base.focus]+' '+c.op+' '+(c.value||'未填写')+(sourceStage(c.base).unit??'')
}
function compare(c:Condition,raw:string){
  const unit=sourceStage(c.base).unit
  if(missing(raw)||!c.value.trim())return '待核对'
  if(!unit)return raw===c.value?'命中':'未命中'
  const n=Number(raw.slice(0,-unit.length)),limit=Number(c.value)
  if(!raw.endsWith(unit)||!Number.isFinite(n)||!Number.isFinite(limit))return '待核对'
  return (c.op==='≥'?n>=limit:c.op==='≤'?n<=limit:n===limit)?'命中':'未命中'
}
export function conditionRecipe(p:Plan,c:Condition):Scenario{
  const {base}=c
  const recipe=scenario(base.topic,base.degree)
  const source=sourceStage(base),label=base.names[base.focus],name=p.names[p.focus]||'新标签'
  const rule=conditionText(c)
  const stage:Stage={name,method:'条件判定',target:source.target,source:source.source,fields:source.fields,
    refs:[base.focus],rule:'按「'+label+'」的结果判定，'+rule+' 时命中。缺少依据时标记为待核对。'}
  const stories:Story[]=inputRows(base).map(row=>{
    const raw=row.values[base.focus],status=compare(c,raw)
    const evidence=label+'为 '+raw+'，按「'+rule+'」判定为'+status+'。'
    return {...row,values:[...row.values.slice(0,p.focus),status],evidence:[...row.evidence.slice(0,p.focus),evidence],
      finding:row.subject+'的'+evidence,advice:status==='待核对'?'请补齐「'+label+'」的来源记录后再判断。':
        '核对「'+label+'」的统计期间和来源记录后，再使用「'+name+'」进行筛选。'}
  })
  return {...recipe,title:name,question:'哪些'+source.target+'满足「'+rule+'」？',
    stages:[...recipe.stages.slice(0,p.focus),stage],stories}
}
