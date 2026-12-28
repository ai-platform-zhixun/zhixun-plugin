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
  label:string;path:number[];count:number;change:number;year:number;hires:number|null;exits:number|null;transfers:number
  due:number;met:number;upcoming:number;rate:number|null;delta:number|null;yoy:number|null;facts:Facts
}
type YearPair = {label:string;current:string;next:string}
export type Signals = {
  facts:Facts;children?:Child[]
  team:{last:number|null;year:number|null;hires?:number|null;exits?:number|null;transfers?:number;outside?:number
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
export function diagnose(s:Signals,count:number){
  const {facts:f,work:w,team,run}=s
  const children=s.children??[],roles=f.roles??[]
  const change=team.last==null?null:count-team.last
  const year=team.year==null?null:count-team.year
  const now=run.trend.at(-1)?.[1]??null
  const difference=now==null||f.groupRate==null?null:now-f.groupRate
  const gap=f.slots-f.frozen-count
  const missed=w.due-w.met
  const peak=ranked(children,c=>c.facts.high)[0]
  const busy=ranked(children,c=>c.facts.sustained)[0]
  const travel=ranked(children,c=>c.facts.frequent)[0]
  const pinch=ranked(children,c=>c.facts.conflicts)[0]
  const misaligned=children.find(c=>c.facts.over&&c.facts.short)
  const vacancy=ranked(children,c=>c.facts.short)[0]
  const lack=ranked(roles,r=>r.short)[0],surplus=ranked(roles,r=>r.over)[0]
  const senior=ranked(children.filter(c=>c.count>=8),c=>c.facts.ages[2]/c.count)[0]
  const older=ranked(roles.filter(c=>c.n>=5&&c.young===0&&c.senior>=2),r=>r.senior/r.n)[0]
  const ageFlag=count>=8&&f.ages[2]/count>=.4&&f.ages[0]/count<.2
  const clustered=senior&&senior.facts.ages[2]/senior.count>=.4&&senior.facts.ages[0]/senior.count<.2
  const nowGap=gap>0?'缺编 '+gap+' 人':gap<0?'超编 '+(-gap)+' 人':'编制已满'
  const mix=f.short&&f.over?'岗位缺编 '+f.short+' 人、超编 '+f.over+' 人':f.short?'岗位缺编 '+f.short+' 人':f.over?'岗位超编 '+f.over+' 人':''
  const teamNote=[
    mix,
    ageFlag?'年龄结构集中':clustered?senior.label+'需看梯队':f.critical&&!f.over?'关键岗缺 '+f.critical+' 人':!mix&&f.conflicts?'经办人排期重叠':''
  ].filter(Boolean).join(' · ')
  const loadNote=f.sustained?f.sustained+' 人连续三个月高负荷':f.frequent?f.frequent+' 人本月出差至少 3 次':
    f.high&&peak?peak.label+'高负荷 '+peak.facts.high+' 人':''
  const pressure=busy?.facts.sustained?busy:peak
  const rank=run.rank&&run.peers>1?'集团同类 '+run.rank+' / '+run.peers+' 名':''
  const highNote=[loadNote,rank].filter(Boolean).join(' · ')
  const task=f.conflict??f.late??(f.near?f.next:null)
  const workRisk=!!(f.conflicts||w.gap||missed)
  const workNote=f.conflicts?f.conflicts+' 项排期冲突'+(f.conflict?' · '+f.conflict[0]:''):
    w.gap?'同期缺 '+w.gap+' 名经办人':missed?missed+' 项未按期'+(task?' · '+task[0]:''):
    f.near&&task?day(task[1])+' 到期 · '+task[0]:w.due?'正常 · 本月均按期验收':'本月没有到期工作'
  const high=now==null?'本月投入待核':f.sustained?(pressure?pressure.label+' '+pressure.facts.sustained:f.sustained)+' 人持续高负荷':
    f.high?'本月 '+f.high+' 人高负荷':'本月未见高负荷'
  const structure=misaligned?misaligned.label+'存在岗位错配':
    lack?.short&&surplus?.over?lack.label+'缺 '+lack.short+' 人，'+surplus.label+'超 '+surplus.over+' 人':
    vacancy?.facts.short?vacancy.label+'有 '+vacancy.facts.short+' 个岗位名额待补':
    lack?.short?lack.label+'缺 '+lack.short+' 人':surplus?.over?surplus.label+'超 '+surplus.over+' 人':
    ageFlag?'45 岁及以上占 '+share(f.ages[2],count):clustered?senior.label+'年龄梯队集中':
    gap?nowGap:'在岗人数与可用编制相符'
  const work=f.conflicts?(pinch?pinch.label+' '+pinch.facts.conflicts:f.conflicts)+' 项工作拟派时间重叠':
    w.gap?'同期任务缺 '+w.gap+' 名经办人':missed?missed+' 项未按期验收':f.near?f.near+' 项一周内到期':
    w.due?'本月到期工作均按期验收':'本月没有到期工作'
  const action=f.conflicts||w.gap?'先核对授权和备选人，再确定交付排期。':
    f.short&&f.over?'先核对岗位要求与实际分工，再评估调配。':
    f.frequent?'核对出差期间的岗位替补。':missed?'逐项核对验收和补交日期。':
    ageFlag||older||clustered?'核对关键岗位的带教与接续安排。':f.sustained?'核对下月排班与休假安排。':''
  const same=misaligned&&misaligned===pinch&&misaligned===busy&&f.conflicts&&f.sustained
  const reading=same?misaligned.label+'有岗位缺编，也有岗位超编。'+misaligned.facts.sustained+' 人连续三个月高负荷，'+misaligned.facts.conflicts+' 项同期任务拟由同一人经办。':
    structure+'。'+high+'，'+work+'。'
  return {change,year,now,difference,gap,missed,peak,busy,travel,pinch,misaligned,vacancy,lack,surplus,senior,
    older,ageFlag,clustered,nowGap,mix,teamNote,highNote,workRisk,workNote,structure,action,
    reading}
}
