import {staffPanels} from './staff-panels.ts'
import type {StaffData,PersonnelRules} from './staff-rules.ts'
import {defaultTags,labelGroups} from './knowledge/department-tags.ts'
import {capabilityPanels,type Skill} from './capability-panels.ts'
import type {Signals} from './org-reading.ts'
import type {WorkSummary} from './work-priorities.ts'
import {deriveStructure,shortRole,type Review} from './structure-review.ts'

type Triple=[string,number,number]
export type DepartmentEvidence={
 staff:StaffData
 experience:number[]; education:[string,string,number][];fit:[string,number,number,number][];employment:[string,number][]
 required:[string,string,number][];ext:Triple[];extraPeople:number;concentration:[number,number][]
 jobRates:[string,number][];tripMax:number;rank:number[];load:[string,string,(number|null)[]][];periods:string[]
 time:[string,string,boolean,string,number][];leave:Triple[]
}
export type Criteria=PersonnelRules & {skillMin?:Record<string,number>;strategyMin?:Record<string,number>;tags?:string[];rankPercent?:number;rankMonths?:number;fresh?:number;young?:number;standard?:Record<string,number[]>;load?:number;leave?:number
 personal?:number;duration?:number;durationLong?:number;tripLimit?:number;planGap?:number;coordination?:number;expertMin?:number
 ratio?:number[];min?:number;tolerance?:number;scope?:boolean;role?:string
 requiredJobs?:string[];quotas?:Record<string,number>;chief?:number;deputy?:number;firstBand?:number;band?:number;baseManagers?:number;increment?:number}
export const defaults={rankPercent:10,rankMonths:3,fresh:25,young:50,load:110,leave:20,personal:110,duration:3,durationLong:6,tripLimit:3,planGap:30,coordination:30,expertMin:1}
export type Row=[string,...number[]]
export type Panel={skills?:Skill[];tab:number;id:string;area:string;name:string;kind:'bars'|'heat'|'compare'|'ring'|'tiles'|'trend'|'stack'|'table'
 comparison?:[string,number][];labels:string[];rows:Row[];keys:string[];title:string;analysis:string;advice:string;rankRule?:{flagged:boolean;percent:number;months:string[];peers:number;limit:number};highlight?:string[];detail?:string[];fact?:string}
