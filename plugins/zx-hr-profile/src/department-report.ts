import {defaultTags,labelGroups} from './knowledge/department-tags.ts'
import {lacksAdvancedSkill} from './skill-coverage.ts'
import type {Signals} from './org-reading.ts'
import type {WorkSummary} from './work-priorities.ts'
import {deriveStructure,shortRole,type Review} from './structure-review.ts'
import {skillRows} from './review-evidence.ts'

type Triple=[string,number,number]
export type DepartmentEvidence={
 experience:number[]; education:[string,string,number][];fit:[string,number,number,number][];employment:[string,number][]
 required:[string,string,number][];ext:Triple[];extraPeople:number;concentration:[number,number][]
 jobRates:[string,number][];tripMax:number;rank:number[];load:[string,string,(number|null)[]][];periods:string[]
 time:[string,string,boolean,string,number][];leave:Triple[]
}
export type Criteria={tags?:string[];rankPercent?:number;rankMonths?:number;fresh?:number;young?:number;standard?:Record<string,number[]>;load?:number;leave?:number
 personal?:number;duration?:number;durationLong?:number;tripLimit?:number;planGap?:number;coordination?:number;expertMin?:number
 ratio?:number[];min?:number;tolerance?:number;scope?:boolean;role?:string
 requiredJobs?:string[];quotas?:Record<string,number>;chief?:number;deputy?:number;firstBand?:number;band?:number;baseManagers?:number;increment?:number}
export const defaults={rankPercent:10,rankMonths:3,fresh:25,young:50,load:110,leave:20,personal:110,duration:3,durationLong:6,tripLimit:3,planGap:30,coordination:30,expertMin:1}
export type Row=[string,...number[]]
export type Panel={tab:number;id:string;area:string;name:string;kind:'bars'|'heat'|'compare'|'ring'|'tiles'|'trend'|'stack'|'table'
 labels:string[];rows:Row[];keys:string[];title:string;analysis:string;advice:string;rankRule?:{flagged:boolean;percent:number;months:string[];peers:number;limit:number};highlight?:string[];detail?:string[];fact?:string}
