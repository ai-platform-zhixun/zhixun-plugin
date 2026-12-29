import {comparePeers,deficit,loadRate,midRate,peerTopics,type Peer,type Benchmark} from './peer-insights.ts'
import {deriveStructure,labels} from './structure-review.ts'
import {skillRows,workloadRows} from './review-evidence.ts'
import type {Report,Panel,Row} from './department-report.ts'
import type {Signals} from './org-reading.ts'
import type {WorkSummary} from './work-priorities.ts'

export type Evidence={name:string;labels:string[];rows:Row[];focus?:string;unit:string;panel?:Panel}
export type OrgReview={
 key:string;tier:'单位'|'部门'|'岗位';question:string;title:string;analysis:string;advice:string
 charts:Evidence[];table?:boolean;priority:number;tab:number
}
const chart=(name:string,labels:string[],rows:Row[],focus?:string,unit='人'):Evidence=>({name,labels,rows,focus,unit})
const ordered=(list:OrgReview[])=>list.filter(q=>q.charts.some(c=>c.rows.length))
 .map(q=>({...q,charts:q.charts.filter(c=>c.rows.length)})).sort((a,b)=>b.priority-a.priority)
const round=(v:number)=>Math.round(v*100)/100

// Only compare direct children. Different denominators are kept in separate plots.
export function peerReviews(rows:Peer[],ref?:Benchmark):OrgReview[]{
 if(!rows.length)return []
 const a=comparePeers(rows,ref),tier=a.group?'单位':'部门'
 const list:OrgReview[]=[]
 function add(i:number,key:string,priority:number,question:string,charts:Evidence[]){
   const {title,why,action,focus}=a.read[i]
   for(const c of charts){
     c.focus=focus?.label
     c.rows.sort((x,y)=>Number(y[0]===c.focus)-Number(x[0]===c.focus)||y[1]-x[1])
   }
   const fact=focus&&i===3&&focus.sustained&&a.persistent?
     focus.label+'有 '+focus.sustained+' 人连续三个月高负荷，占可比范围内持续高负荷人数的 '+round(100*focus.sustained/a.persistent)+'%。':
     focus&&i===0&&deficit(focus)>0?focus.label+'缺编 '+deficit(focus)+' 人，占已知空缺的 '+round(100*deficit(focus)/a.vacant)+'%。':
     focus&&i===1&&focus.target_mid!=null&&midRate(focus)!=null?'中级人员占比为 '+round(midRate(focus)!)+'%，本组织目标为 '+focus.target_mid+'%。':
     focus&&i===2&&focus.assessed&&focus.gap?focus.assessed+' 人中有 '+focus.gap+' 人存在自评差距。':''
   list.push({tier,key,priority,question,charts,title,analysis:fact+why,advice:action,tab:i+1})
 }
 const pressure=a.burden,short=a.read[0].focus
 const title=(i:number)=>a.read[i].focus?.label
 if(a.loads.length)add(3,'load',a.persistent?95:a.high?70:9,
   pressure?pressure.label+(a.persistent?'的持续高负荷需要增援吗？':'的高负荷是短期波动吗？'):'各'+tier+'的工作负荷有什么差别？',[
   chart('工时饱和度',['本期'],a.loads.map(r=>[r.label,round(loadRate(r)!)]),undefined,'%'),
   chart('高负荷分布',['本月高负荷','持续三个月'],a.loads.flatMap((r):Row[]=>r.high_n!=null&&r.sustained!=null?[[r.label,r.high_n,r.sustained]]:[]))])
 if(a.planned.length)add(0,'seats',a.team[0].count?85:10,
   short&&deficit(short)>0?short.label+'的编制空缺如何处理？':a.excess.length?'哪些'+tier+'超编，如何调配？':a.manager.length?'哪些'+tier+'的管理人员配置需要调整？':'各'+tier+'的在册人数与编制相符吗？',[
   chart('人员与编制',['在册人数','可用编制'],a.planned.map(r=>[r.label,r.count,r.slots!])),
   chart('管理人员配置',['实配','计划'],rows.flatMap((r):Row[]=>r.managers!=null&&r.manager_plan!=null?[[r.label,r.managers,r.manager_plan]]:[]))])
 if(a.manager.length&&!a.missing.length&&!a.excess.length){
   const first=a.manager[0]
   const seats=list.find(v=>v.key==='seats')
   if(seats){
     seats.title=first.label+'管理人数与计划不一致'
     seats.analysis='可比范围有 '+a.manager.length+' 个'+tier+'管理人数偏离计划。总人数配齐仍可能存在管理与专业岗位结构偏差。'
     seats.advice='先核对管理职数与实际分工，再决定调整岗位或补充人员。'
   }
 }
 const grades=rows.flatMap((r):Row[]=>r.target_mid!=null&&midRate(r)!=null?[[r.label,round(midRate(r)!),r.target_mid]]:[])
 add(1,'staff',a.ladder.length?78:7,a.ladder.length&&title(1)?title(1)+'的中级力量怎么补？':'各'+tier+'的人员梯队有何差异？',[
   chart('年龄结构',['35 岁以下','45 岁及以上'],rows.map(r=>[r.label,r.young,r.older])),
   chart('中级人员占比',['实际','本组织目标'],grades,undefined,'%')])
 if(a.assessed.length)add(2,'skills',a.team[2].count?75:5,title(2)?title(2)+'的能力差距应如何判断？':'各'+tier+'的技能记录能支持哪些判断？',[
   chart('技能登记与自评',['未登记齐全','低于参考'],a.assessed.flatMap((r):Row[]=>r.unregistered!=null&&r.gap!=null?[[r.label,r.unregistered,r.gap]]:[])),
   chart('自评低于参考的比例',['登记完整的'+tier],a.assessed.flatMap((r):Row[]=>r.unregistered===0&&r.gap!=null?[[r.label,round(100*r.gap/r.assessed!)]]:[]),undefined,'%')])
 if(a.delivery.length)add(4,'work',a.conditional||a.other?80:8,title(4)?title(4)+'的重点工作需要哪些支持？':'下阶段哪些'+tier+'需要专业支持？',[
   chart('交付与验收',['到期','按期通过'],a.delivery.flatMap((r):Row[]=>r.met!=null?[[r.label,r.due!,r.met]]:[]),undefined,'项'),
   chart('近期工作',['有条件通过','下期交付'],a.delivery.flatMap((r):Row[]=>r.conditional!=null&&r.upcoming!=null?[[r.label,r.conditional,r.upcoming]]:[]),undefined,'项')])
 return ordered(list)
}