export const tabs=['','组织结构','人员配置','组织能力','工作投入']
const pct=(a:number,b:number)=>b>0?+(100*a/b).toFixed(1):0
const signed=(v:number)=>(v>0?'+':'')+Number(v.toFixed(1))
const sum=(a:number[])=>a.reduce((v,n)=>v+n,0)
const uniq=(a:string[])=>Array.from(new Set(a))
function workload(s:Signals,e:DepartmentEvidence,c:typeof defaults){
 const high=(n:number|null)=>n!=null&&n>c.personal
 const streaks=e.load.map(([job,grade,series])=>{
   let n=0
   while(n<series.length&&high(series[n])&&(!n||Date.parse(e.periods[n-1]+'-01')-Date.parse(e.periods[n]+'-01')<=31*86400000))n++
   return {job:shortRole(job),grade,n,series}
 }).sort((a,b)=>b.n-a.n)
 const longest=streaks[0]?.n??0, above=streaks.filter(x=>x.n),long=above.filter(x=>x.n>=c.duration)
 const groups=(k:'job'|'grade')=>uniq(streaks.map(r=>r[k])).map((name):Row=>{
   const group=streaks.filter(r=>r[k]===name)
   const hot=group.filter(r=>r.n).length
   return [name,group.length,hot,pct(hot,group.length)]
 }).sort((a,b)=>b[3]-a[3])
 const jobs=groups('job'),grades=groups('grade')
 const [mon,last]=e.periods
 const leaders=s.run.positions??[]
 const included=([,position,size]:[string,number,number])=>size>1&&position>0&&position<=Math.ceil(size*c.rankPercent/100)
 const current=leaders.find(([m])=>m===mon)
 const ranked=!!current&&included(current)
 const flaggedMonths=leaders.filter(included).map(([m])=>m)
 // Compare each month against its own cohort. A missing month breaks the run.
 const months=new Map(leaders.map(row=>[row[0],row]))
 const before=(m:string)=>new Date(Date.UTC(Number(m.slice(0,4)),Number(m.slice(5))-2,1)).toISOString().slice(0,7)
 const previous=before(mon)
 const prior=months.get(previous)
 let consecutive=0
 for(let m=mon;flaggedMonths.includes(m);m=before(m))consecutive++
 const sustained=consecutive>=c.rankMonths
 const entered=ranked&&last===previous&&prior&&prior[2]>1&&!included(prior)
 const increased=entered&&(s.run.change??0)>0
 const position=sustained?'负荷压力持续偏高，已连续 '+consecutive+' 个月处于重点关注范围':
   increased?'本月负荷压力加大，进入重点关注范围':
   consecutive>1?'连续 '+consecutive+' 个月处于负荷重点关注范围':
   ranked?'部门负荷处于集团重点关注范围':'部门饱和度超过关注线'
 const rankRule={limit:c.load,flagged:ranked,percent:c.rankPercent,months:flaggedMonths,peers:current?.[2]??0}
 const now=s.run.trend.at(-1)?.[1]
 const [prev,cur]=s.review!.months!.slice(-2)
 const compare=(label:string,i:number):Row=>[label,prev[i] as number,cur[i] as number]
 const month=+mon.slice(-2)+' 月', load=now!=null&&now>c.load
 const hotJobs=jobs.filter(j=>{const row=e.jobRates.find(r=>shortRole(r[0])===j[0]);return row&&row[1]>c.load})
 const rest=e.leave.filter(([,a,b])=>a*100>c.leave*b)
 const trips=s.facts.travel
 const plans=s.review?.allocation??[]
 const diff=plans.filter(([,n,t])=>t!=null&&t>0&&Math.abs(n-t)*100>c.planGap*t).sort((a,b)=>Math.abs(b[1]-b[2]!)-Math.abs(a[1]-a[2]!))
 function hours(m:string,mg:boolean,type:string,app=false){return sum(e.time.filter(([date,j,admin,t])=>m===date&&admin===mg&&type===t&&(!app||j==='智能应用岗')).map(r=>r[4]))}
 const agg=(m:string)=>hours(m,false,'管理协调')
 const team=(m:string)=>sum(e.time.filter(r=>r[0]===m&&!r[2]).map(r=>r[4]))
 const admin=team(mon)>0&&agg(mon)*100>team(mon)*c.coordination
 const items:Panel[]=[]
 const add=(area:string,p:Omit<Panel,'tab'|'area'>)=>items.push({...p,tab:4,area})
 const adjacent=prev[0]===previous&&cur[0]===mon
 const drop=adjacent&&cur[2]<prev[2]&&cur[3]<prev[3]&&(s.run.change??0)>0
 const explanation=!adjacent?'缺少相邻月份工时，暂无法判断压力变化。':
   drop?'可用工时减少 '+(prev[2]-cur[2])+' 小时，实际投入减少 '+(prev[3]-cur[3])+' 小时。可用工时降幅更大，导致饱和度上升。':
   '实际投入变化 '+signed(cur[3]-prev[3])+' 小时，可用工时变化 '+signed(cur[2]-prev[2])+' 小时。'
 const exposure=above.length?'本月 '+above.length+' 人高负荷'+(long.length?'，其中 '+long.length+' 人已持续 '+(long.length===1?longest+' 个月':c.duration+' 个月以上')+'。':'，尚未发现连续 '+c.duration+' 个月高负荷的人员。'):'本月无人超过个人负荷关注线。'
 const relief=long.length?'先为'+(long.length===1?long[0].job+'的':'')+'持续高负荷人员分担工作。':above.length?'先在同岗位内调配工作量，':''
 const advice=relief+(sustained?'按岗位核对长期可用工时，优先协调同专业支援，再评估人员缺口。':
   increased||load?'下月结合出勤和工作量复查负荷，若压力持续，再协调同专业支援。':'结合休假和实际工作量复查人员安排，避免仅凭排名判断缺编。')
 add('总体工作负荷',{id:'load',name:'集团饱和度排名',kind:'trend',rankRule,labels:['集团平均'],rows:s.run.trend.flatMap(([m,v]):Row[]=>v==null?[]:[[m,v]]),keys:load||ranked?['load']:[],
 title:position,analysis:explanation+exposure+(load?'部门饱和度已超过 '+c.load+'% 的关注线。':''),advice})
 add('总体工作负荷',{id:'cause',name:'工作负荷变化',kind:'compare',labels:['上月','本月'],rows:[compare('核实工时',3),compare('净应出勤',2),compare('其中加班',4)],keys:[],
 title:drop?'正常可用工时减少，放大了负荷压力':'对照正常可用时间与实际投入',analysis:'净应出勤变化 '+signed(cur[2]-prev[2])+' 小时，核实工时变化 '+signed(cur[3]-prev[3])+' 小时，已含批准加班。',advice:'按工作日和休假安排预估下月可用人力，避免仅凭饱和度推算补员数。'})
 add('人力投入分布',{id:'pressure',name:'岗位负荷分布',kind:'table',labels:['人数','超线','占比 %','饱和度 %'],rows:jobs.map(row=>[...row,+(e.jobRates.find(j=>shortRole(j[0])===row[0])?.[1]??0).toFixed(2)] as Row),keys:hotJobs.map(j=>j[0]),highlight:hotJobs.map(j=>j[0]),
 title:hotJobs.length?hotJobs.length+' 个岗位平均负荷超线':'岗位均值在关注线内',analysis:'共 '+hotJobs.length+' 个岗位平均饱和度超过 '+c.load+'%。'+(hotJobs.length?hotJobs:jobs).slice(0,2).map(j=>j[0]+' '+j[2]+' / '+j[1]+' 人超过个人关注线').join('，')+'。',advice:'涉及面广的岗位先评估短期支援，个别人员持续超线时优先分担工作。'})
 add('人力投入分布',{id:'gradeLoad',name:'职级与骨干负荷',kind:'table',labels:['人数','超线','占比 %'],rows:grades,keys:[],title:'小样本的高比例需结合人数看',analysis:grades.map(g=>g[0]+' '+g[2]+'/'+g[1]+' 人超线').join('，')+'。职级不能代替关键技能或骨干身份。',advice:'按当月实际职责比对同专业人员的压力，避免按职级平均分摊。'})
 add('员工关怀',{id:'care',name:'持续高负荷人员',kind:'heat',labels:e.periods.slice(0,6).reverse().map(t=>+t.slice(-2)+'月'),rows:e.periods.length?[
 ['超线人数',...e.periods.slice(0,6).map((_,i)=>streaks.filter(v=>high(v.series[i])).length).reverse()],
 ['持续超线',...e.periods.slice(0,6).map((_,i)=>streaks.filter(v=>v.series.slice(i,i+c.duration).filter(high).length===c.duration).length).reverse()]]:[],
 keys:long.length?['care']:[],title:long.length?long.length+' 人持续高负荷，'+long[0].job+'有人连续 '+longest+' 个月超线':'持续负荷未触发关怀线',
 analysis:month+'个人饱和度超过 '+c.personal+'% 的有 '+above.length+' 人，其中本月新增 '+above.filter(v=>v.n===1&&v.series[1]!=null).length+' 人。连续 '+c.duration+' 个月及以上 '+long.length+' 人，达到 '+c.durationLong+' 个月 '+long.filter(v=>v.n>=c.durationLong).length+' 人。',advice:long.length?'由部门负责人沟通休息安排，协调同专业人员分担工作，下月跟进压力是否缓解。':'观察短期高峰后的恢复情况，缺月不连续计入。'})
 const day=s.run.day
 const attendance=day&&day.present!=null&&day.leave!=null&&day.travel!=null?day.date.slice(5).replace('-',' 月 ')+' 日'+'，现场 '+day.present+' 人、休假 '+day.leave+' 人、出差 '+day.travel+' 人。':''
 add('员工关怀',{id:'travel',name:'出差与休假情况',kind:'table',labels:['上月','本月'],rows:[['出差次数',s.facts.previous,trips],['休假小时',s.run.lastLeave??0,s.run.leave??0]],keys:[...rest.map(r=>'leave'+r[0]),...(e.tripMax>=c.tripLimit?['trips']:[])],title:rest.length||e.tripMax>=c.tripLimit?'关注可用人力和休息安排':'出差与休假整体平稳',fact:attendance,analysis:month+'单人最多出差 '+e.tripMax+' 次。'+(rest.length?rest.map(r=>shortRole(r[0])).join('、')+'休假占比超过 '+c.leave+'%。':'暂无集中休假信号。'),advice:'出差期间的工作时间不重复扣除，休假仅用于安排岗位衔接。'})
 add('工作投入结构',{id:'allocation',name:'工作投入方向',kind:'compare',labels:['计划','实际'],rows:plans.filter(r=>r[2]!=null).map(([k,v,t])=>[k==='带教'?'指导同事':k,t!,v]),keys:diff.map(r=>r[0]),highlight:diff.map(r=>r[0]),
 title:diff.length?diff[0][0]+'投入'+(diff[0][1]<diff[0][2]!?'低于计划':'高于计划'):'各项投入在计划偏差范围内',
 analysis:diff.map(([k,v,t])=>k+'比计划 '+signed(v-t!)+' 小时，完成计划的 '+pct(v,t!)+'%。').join('')+'无计划基数的投入单列。',advice:diff.some(r=>r[0]==='学习'&&r[1]<r[2]!)?'为模型评测和应用开发保留专业学习时间，下月核对是否连续偏低。':'结合批准的计划调整核对实际投入，避免从单月差异推断原因。'})
 add('工作投入结构',{id:'coord',name:'专业人力使用',kind:'compare',labels:['上月','本月'],rows:[['专业人员协调',agg(last),agg(mon)],['管理人员协调',hours(last,true,'管理协调'),hours(mon,true,'管理协调')],['智能应用岗协调',hours(last,false,'管理协调',true),hours(mon,false,'管理协调',true)],['跨组织支援',hours(last,false,'跨组织支援'),hours(mon,false,'跨组织支援')]],keys:admin?['coordination']:[],fact:'专业人员协调占比 '+pct(agg(mon),team(mon))+'%',title:'专业人员协调占比 '+pct(agg(mon),team(mon))+'%',analysis:'专业人员协调时间变化 '+signed(agg(mon)-agg(last))+' 小时。同期智能应用岗研发工时变化 '+signed(hours(mon,false,'研发',true)-hours(last,false,'研发',true))+' 小时。两项变化不能直接认定为相互挤占。',advice:'明确哪些协调工作需要技术人员参与，集中处理共性沟通，保障核心研发时间。'})
 return {items,ranked,high:above.length,longest,lasting:long.length,appPressure:long.some(x=>x.job==='智能应用岗'),rest:rest.length}
}