export const tabs=['','组织结构','人员配置','组织能力','工作投入']
const pct=(a:number,b:number)=>b>0?+(100*a/b).toFixed(1):0
const signed=(v:number)=>(v>0?'+':'')+Number(v.toFixed(1))
const sum=(a:number[])=>a.reduce((v,n)=>v+n,0)
const uniq=(a:string[])=>Array.from(new Set(a))
function people(s:Signals,e:DepartmentEvidence,d:Review,c:typeof defaults):Panel[]{
 const f=s.facts,[a,b,h,k,trained,senior,app,external,rotated,moved]=e.experience
 const young=pct(f.ages[0],d.policy.count),fresh=pct(d.fresh,d.prof)
 const majors=uniq(e.education.map(x=>x[1])).map((m):Row=>[m,sum(e.education.filter(x=>x[1]===m).map(x=>x[2]))]).sort((a,b)=>b[1]-a[1])
 const masters=sum(e.education.filter(x=>x[0].includes('硕士')).map(x=>x[2]))
 const all=sum(majors.map(x=>x[1]))
 const flow=s.team.capacity
 const make=(area:string)=> (p:Omit<Panel,'tab'|'area'>):Panel=>({tab:2,area,...p})
 const mix=make('年龄与新老搭配'), talent=make('人才梯队与专业背景'), fit=make('人员来源与人岗适配'), stability=make('人员稳定与构成')
 return [
 mix({id:'ages',name:'年龄结构',kind:'stack',labels:['35 岁以下','35 至 44 岁','45 岁及以上'],rows:d.jobs.map(j=>[j.name,j.young,j.n-j.young-j.senior,j.senior]),keys:[],
 title:f.ages[0]*100>c.young*d.policy.count?'队伍整体年轻，岗位分布各有差异':'各年龄段分布需要结合岗位看',analysis:'在册 '+d.policy.count+' 人中，35 岁以下占 '+young+'%，年轻型参考线为 '+c.young+'%。年龄和工作经验不能互相替代。',advice:'按专业经历安排分工，避免对年轻员工统一安排入门培训。'}),
 mix({id:'tenure',name:'新老人员搭配',kind:'stack',labels:['近三年入集团','更早入集团'],rows:d.jobs.map(j=>[j.name,j.recent,sum(j.levels)-j.recent]),keys:d.staffAlert?['fresh']:[],
 title:d.staffAlert?'新入职人员储备低于部门要求':'集团新人中也有经验丰富的人员',analysis:'专业人员中近三年入集团 '+d.fresh+' 人，占 '+fresh+'%，部门下限 '+c.fresh+'%。其中 '+trained+' 人已工作满五年。',advice:d.staffAlert?'在后续补员及轮岗时给新入职人员保留合适岗位。':'区分业务熟悉和专业入门需求，已有经验人员重点熟悉交易业务。'}),
 talent({id:'pipeline',name:'人才梯队',kind:'bars',labels:['从业人数'],rows:[['不满 3 年',a],['3 至不足 5 年',b],['5 至不足 10 年',h],['10 年及以上',k]],keys:[],
 title:b?'不同从业阶段均有人员储备':'从业 3 至不足 5 年这一档为空',analysis:'初级人员中有 '+senior+' 人工作已满十年，智能应用岗占 '+app+' 人。年限空档不能直接说明人才断层。',advice:'结合原专业经历和现岗表现，识别具备更大职责承接潜力的人员。'}),
 talent({id:'education',name:'学历与专业背景',kind:'bars',labels:['最近完成学业 · 人'],rows:majors,keys:[],title:'专业背景覆盖 '+majors.length+' 个方向',analysis:'有已结束学段记录 '+all+' 人，其中 '+masters+' 人的最近学段为硕士研究生。'+(majors[0]?.[0]??'')+'等专业可提供不同的技术视角。',advice:'金融与技术交叉岗位同时参考业务实践，允许相关工作经历补充专业背景。'}),
 fit({id:'origins',name:'工作经历与人员来源',kind:'bars',labels:['经历人数 · 可重叠'],rows:[['有外部经历',external],['有轮岗经历',rotated],['有调动经历',moved]],keys:[],title:'跨岗位经验是内部用人线索',analysis:d.prof+' 名专业人员中有 '+external+' 人登记过外部经历，'+rotated+' 人有轮岗记录。调动、轮岗与外部经历可能重叠。',advice:'按原专业方向选择跨部门交流人选，区分首次接触集团业务与首次接触专业工作。'}),
 fit({id:'fit',name:'人岗适配',kind:'table',labels:['专业人数','外部经历','同岗位族'],rows:e.fit.map(([j,n,same,ext])=>[shortRole(j),n,ext,same]),keys:[],
 title:'相关经历可补充岗位匹配依据',analysis:'有 '+sum(e.fit.map(r=>r[2]))+' 人具备与现岗同岗位族的外部经历。其他人员可能在集团内积累了相应经验。',advice:'对照岗位说明书检查任职经历、专业和资格的替代条件。没有明确要求的项目不判为不匹配。'}),
 stability({id:'flow',name:'人员流动与稳定性',kind:'compare',labels:['上月','当前'],rows:[['在册人数',s.team.last??0,d.policy.count],...(flow?.roles??[]).map((j):Row=>[shortRole(j.label),j.count-j.hires,j.count])],keys:[],
 title:s.team.formed?'新设部门需区分组建与人员流动':'按人员进出区分净变化',analysis:'本期在册较上月变化 '+signed(d.policy.count-(s.team.last??d.policy.count))+' 人。'+(flow?'其中新入职 '+flow.hires+' 人。':'')+'组织调整会重置当前任职时间。',advice:'结合调入调出记录观察关键岗位是否频繁换人，避免把新设岗位视为人员不稳定。'}),
 stability({id:'mix',name:'队伍基本构成',kind:'table',labels:['人数','占在册 %'],rows:[['男性',f.men,pct(f.men,d.policy.count)],['女性',f.women,pct(f.women,d.policy.count)],...(f.party==null?[]:[['党员',f.party,pct(f.party,d.policy.count)] as Row]),...e.employment.map(([k,n]):Row=>[k,n,pct(n,d.policy.count)])],keys:[],title:'按部门在册范围查看队伍构成',analysis:'性别、用工形式与党员人数分别汇总，各项不可相加。党员统计只到部门。',advice:'用于了解队伍构成和安排员工服务，保留小群体隐私。'})]
}