export function departmentReviews(s:Signals,model?:Report,work?:WorkSummary):OrgReview[]{
 const d=model?.d??deriveStructure(s),list:OrgReview[]=[]
 function add(key:string,tab:number,priority:number,question:string,title:string,reading:{analysis:string;advice:string},...charts:Evidence[]){
   list.push({key,tier:'岗位',tab,priority,question,title,analysis:reading.analysis,advice:reading.advice,charts})
 }
 const panels=model?.items??[]
 const evidence=(p:Panel):Evidence=>({...chart(p.name,p.labels,p.rows),panel:p})
 const load=panels.find(p=>p.id==='load')
 const jobs=workloadRows(s)
 const trend=chart('近月饱和度',['饱和度'],s.run.trend.flatMap(([label,v]):Row[]=>v==null?[]:[[label,v]]),undefined,'%')
 const pressure=chart('岗位负荷',['高负荷','持续高负荷'],jobs.flatMap((j):Row[]=>j.lasting!=null?[[j.job,j.high,j.lasting]]:[]))
 if(load){
   const alert=!!load.keys.length
   add('load',4,alert?100:10,alert?'负荷为什么偏高，需要增加人手吗？':'近几个月的工作负荷有哪些变化？',load.title,
    {...load,advice:load.advice+(alert?'判断补员需求时，应先区分短期出勤变化和长期专业力量不足。':'')},trend,
    ...panels.filter(p=>p.id==='cause').map(p=>chart(p.name,p.labels,p.rows,undefined,'小时')))
 }else if(trend.rows.length){
   const j=jobs[0]
   add('load',4,j?.decision.warn?90:10,j?.decision.warn?j.job+'的工作压力需要怎样缓解？':'近期工作负荷怎样变化？',
     j?.decision.warn?j.job+'需要关注工作负荷':'最近一期饱和度为 '+trend.rows.at(-1)![1]+'%',
     j?{analysis:j.job+'当期饱和度 '+j.rate+'%，'+j.n+' 人中有 '+j.high+' 人高负荷。',advice:j.decision.advice}:{analysis:'部门平均值不能说明压力是否由少数岗位承担。',advice:'结合各岗位负荷变化和可用工时判断是否需要支援。'},trend,pressure)
 }
 if(d){
   const grade=chart('专业人员职级配置',['实际人数','目标人数'],d.goal.map((n,i)=>[labels[i],d.actual[i],n]))
   const roles=chart('岗位编制',['在册','可用编制'],d.jobs.map(j=>[j.name,j.n,j.slots-j.frozen]),d.gaps[0]?.name)
   if(model?.insight)add('linked',1,96,'智能应用岗应优先补强哪些力量？',model.insight.title,model.insight,
     grade,...panels.filter(p=>p.id==='advanced').map(evidence),...(model.hours.appPressure?[pressure]:[]))
   if(d.gaps.length||d.missing.length||d.managerIssue||!model?.insight){
     const target=d.missing[0]??d.gaps[0]?.name
     const managers=chart('管理人员配置',['实配','计划'],[['正职',d.policy.heads,d.policy.expected],['副职',d.policy.deputies,d.policy.planned]])
     add('seats',1,target||d.managerIssue?93:6,target?target+'的岗位配置如何调整？':d.managerIssue?'管理人员配置应怎样调整？':'各岗位编制是否配齐？',
       target?target+'的岗位配置需要关注':d.managerIssue?'管理人员配置偏离标准':'岗位编制与实际人数对照',
       d.missing.length?d.roles:d.gaps.length?d.seats:d.managerIssue?d.managers:d.seats,roles,...(d.managerIssue?[managers]:[]))
   }
   if(!model?.insight||d.scenario)add('grades',1,d.changes.length||d.appGap?81:7,d.scenario?'不增编，如何补强中级力量？':'现有职级配置与目标有多大差距？',
     d.changes.join('，')||d.grades.analysis,d.grades,grade,
     chart('各岗位职级分布',labels,d.jobs.map(j=>[j.name,...j.levels]),d.app?.name))
 }
 for(const tab of [2,3,4]){
   const targets=panels.filter(p=>p.tab===tab&&p.keys.length&&p.id!=='load')
   const first=targets[0]
   if(!first)continue
   const question=tab===2?first.name+'反映出哪些人员配置问题？':tab===3?first.name+'有哪些差距，如何补强？':first.name+'需要怎样调整？'
   add(['','','staff','skills','pressure'][tab],tab,tab===3?89:tab===2?86:82,question,first.title,first,...targets.map(evidence))
 }
 if(!model){
   const skills=skillRows(s).filter(r=>r.below||r.missing)
   if(skills.length)add('skills',3,80,'哪些岗位的技能需要补强？','技能登记与自评需分开判断',
     {analysis:'同一个人可能登记多项技能。未登记不能直接判定为能力不足。',advice:'先核对缺失的技能记录，再结合实际成果评估低于岗位要求的技能。'},
     chart('本岗必需技能',['自评低于要求','未登记'],skills.map(r=>[r.job+' · '+r.name,r.below,r.missing])))
 }
 if(work?.groups.length)add('work',5,work.missing||work.unmatched.length?87:9,'重点工作需要哪些专业支持？',
   '重点工作与专业需求',work,chart('工作方向',['近期事项'],work.groups.map(g=>[g.name,g.items.length]),undefined,'项'),
   chart('技能需求',['涉及事项'],work.skills.map(v=>[v.name,v.tasks.length]),undefined,'项'))
 else if(s.work.due||s.work.upcoming)add('work',5,8,'近期重点工作需要提前安排哪些支持？','近期交付与人力安排',
   {analysis:'验收数量只能说明交付节奏，不能直接判断人力余量。',advice:'结合下一期交付所需的岗位技能和当前负荷安排支持。'},
   chart('交付节奏',['事项'],[['已到期',s.work.due],['按期通过',s.work.met],['下期交付',s.work.upcoming]],undefined,'项'))
 return ordered(list)
}