type Brief={intro:string;scope:string;focus:string;count:number}
function summaries(s:Signals,d:Review,work:WorkSummary,c:Criteria & typeof defaults,items:Panel[],counts:number[],lasting:number):Brief[]{
 const tags=c.tags??defaultTags
 const group=(i:number)=>labelGroups[i].slice(1).filter(t=>tags.includes(t))
 const role=group(0)[0]?.replace(/型$/,'')??''
 const stage=group(2)[0]
 const traits:Record<string,string>={'创新型':'技术创新','专业密集型':'专业深度','人才培养型':'人才培养','复合能力型':'跨专业协作','协同型':'协同配合','执行型':'执行效率'}
 const expectations=group(1).map(t=>traits[t]).filter(Boolean).slice(0,2)
 const strategy=group(3).find(t=>t.endsWith('为主'))
 const position=(stage?'处于'+stage+'的':'')+role+'部门'+(expectations.length?'，注重'+expectations.join('和'):'')+(strategy?'，以'+strategy:'')
 const directions=work.groups.map(g=>g.name)
 const highlights=work.groups.flatMap(g=>g.items.map(x=>x.name))
 const portfolio=directions.length===5&&['应用建设','数据建设','模型建设','平台底座','算力建设'].every(x=>directions.includes(x))
 const remit=portfolio?'人工智能基础建设与应用试点':directions.slice(0,3).join('、')+(directions.length>3?'等方向':'')
 const mission=remit?'负责'+remit+(highlights.length?'，近期重点包括'+highlights.slice(0,2).join('、')+(highlights.length>2?'等':''):'')+'。':''
 const active=[1,2,3,4].filter(i=>counts[i]).sort((a,b)=>counts[b]-counts[a])
 const byTab=(i:number)=>items.filter(p=>p.tab===i&&p.keys.length)
 const focus=(i:number)=>byTab(i).map(p=>p.name).join('、')
 const status=(group:string)=>group?'主要关注'+group+'。':''
 const total=sum(counts)
 const p=d.policy,rate=s.run.trend.at(-1)?.[1]
 const priority=items.find(i=>i.id==='load')?.rankRule?.flagged
 const situation=[
   d.missing.length?'有必设岗位尚未设置':d.gaps.length?'部分岗位人数与编制不符':p.count===s.facts.slots?'核定编制已配齐':'',
   rate==null?'':(priority?'部门负荷需重点关注':rate>c.load?'部门负荷超过关注线':'整体负荷在标准以内')+(lasting?'，有 '+lasting+' 人持续高负荷':'')
 ].filter(Boolean).join('，')
 const grades=[...d.changes,...(d.appGap&&d.app?[d.app.name+d.targetLabel+'少 '+d.appGap+' 人']:[])]
 const structure=[d.missing.length?'岗位设置':'',d.gaps.length?'岗位编制':'',d.managerIssue?'管理人员配比':'',grades.length?'职级配置':''].filter(Boolean)
 const [rank,peers]=s.department!.rank
 const date=s.department!.periods[0]
 const mean=s.facts.groupRate
 const comparison=[s.run.change!=null?'比上月 '+signed(s.run.change)+' 个百分点':'',rate!=null&&mean!=null?'比集团平均 '+(rate>mean?'+':'')+(rate-mean).toFixed(2)+' 个百分点':''].filter(Boolean).join('，')
 const ability=items.find(i=>i.id==='register')!
 const gaps=byTab(3).map(p=>p.title)
 const attention=active.map(i=>tabs[i]+' '+counts[i]+' 项').join('、')
 return [
   {count:total,intro:position,scope:mission,focus:(situation?situation+'。':'')+status(attention)},
   {count:counts[1],intro:d.jobs.length+' 类专业岗位，核编 '+s.facts.slots+' 人，在册 '+p.count+' 人',scope:'管理人员实配 '+(p.heads+p.deputies)+' 人，上限 '+d.cap+' 人。',focus:status(structure.join('、'))+ (grades.length?grades.join('，')+'。':'')},
   {count:counts[2],intro:'在册人员中，35 岁以下占 '+pct(s.facts.ages[0],p.count)+'%',scope:d.prof+' 名专业人员中，近三年入集团 '+d.fresh+' 人，占 '+pct(d.fresh,d.prof)+'%。部门下限为 '+c.fresh+'%。',focus:status(focus(2))},
   {count:counts[3],intro:'按 '+ability.rows.length+' 项岗位必需技能对照各职级要求',scope:'岗位要求以外，另有 '+s.department!.extraPeople+' 人登记了熟练及以上技能。',focus:gaps.length?gaps.join('，')+'。':''},
   {count:counts[4],intro:rate!=null?+date.slice(-2)+' 月饱和度 '+rate+'%'+(priority?'，负荷需重点关注':peers&&rank?'，集团饱和度排名第 '+rank+' / '+peers+' 名':''):'当月工时记录不完整',scope:comparison?comparison+'。':'',focus:status(focus(4))}
 ]
}