function ability(s:Signals,e:DepartmentEvidence,w:WorkSummary,c:typeof defaults & Criteria):Panel[]{
 const rows=skillRows(s).map(r=>{
   const lines=s.team.staffing?.posts?.find(p=>shortRole(p.label)===r.job)?.register?.filter(x=>x[0]===r.name)??[]
   const gaps=[0,0,0],levels=c.standard?.[r.job]??[1,2,2]
   for(const [,band,,...bins] of lines)gaps[band]+=sum(bins.slice(0,levels[band]))
   const below=sum(gaps)
   const advanced=lacksAdvancedSkill(r.job,r.name,r.senior,r.seniorKnown,r.expert,c.expertMin)
   return {...r,lines,gaps,below,advanced,key:r.job+' · '+r.name}
 })
 const pending=rows.filter(r=>r.below||r.advanced).sort((a,b)=>Number(b.advanced)-Number(a.advanced)||b.below-a.below)
 const under=pending.filter(r=>r.below), keys=under.map(r=>r.key)
 const app=rows.find(r=>r.advanced), model=under.find(r=>r.name==='模型评测')
 const development=rows.find(r=>r.job==='智能应用岗'&&r.name==='智能应用开发')
 const tiers:Row[]=(development?.lines??[]).map(([,band,,...bins])=>[['初级及以下','中级','高级及以上'][band],...bins])
 const total=sum(rows.map(x=>x.total)),bad=sum(rows.map(x=>x.below)),unknown=sum(rows.map(x=>x.missing))
 const empty=e.required.filter(x=>!x[2]),top=e.ext.filter(a=>a[2]>0)
 const shared=w.skills.filter(x=>pending.some(r=>r.name===x.name)).sort((a,b)=>b.tasks.length-a.tasks.length)
 const common=shared[0]
 const titles=['组织能力全貌','专业能力匹配','专业人才储备','组织发展潜力']
 function panel(i:number,p:Omit<Panel,'tab'|'area'>):Panel{return {tab:3,area:titles[i],...p}}
 return [
 panel(0,{id:'ability',name:'核心能力画像',kind:'heat',labels:['了解','熟悉','熟练','精通'],rows:rows.map(r=>[r.name,...r.bins]),keys:[],title:'从 '+rows.length+' 项岗位必需技能看专业力量',analysis:'按对应岗位登记，'+rows.slice().sort((a,b)=>b.bins[3]-a.bins[3]).slice(0,2).map(r=>r.name+'有 '+(r.bins[2]+r.bins[3])+' 人达到熟练及以上').join('，')+'。',advice:'从已有优势领域选择专业交流人选，分配职责时再看具体职级要求。'}),
 panel(0,{id:'coverage',name:'能力需求覆盖',kind:'ring',rows:[['已有登记',e.required.length-empty.length],['未见登记',empty.length]],labels:['所需技能'],keys:[],title:'岗位要求的 '+e.required.length+' 项技能中已有 '+(e.required.length-empty.length)+' 项登记',analysis:empty.length?'未见登记的有 '+empty.map(x=>x[0]+'（'+x[1]+'）').join('、')+'。登记覆盖与达到岗位标准分别判断。':'各项要求均有相应登记。',advice:'先对照技能别名和业务方向，优先项未登记不直接判断缺人。',detail:e.required.map(([n,k,v])=>n+' · '+k+' · '+v+' 人')}),
 panel(1,{id:'register',name:'岗位能力匹配',kind:'stack',labels:['达到参考','低于参考','未登记'],rows:rows.map(r=>[r.name,r.total-r.below-r.missing,r.below,r.missing]),keys,
 title:model?'模型评测能力仍不完善':bad?'部分岗位技能低于职级参考':'已登记的技能达到岗位参考',
 analysis:(model?model.job+'中有 '+model.below+' 人的模型评测登记低于参考。':'')+'共 '+total+' 项人岗技能对照，低于参考 '+bad+' 项，未登记 '+unknown+' 项。'+(bad?'同一人可能涉及多个技能。':''),
 advice:model?'加强模型评价指标设计与质量分析力量，统筹算法和评测岗位的专业分工。':bad?'按下方差距明细安排同专业支持，结合实际成果评定。':'按岗位分级要求持续观察。',detail:under.map(r=>r.key+' · 低于参考 '+r.below+' 人')}),
 panel(1,{id:'skill-grade',name:'职级能力匹配',kind:'heat',labels:['初级','中级','高级及以上'],rows:rows.map(r=>[r.name,...r.gaps]),keys:[],highlight:under.map(r=>r.name),
 title:'按职级查看低于参考的人数',analysis:model?'模型评测差距中，中级及以上有 '+(model.gaps[1]+model.gaps[2])+' 人。技能差异不能用职级高低解释。':'对照每个岗位各职级适用的最低技能水平，缺登记不计入差距。',advice:'把技能差异与专业方向、实际成果对照，避免依据自评直接调整职级。'}),
 panel(2,{id:'advanced',name:'专业能力梯队',kind:'heat',labels:['了解','熟悉','熟练','精通'],rows:tiers,highlight:app?['高级及以上']:[],keys:app?[app.key]:[],
 title:app?'智能应用开发缺少高级能力':'智能应用开发高级能力覆盖',analysis:app?'智能应用岗 '+app.senior+' 名高级及以上人员中，'+app.expert+' 人自评精通开发，参考下限 '+c.expertMin+' 人。基础开发有人承担，复杂场景的专业储备偏薄。':'只对设置了精通人数下限、且高级人员已完整登记的技能判断缺口。',advice:app?'补充或培养能负责复杂智能应用架构设计与性能优化的核心骨干。':'结合项目成果维持不同层次的专业分工。'}),
 panel(2,{id:'concentration',name:'关键能力集中度',kind:'bars',labels:['熟练及以上人数'],rows:rows.map(r=>[r.name,r.bins[2]+r.bins[3]]),keys:[],
 fact:e.concentration.map(([k,n])=>n+' 人有 '+k+' 项技能达到熟练及以上').join('，'),title:'按人去重观察多项技能集中情况',analysis:e.concentration.map(([k,n])=>n+' 人有 '+k+' 项本岗必需技能达到熟练及以上').join('，')+'。单项人数不能相加为团队人数。',advice:'对高水平登记集中在一人的技能安排经验共享，未设覆盖下限时不判短缺。'}),
 panel(3,{id:'additional',name:'复合能力储备',kind:'tiles',labels:['熟练及以上人数'],rows:top.slice(0,6).map(r=>[r[0],r[2]]),keys:[],
 fact:'额外登记 '+e.ext.length+' 项，其中 '+top.length+' 项有人达到熟练及以上。',title:e.extraPeople+' 人具备额外的熟练技能',analysis:'扣除全部岗位已列技能后，按编号还有 '+e.ext.length+' 项额外登记，其中 '+top.length+' 项有人自评熟练及以上。',advice:'开展知识工程或模型训练前，先从已有相关技能的人员中寻找内部人选。',detail:e.ext.map(([n,a,b])=>n+' · '+a+' 人登记，'+b+' 人熟练及以上')}),
 panel(3,{id:'support',name:'业务发展能力支撑',kind:'bars',labels:['关联重点工作数'],rows:w.skills.map((x):Row=>[x.name,x.tasks.length]).sort((a,b)=>b[1]-a[1]).slice(0,6),keys:[],title:common?common.name+'影响 '+common.tasks.length+' 项重点工作':'按工作方向对照人才储备',
 analysis:common?'涉及'+common.tasks.join('、')+'。多项工作共同依赖该能力，补强后能支持多个方向。':'工作需求与岗位技能按名称关联，未匹配时先核对名称。',advice:'先利用内部专业储备，再结合工作规模考虑调整岗位标准。',detail:w.skills.map(x=>x.name+' · '+x.tasks.join('、')+' · '+(e.required.some(r=>r[0]===x.name)?'岗位已列':e.ext.some(r=>r[0]===x.name)?'有额外登记':'未匹配同名技能'))})]
}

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
 if(!d||!e||!d.smart||!s.review?.months?.length||s.review.months.length<2||!e.load.length||!e.periods.length||!d.prof)return
 const hours=workload(s,e,c)
 const items=[...people(s,e,d,c),...ability(s,e,work,c),...hours.items]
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
     skills.set(key,skills.has(key)?skills.get(key)+'，高级能力不足':item)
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
 return {s,items,issues,counts,hours,d,insight,c,briefs:summaries(s,d,work,c,items,counts,hours.lasting)}
}
export type Report=NonNullable<ReturnType<typeof departmentReport>>