export const evidenceQuestion='判断依据是什么？'
export const adviceQuestion='下一步怎么安排？'
export function resolveOrg(question:string,items:OrgReview[],previous?:OrgReview):OrgReview|undefined{
 const text=question.trim().replace(/[？?]$/,'')
 const exact=items.find(v=>v.question.replace(/？$/,'')===text)
 if(exact)return exact
 const current=items.find(v=>v.key===previous?.key)
 if(current&&/^(?:判断)?(?:依据是什么|看数据|查看依据|为什么|展开分析|换成表格|数据呢|有哪些依据)$/.test(text))return {...current,question,table:true}
 if(current&&/^(?:下一步怎么安排|有什么建议|怎么做|具体建议呢)$/.test(text))return {...current,question,table:false}
 const terms:Record<string,RegExp>={load:/^(?:近期|本月|当前)?(?:工作)?(?:负荷|饱和度|工时投入)(?:如何|怎么样|高吗|情况|怎么了|为什么偏高)?$/,seats:/^(?:哪些组织有编制空缺|哪些岗位缺编或超编|编制情况|编制如何)$/,staff:/^(?:人员配置有哪些问题|梯队需要怎么调整)$/,skills:/^(?:能力差距|技能差距|组织能力如何)$/,work:/^重点工作进展如何$/}
 return items.find(v=>terms[v.key]?.test(text)&&(v.tier==='岗位'||!text.includes('岗位')))
}
