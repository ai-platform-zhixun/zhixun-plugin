import { deriveStructure } from './structure-review.ts'
// The snapshot is closed at November month end. A period delta is in points, a headcount delta is in people.
import { share, sum, type Staffing } from './staffing.ts'
export { share }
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
  label:string;path:number[];count:number;onDuty?:number;change:number;year:number|null;hires:number|null;exits:number|null;transfers:number
  due:number;met:number;upcoming:number;rate:number|null;delta:number|null;yoy:number|null;facts:Facts
}
type YearPair = {label:string;current:string;next:string}
export type ReviewEvidence={
  ages:[string,number,number,number,number,number,number,number,number][]
  skills?:[number,number,number,number,number,number]
  months?:[string,number,number,number,number,number][]
  pressure?:[string,number][]
  allocation?:[string,number,number|null][]
  project?:[string,number]|null
}
export type Signals = {
  department?:import('./department-report.ts').DepartmentEvidence
  review?:ReviewEvidence
  facts:Facts;children?:Child[]
  team:{staffing?:Staffing;last:number|null;year:number|null;formed?:string;rotations?:{origin:string;count:number}[];hires?:number|null;exits?:number|null;transfers?:number;outside?:number
    management?:{title:string;count:number;job:string;area:string;reports:number}[]
    capacity?:{original:number;increase:number;hires:number;leave:number;available:number
      roles:{label:string;slots:number;count:number;hires:number;leave:number;available:number}[]}
    levels?:number[];ladder?:{label:string;count:number;levels:number[];path?:number[]}[]}
  run:{day?:{date:string;demo?:boolean;present:number|null;leave:number|null;travel:number|null};level:string;trend:Period[];change:number|null;yearChange:number|null;rank:number|null;peers:number;positions?:[string,number,number][];yearAverage?:number|null;groupYear?:number|null;yearMonths?:number
    leave:number|null;lastLeave:number|null;follow?:[string,string,number,number][];extra:number|null}
  work:{conditions?:string[];met:number;due:number;upcoming:number;gap?:number;overlap?:string;until?:string;owner?:string;backup?:string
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
export const point=(n:number|null)=>n==null?'—':Math.abs(n)<.05?'持平':(n>0?'升 ':'降 ')+num(Math.abs(Number(n.toFixed(1))))+' 个百分点'
export const shift=(n:number|null)=>n==null?'—':n===0?'持平':(n>0?'↑ 增加 ':'↓ 减少 ')+Math.abs(n)+' 人'
export const day=(date:string)=>Number(date.slice(5,7))+' 月 '+Number(date.slice(8,10))+' 日'
export function ranked<T>(list:T[],score:(x:T)=>number){
  return [...list].sort((a,b)=>score(b)-score(a))
}
export const roleName=(label:string)=>label==='人工智能应用工程师'?'智能应用岗':label.replace(/^人工智能(?=产品经理|应用工程师|评测工程师)/,'').replace(/工程师$/,'岗')
const validCount=(n:number)=>Number.isSafeInteger(n)&&n>=0
export const fullCount=(levels:number[]|undefined,n:number):levels is number[]=>
  levels?.length===5&&levels.every(validCount)&&levels.reduce((a,b)=>a+b,0)===n
const knownAges=(ages:number[],count:number)=>ages.length===3&&ages.every(validCount)&&ages.reduce((a,b)=>a+b,0)===count
const concentratedAges=(ages:number[],count:number)=>count>=8&&ages.length===3&&ages.every(validCount)&&
  ages.reduce((a,b)=>a+b,0)===count&&ages[2]/count>=.4&&(count-ages[1]-ages[2])/count<.2

// Use the same evidence in the first card, personnel detail and scoped answers.
export function staffingSignal(s:Signals,count:number){
  const {facts:f,team}=s
  const children=s.children??[]
  const roles=children.length?[]:f.roles??[]
  const validGrades=!!count&&fullCount(team.levels,count)
  const ladder=(team.ladder??[]).filter(r=>fullCount(r.levels,r.count)&&r.count>0&&(
    children.length?children.some(c=>c.label===r.label&&c.count===r.count):
      !roles.length||roles.some(c=>c.label===r.label&&c.n===r.count)))
  const gradeGap=validGrades?ranked(ladder.filter(r=>!r.levels[3]&&r.levels[4]&&
    (r.levels[1]||r.levels[2])&&!/^(初级|中级|高级)/.test(r.label)),r=>r.levels[4])[0]:undefined
  const senior=ranked(children.filter(c=>concentratedAges(c.facts.ages,c.count)),c=>c.facts.ages[2]/c.count)[0]
  const older=ranked(roles.filter(r=>r.n>=5&&r.young===0&&r.senior>=2&&r.senior<=r.n),r=>r.senior/r.n)[0]
  const ageFlag=concentratedAges(f.ages,count)
  const signal=(topic:'职级'|'年龄',text:string,alert:boolean)=>({topic,text,alert,gradeGap,senior,older,ageFlag})
  const policy=team.staffing
  if(policy?.reference&&sum(policy.bands)>0&&policy.bands[2]*100>sum(policy.bands)*(policy.reference[2]+5))
    return signal('职级','初级及以下占专业人员 '+share(policy.bands[2],sum(policy.bands)),true)
  if(gradeGap)return signal('职级',roleName(gradeGap.label)+'暂无中级人员',true)
  if(senior)return signal('年龄',senior.label+'45 岁及以上占 '+share(senior.facts.ages[2],senior.count),false)
  if(older)return signal('年龄',roleName(older.label)+'暂无 35 岁以下人员',false)
  if(ageFlag)return signal('年龄','45 岁及以上占 '+share(f.ages[2],count),false)
  if(!count)return signal('年龄','暂无在岗人员，配置待核',true)
  if(validGrades&&team.levels!.slice(2).every(n=>n>0))return signal('职级','高、中、初级均有人员',false)
  if(!knownAges(f.ages,count))return validGrades?signal('职级','中级人员占 '+share(team.levels![3],count),false):
    signal('年龄','年龄和职级分布待核',true)
  const occupied=roles.filter(r=>r.n>0)
  if(occupied.length&&occupied.every(r=>[r.young,r.n-r.young-r.senior,r.senior].filter(n=>n>0).length>=2))
    return signal('年龄','各岗均覆盖至少两个年龄段',false)
  if(children.length&&children.every(r=>knownAges(r.facts.ages,r.count)&&r.facts.ages.every(x=>x>0)))
    return signal('年龄','各'+(s.run?.level==='集团'?'单位':'部门')+'均覆盖三个年龄段',false)
  return signal('年龄',f.ages.every(n=>n>0)?'三个年龄段均有人员':'35 岁以下占 '+share(f.ages[0],count),false)
}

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
  const config=staffingSignal(s,count)
  const {older,ageFlag}=config
  const clustered=!!config.senior
  const senior=config.senior??ranked(children.filter(c=>c.count>=8),c=>c.facts.ages[2]/c.count)[0]
  const units=children.length?children.map(c=>({name:c.label,n:c.count,...selectFacts(c.facts)})):
    roles.map(r=>({name:roleName(r.label),n:r.n,...selectFacts(r)}))
  const lacks=ranked(units.filter(r=>r.short>0),r=>r.short)
  const excess=ranked(units.filter(r=>r.over>0),r=>r.over)
  const lack=lacks[0], extra=excess[0]
  const pair=misaligned?misaligned.label+'缺编 '+misaligned.facts.short+' 人，超编 '+misaligned.facts.over+' 人':''
  const mix=pair||[lack&&lack.name+'缺编 '+lack.short+' 人',extra&&extra.name+'超编 '+extra.over+' 人'].filter(Boolean).join('，')
  const empty=ranked(roles.filter(r=>r.n===0&&r.slots>(r.frozen??0)),r=>r.slots-(r.frozen??0))
  const unfilled=empty[0]
  const available=roles.filter(r=>r.slots>(r.frozen??0))
  const balanced=available.length>0&&roles.reduce((n,r)=>n+r.n,0)===count&&count>0&&!f.short&&!f.over&&gap===0&&
    roles.every(r=>!r.short&&!r.over&&r.slots-(r.frozen??0)===r.n)
  const status=balanced?available.length+' 类岗位均满编':count===0?'暂无在岗记录':
    gap>0?'可用编制空缺 '+gap+' 人':gap<0?'超出可用编制 '+(-gap)+' 人':
    f.short||f.over?'缺编 '+f.short+' 人，超编 '+f.over+' 人':'在册与可用编制总量相符'
  const structure=unfilled?roleName(unfilled.label)+(empty.length>1?'等 '+empty.length+' 类岗位':'缺 '+(unfilled.slots-(unfilled.frozen??0))+' 人，')+'无人到岗':mix||status
  const deputyGap=team.staffing?Math.max(0,team.staffing.planned-team.staffing.deputies):0
  const teamNote=deputyGap?(f.short?'岗位缺编 '+f.short+' 人，':'')+'副职缺 '+deputyGap+' 名':structure
  const roleConcern=!!(deputyGap||unfilled||mix||gap||!count||f.short||f.over)
  const transfer=team.transfers??0
  const flow=team.hires!=null&&team.exits!=null&&change===team.hires-team.exits+transfer
    ?'入职 '+team.hires+' 人，离职 '+team.exits+' 人'+(transfer?'，净调'+(transfer>0?'入 ':'出 ')+Math.abs(transfer)+' 人':''):''
  const pressure=ranked(units.filter(r=>r.n>0&&r.high>0&&r.high<=r.n),r=>r.high/r.n)[0]
  // Compare the share within each unit. A larger headcount alone is not a stronger case for extra posts.
  const sustained=ranked(units.filter(r=>r.sustained>0&&r.sustained<=r.n),r=>r.sustained/r.n)[0]
  const highNote=pressure?pressure.name+'高负荷 '+pressure.high+' / '+pressure.n+' 人，占 '+share(pressure.high,pressure.n):
    sustained?sustained.name+'持续高负荷 '+sustained.sustained+' 人':travel?.facts.frequent?travel.label+'频繁出差 '+travel.facts.frequent+' 人':
    f.high?'本月 '+f.high+' 人高负荷':'本月未见高负荷'
  const points=pressure&&count&&f.high<=count?Number((100*(pressure.high/pressure.n-f.high/count)).toFixed(1)):0
  const pressureText=pressure&&points>0?pressure.name+'高负荷占比高于'+(children.length?'本组织':'部门')+'平均值 '+points+' 个百分点':highNote
  const late=ranked(children.filter(c=>c.due>c.met),c=>c.due-c.met)[0]
  const next=ranked(children.filter(c=>c.upcoming>0),c=>c.upcoming)[0]
  const conditional=w.conditions?.length??0
  const workNote=conditional?conditional+' 项有条件通过'+(missed>conditional?'，另有 '+(missed-conditional)+' 项未按期验收':'') :late?late.label+'有 '+(late.due-late.met)+' 项未按期验收':
    missed?missed+' 项未按期验收':next?next.label+'下月交付 '+next.upcoming+' 项':
    w.direction||(!w.due?'本月没有到期工作':'本月全部按期验收')
  const workRisk=!!(late||missed)
  const link=ranked(children.filter(c=>c.due>c.met&&c.facts.short>0),c=>c.facts.sustained/(c.count||1))[0]
  const evidence=link?link.label+'缺编 '+link.facts.short+' 人，同时有 '+(link.due-link.met)+' 项未按期验收':
    workRisk?workNote:w.due?'本月 '+w.due+' 项工作均按期验收':'本月没有到期工作'
  const d=deriveStructure(s)
  const delivery=conditional?workNote:missed?missed+' 项未按期验收':w.due?w.due+' 项全部按期验收':'本月无到期工作'
  const ongoing=sustained?sustained.name+'有 '+sustained.sustained+' 人连续三个月高负荷':''
  let reading=(!gap&&mix?'总量平衡，':'')+(link?'':structure+'，')+evidence+'。'+pressureText+'。'
  let action=''
  const loadDecision=sustained?
    {analysis:ongoing+'，占该范围的 '+share(sustained.sustained,sustained.n)+'。',advice:'优先评估'+sustained.name+'的同专业调配空间。排除临时离岗影响后仍有长期缺口，再评估编制。'}:
    f.sustained>0?{analysis:'有 '+f.sustained+' 人连续三个月高负荷，现有汇总不能定位到岗位。',advice:'先按岗位确认压力分布，暂不据此调整部门编制。'}:
    pressure||f.high?{analysis:pressureText+'。单月高峰不足以证明存在长期缺口。',advice:'优先考虑短期调配，暂不新增常设岗位。'}:
    {analysis:highNote+'。',advice:units.length?'维持现有人员安排，不能把未达高负荷线的人数当作可外借人力。':'缺少岗位负荷对照，暂不判断人员余量。'}
  if(link){
    reading=evidence+'。'+(ongoing&&sustained?.name!==link.label?ongoing+'。':'')
    action='缺编与延期同时出现，尚不能确认二者有因果关系。若空缺岗位确实承担受影响的职责，优先使用已有空编调入同专业人员。'
  }else if(d&&(d.gaps.length||d.missing.length||d.managerIssue)){
    reading=d.structureOnly.analysis+'本月'+delivery+'。'
    action=d.structureOnly.advice
  }else if(d?.appGap&&d.app){
    const middle=d.app.levels[1]
    const capacity=gap>0?'可用编制尚余 '+gap+' 人':gap<0?'在册人数超出可用编制 '+(-gap)+' 人':'部门已满编'
    const pressureNote=d.app.sustained?'，该岗有 '+d.app.sustained+' 人连续三个月高负荷':''
    reading=(missed?'本月'+delivery+'。':'')+capacity+'，应优先补强智能应用岗的中级力量。该岗中级 '+middle+' 人，最低要求 '+(middle+d.appGap)+' 人'+pressureNote+'。'
    const option=d.scenario
    const evaluate=option?'先开展任职评估。若有 '+option.moves+' 人符合条件并转为中级，部门中级占比可从 '+share(d.actual[1],d.prof)+' 升至 '+share(option.after[1],d.prof)+'，岗位和部门均可达标。':'优先通过内部培养或同专业调配补足智能应用岗中级人员。'
    action=evaluate+(gap>0?'优先使用现有空编。':'内部调配后仍有长期缺口，再考虑增编。')
  }else if(d?.changes.length){
    reading=d.grades.analysis+'本月'+delivery+'。'
    action=d.grades.advice
  }else if(config.gradeGap){
    reading=roleName(config.gradeGap.label)+'已有高级或专家和初级人员，中级职级出现空档。现有记录不能判断是否缺人。'
    action='对照该岗中级职责与任职标准，优先从内部培养或同专业调配中补足。'
  }else if(mix&&lack&&extra)action='先比较缺编和超编岗位的专业要求，技能匹配时优先内部调配。'
  else if(lack)action='先区分'+lack.name+'的长期空缺和阶段性需求。确有常态缺口时优先使用现有空编，内部无合适人选再招聘。'
  else if(extra)action='区分临时支援和长期超编，只有专业要求匹配才考虑向其他空岗调配。'
  else if(conditional){
    reading=workNote+'。有条件通过的事项已按时完成，尚不能推断专业能力不足。'
    action='先落实验收条件，涉及专业难点时再协调技术支持。'
  }else if(workRisk){
    reading=evidence+'。'+(ongoing?ongoing+'。':'')+'仅凭延期无法认定专业能力不足。'
    action=sustained?loadDecision.advice:'延期不足以支持增编。若同一岗位长期承压，再评估内部调配和专业培养需求。'
  }else if(sustained){
    reading=delivery+'。'+(pressure&&pressure.name!==sustained.name&&points>0?pressureText+'，':'')+loadDecision.analysis
    action=(pressure&&pressure.name!==sustained.name&&points>0?pressure.name+'本月压力较集中。':'')+loadDecision.advice
  }else if(f.sustained>0||pressure||f.high)action=loadDecision.advice
  else if(!count||!units.length){
    reading='当前缺少可比较的岗位人数和工作负荷，无法判断人力是否充足。'
    action='暂不调整人员配置。'
  }else if(gap)action='按岗位区分临时占用与常态职责，人员总量差额不能直接作为调整编制的依据。'
  else action='维持现有人员配置。新增长期职责时，优先评估同专业岗位的承接能力。'
  return {loadDecision,change,year,now,difference,gap,missed,travel,misaligned,vacancy,senior,older,ageFlag,clustered,
    empty,mix,teamNote,highNote,workRisk,workNote,structure,action,reading,pressure,sustained,units,
    pressureText,roleConcern,config,flow}
}
function selectFacts(x:Pick<Role,'short'|'over'|'high'|'sustained'|'verified'>){
  return {short:x.short,over:x.over,high:x.high,sustained:x.sustained,verified:x.verified}
}