export function departmentReport(s:Signals,work:WorkSummary,criteria:Criteria={}){
 const e=s.department
 const c={...defaults,...criteria}
 const d=deriveStructure(s,c)
 if(!d||!e?.staff||!d.smart||!s.review?.months?.length||s.review.months.length<2||!e.load.length||!e.periods.length||!d.prof)return
 const hours=workload(s,e,c)
 const items=[...staffPanels(s,d,c),...capabilityPanels(s,c),...hours.items]
 const flagged=(tab:number)=>items.filter(p=>p.tab===tab&&p.keys.length)
 const structure=[
   ...d.missing.map(name=>name+'尚未设岗'),
   ...d.gaps.map(j=>j.name+(j.short?'缺编 '+j.short:'超编 '+j.over)+' 人'),
   ...(d.managerIssue?['管理人员实配与标准不符']:[]),
   ...(d.changes.length?[d.changes.join('，')]:[]),
   ...(d.appGap&&d.app?[d.app.name+'缺少 '+d.appGap+' 名'+d.targetLabel+'人员']:[])
 ]
 // One capability concern can involve several skills and multiple charts.
 const skills=new Map<string,string>()
 for(const panel of flagged(3)){
   panel.keys.forEach((key,i)=>{
     const item=panel.id==='register'?panel.detail?.[i]??key:panel.title
     skills.set(key,skills.has(key)?skills.get(key)+'，高级能力不足':panel.id==='concentration'||panel.id==='support'?panel.name+' · '+key.slice(3):item)
   })
 }
 const issues=[[],structure,flagged(2).map(p=>p.title),Array.from(skills.values()),flagged(4).map(p=>p.title)]
 const counts=issues.map((rows,i)=>i===3?Number(rows.length>0):rows.length)
 const advanced=items.find(i=>i.id==='advanced')!.keys.length
 const linked=d.appGap&&d.app?.name==='智能应用岗'&&advanced
 const insight=linked?{
 title:'智能应用岗需要补强中级力量和高级开发能力',
 analysis:'该岗 '+d.app!.n+' 人中，'+d.targetLabel+'仅 '+d.targetCount+' 人，低于 '+d.minimum+' 人的要求。'+(hours.appPressure?'同一岗位还存在持续高负荷。':''),
 advice:(hours.appPressure?'先分担高负荷工作，':'')+(e.experience[6]?'结合实际开发成果，评估 '+e.experience[6]+' 名从业满十年的初级人员是否符合中级要求，':'评估内部调配的可行性，')+'再按工作量决定是否补员。'
 }:hours.appPressure&&advanced?{title:'智能应用岗的专业储备与持续压力需要一起看',analysis:'高级能力覆盖低于要求，上一已核月同岗位存在持续高负荷。两项证据只在岗位层面关联。',advice:'安排同专业支持，分别评估技能储备和可用工时。'}:undefined
 return {s,items,issues,counts,hours,d:{...d,staffCount:counts[2]},insight,c,briefs:summaries(s,d,work,c,items,counts,hours.lasting)}
}
export type Report=NonNullable<ReturnType<typeof departmentReport>>
