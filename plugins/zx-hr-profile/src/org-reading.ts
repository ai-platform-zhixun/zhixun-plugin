// The snapshot is closed at November month end. A period delta is in points, a headcount delta is in people.
export type Period = [string, number | null]
export type Role = {label:string;n:number;slots:number;frozen:number;short:number;over:number;verified:number;
  high:number;sustained:number;frequent:number;young:number;senior:number;fresh:number;critical:boolean}
export type Facts = {
  slots:number;frozen:number;short:number;over:number;critical:number;jobs:number;fresh:number
  ages:number[];men:number;women:number;party:number|null;verified:number;roles?:Role[]
  high:number;sustained:number;frequent:number;travel:number;previous:number;groupRate?:number|null
  conflicts:number;near:number;late:[string,string]|null;next:[string,string]|null;conflict:[string,string]|null
}
export type Child = {
  label:string;path:number[];count:number;change:number;year:number|null;hires:number|null;exits:number|null;transfers:number
  due:number;met:number;upcoming:number;rate:number|null;delta:number|null;yoy:number|null;facts:Facts
}
type YearPair = {label:string;current:string;next:string}
export type Signals = {
  facts:Facts;children?:Child[]
  team:{last:number|null;year:number|null;formed?:string;rotations?:{origin:string;count:number}[];hires?:number|null;exits?:number|null;transfers?:number;outside?:number
    management?:{title:string;count:number;job:string;area:string;reports:number}[]
    capacity?:{original:number;increase:number;hires:number;leave:number;available:number
      roles:{label:string;slots:number;count:number;hires:number;leave:number;available:number}[]}
    levels?:number[];ladder?:{label:string;count:number;levels:number[];path?:number[]}[]}
  run:{level:string;trend:Period[];change:number|null;yearChange:number|null;rank:number|null;peers:number
    leave:number|null;lastLeave:number|null;follow?:[string,string,number,number][];extra:number|null}
  work:{met:number;due:number;upcoming:number;gap?:number;overlap?:string;until?:string;owner?:string;backup?:string
    annual?:(YearPair&{path:number[]})[]
    initiatives?:(YearPair&{group:string;kind:'基础'|'应用'})[]
    priorities?:{label:string;direction:string;due:string;count:number;path:number[]}[]
    handoffs?:{sender:string;receiver:string;due:string;requiredBy:string;condition:string}[]
    checks?:string[];required?:number;direction?:string;goal?:string;period?:string;specialty?:string[];
    items?:[string,string,string,string][];coverage?:[string,number][]}
}
export type OpenDetail=(tab:number,table?:string)=>void
export const num=(n:number|null)=>n==null?'—':n.toLocaleString('zh-CN',{maximumFractionDigits:2})
export const rate=(n:number|null)=>n==null?'—':n.toFixed(1)+'%'
export const share=(n:number,total:number)=>total>0?Number((n*100/total).toFixed(1))+'%':'—'
export const point=(n:number|null)=>n==null?'—':Math.abs(n)<.05?'持平':(n>0?'升 ':'降 ')+num(Math.abs(Number(n.toFixed(1))))+' 个百分点'
export const shift=(n:number|null)=>n==null?'—':n===0?'持平':(n>0?'↑ 增加 ':'↓ 减少 ')+Math.abs(n)+' 人'
export const day=(date:string)=>Number(date.slice(5,7))+' 月 '+Number(date.slice(8,10))+' 日'
export function ranked<T>(list:T[],score:(x:T)=>number){
  return [...list].sort((a,b)=>score(b)-score(a))
}
export const roleName=(label:string)=>label.replace(/^人工智能(?=产品经理|应用工程师|评测工程师)/,'').replace(/工程师$/,'岗')
// Assess the immediate reporting level. Department evidence stops at roles, never calendar owners.
export function diagnose(s:Signals,count:number){
  const {facts:f,work:w,team,run}=s
  const children=s.children??[]
  const roles=children.length?[]:f.roles??[]
  const change=team.last==null?null:count-team.last
  const year=team.year==null?null:count-team.year
  const now=run.trend.at(-1)?.[1]??null
  const difference=now==null||f.groupRate==null?null:now-f.groupRate
  const gap=f.slots-f.frozen-count
  const missed=Math.max(0,w.due-w.met)
  const travel=ranked(children,c=>c.facts.frequent)[0]
  const misaligned=ranked(children.filter(c=>c.facts.over&&c.facts.short),c=>c.facts.short+c.facts.over)[0]
  const vacancy=ranked(children,c=>c.facts.short)[0]
  const senior=ranked(children.filter(c=>c.count>=8),c=>c.facts.ages[2]/c.count)[0]
  const older=ranked(roles.filter(c=>c.n>=5&&c.young===0&&c.senior>=2),c=>c.senior/c.n)[0]
  const ageFlag=count>=8&&f.ages[2]/count>=.4&&f.ages[0]/count<.2
  const clustered=senior&&senior.facts.ages[2]/senior.count>=.4&&senior.facts.ages[0]/senior.count<.2
  const units=children.length?children.map(c=>({name:c.label,n:c.count,...selectFacts(c.facts)})):
    roles.map(r=>({name:roleName(r.label),n:r.n,...selectFacts(r)}))
  const sole=roles.find(r=>r.critical&&r.n===1)
  const thin=roles.find(r=>r.critical&&r.n>=2&&r.verified<2)
  const lacks=ranked(units.filter(r=>r.short>0),r=>r.short)
  const excess=ranked(units.filter(r=>r.over>0),r=>r.over)
  const lack=lacks[0], extra=excess[0]
  const pair=misaligned?misaligned.label+'缺编 '+misaligned.facts.short+' 人，超编 '+misaligned.facts.over+' 人':''
  const mix=pair||[lack&&lack.name+'缺编 '+lack.short+' 人',extra&&extra.name+'超编 '+extra.over+' 人'].filter(Boolean).join('，')
  const balanced=roles.length>0&&roles.reduce((n,r)=>n+r.n,0)===count&&count>0&&!f.short&&!f.over&&gap===0&&
    roles.every(r=>!r.short&&!r.over&&r.slots-(r.frozen??0)===r.n)
  const coverage=thin?roleName(thin.label)+'仅 '+thin.verified+' 人有独立履职记录':
    sole?roleName(sole.label)+'仅 1 人在岗':''
  const structure=mix||(balanced?roles.length+' 类岗位均满编':count===0?'暂无在岗记录':
    gap>0?'可用编制空缺 '+gap+' 人':gap<0?'超出可用编制 '+(-gap)+' 人':'在岗与可用编制总量相符')
  const teamNote=mix||[structure,coverage||(clustered?senior.label+'需核对后备':'')].filter(Boolean).join(' · ')
  const pressure=ranked(units.filter(r=>r.n>0&&r.high>0&&r.high<=r.n),r=>r.high/r.n)[0]
  const sustained=ranked(units.filter(r=>r.sustained>0),r=>r.sustained)[0]
  const highNote=pressure?pressure.name+'高负荷 '+pressure.high+' / '+pressure.n+' 人，占 '+share(pressure.high,pressure.n):
    sustained?sustained.name+'持续高负荷 '+sustained.sustained+' 人':travel?.facts.frequent?travel.label+'频繁出差 '+travel.facts.frequent+' 人':
    f.high?'本月 '+f.high+' 人高负荷':'本月未见高负荷'
  const points=pressure&&count&&f.high<=count?Number((100*(pressure.high/pressure.n-f.high/count)).toFixed(1)):0
  const pressureText=pressure&&points>0?pressure.name+'高负荷占比高于'+(children.length?'本组织':'部门')+'平均值 '+points+' 个百分点':highNote
  const late=ranked(children.filter(c=>c.due>c.met),c=>c.due-c.met)[0]
  const next=ranked(children.filter(c=>c.upcoming>0),c=>c.upcoming)[0]
  const workNote=late?late.label+'有 '+(late.due-late.met)+' 项未按期验收':
    missed?missed+' 项未按期验收':next?next.label+'下月交付 '+next.upcoming+' 项':
    w.direction||(!w.due?'本月没有到期工作':'本月全部按期验收')
  const workRisk=!!(late||missed)
  const link=late?.facts.short?late:undefined
  const evidence=link?link.label+'缺编 '+link.facts.short+' 人，同时有 '+(link.due-link.met)+' 项未按期验收':
    workRisk?workNote:w.due?'本月 '+w.due+' 项工作均按期验收':'本月没有到期工作'
  const reading=(!gap&&mix?'总量平衡，':'')+structure+'，'+evidence+'。'+pressureText+'。'
  function roleAction(){
    if(!units.length)return ''
    if(mix&&lack&&extra)return children.length?'按岗位核对缺口与富余，优先评估内部调配。':'先核对两岗技能能否互补，再决定转岗培养或补员。'
    if(lack)return '先核实'+lack.name+'的关键职责覆盖，再确定补员顺序。'
    if(extra)return '核对'+extra.name+'的岗位归属及可调配人选。'
    if(thin||sole)return '优先核实'+roleName((thin??sole)!.label)+'的后备人选。'
    if(pressure&&points>0)return '建议核实'+pressure.name+'是否持续高负荷，再评估人员需求。'
    if(sustained)return '结合连续三个月的负荷记录核实人员需求。'
    if(clustered||ageFlag||older)return '核实关键岗位接续安排。'
    return ''
  }
  return {change,year,now,difference,gap,missed,travel,misaligned,vacancy,senior,older,ageFlag,clustered,
    mix,teamNote,highNote,workRisk,workNote,structure,action:roleAction(),reading,pressure,sustained,units,
    pressureText,roleConcern:!!(mix||thin||sole)}
}
function selectFacts(x:Pick<Role,'short'|'over'|'high'|'sustained'|'verified'>){
  return {short:x.short,over:x.over,high:x.high,sustained:x.sustained,verified:x.verified}
}
