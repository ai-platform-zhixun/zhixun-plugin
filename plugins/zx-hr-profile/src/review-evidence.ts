import { lacksAdvancedSkill } from './skill-coverage.ts'
import type { Signals } from './org-reading.ts'
import { pressureDecision } from './workload-policy.ts'
import { shortRole } from './structure-review.ts'

export function skillRows(s:Signals){
  const bySkill=new Map<string,{name:string;job:string;total:number;below:number;missing:number;met:number;bins:number[];upper:number;senior:number;seniorKnown:number;expert:number;advancedGap:boolean}>()
  for(const job of s.team.staffing?.posts??[]){
    for(const [name,band,total,...bins] of job.register??[]){
      const key=job.label+' · '+name
      const item=bySkill.get(key)??{name,job:shortRole(job.label),total:0,below:0,missing:0,met:0,bins:[0,0,0,0],upper:0,senior:0,seniorKnown:0,expert:0,advancedGap:false}
      const registered=bins.reduce((a,b)=>a+b,0)
      const below=bins[0]+(band>0?bins[1]:0)
      if(band===2){
        item.senior+=total
        item.seniorKnown+=registered
        item.expert+=bins[3]
        item.advancedGap=lacksAdvancedSkill(item.job,name,item.senior,item.seniorKnown,item.expert)
      }
      item.total+=total
      item.below+=below
      item.missing+=total-registered
      item.met+=registered-below
      item.upper+=band>0?below:0
      bins.forEach((v,i)=>item.bins[i]+=v)
      bySkill.set(key,item)
    }
  }
  return [...bySkill.values()].sort((a,b)=>Number(b.advancedGap)-Number(a.advancedGap)||b.upper-a.upper||b.below-a.below||b.missing-a.missing)
}
export type SkillRow=ReturnType<typeof skillRows>[number]
export function skillDecision(row?:SkillRow){
  if(!row)return {analysis:'当前范围没有可对照的岗位技能标准。',advice:'本期暂缓作出培训和调配决定。'}
  const key=row.job+'的'+row.name
  if(row.advancedGap)return {
    title:'智能应用开发缺少高级能力',
    analysis:row.job+'有 '+row.senior+' 名高级及以上人员，尚无人自评达到精通。复杂应用的架构设计和性能优化缺少核心骨干。',
    advice:'补充或培养能独立负责复杂智能应用开发的核心骨干，结合项目成果评定。'}
  if(row.name==='模型评测'&&row.upper>0)return {
    title:'模型评测能力仍不完善',
    analysis:row.job+'有 '+row.upper+' 名中级及以上人员自评未达熟练，模型效果和上线风险的独立把关能力偏弱。',
    advice:'培养能独立设计评测指标、识别误报和漏报的骨干，将评测成果纳入专业评定。'}
  if(row.below){
    const fact=key+'有 '+row.below+' 人自评低于岗位参考要求。'
    return {title:row.name+'能力存在差距',analysis:fact+(row.upper?'中级及以上人员也存在差距，独立承担复杂工作的力量偏弱。':'差距集中在初级及以下人员。'),
      advice:'结合专业评定结果，针对'+row.name+'安排分层培养。'}
  }
  return row.missing?{analysis:key+'还有 '+row.missing+' 人未登记，当前无法判断整体覆盖。',advice:'先核对现有评审记录，再决定是否追加培训。'}:
    {analysis:key+'的自评均达到岗位参考要求。',advice:'暂不追加普遍培训预算，岗位任用仍以专业评定为准。'}
}
export function workloadRows(s:Signals){
  const period=s.review?.months?.at(-1)?.[0]
  return (s.team.staffing?.posts??[]).flatMap(p=>{
    if(!p.hours||!p.month||period&&p.month!==period||!p.hours[0]||!Number.isFinite(p.hours[2]))return []
    const n=p.hours[0],high=p.hours[1],rate=p.hours[2]
    const found=s.review?.pressure?.find(t=>t[0]===p.label)?.[1]
    const lasting=found!=null&&Number.isInteger(found)&&found>=0&&found<=n?found:undefined
    return [{job:shortRole(p.label),n,high,rate,month:p.month,
      leave:p.absence?.[1]?100*p.absence[0]/p.absence[1]:null,
      lasting,decision:pressureDecision(rate,lasting)}]
  }).sort((a,b)=>(b.lasting??0)/b.n-(a.lasting??0)/a.n||b.high/b.n-a.high/a.n)
}
export function rollout(s:Signals){
  const e=s.review, project=e?.project, research=e?.allocation?.find(row=>row[0]==='研发')?.[1]
  if(!project||!research||!Number.isFinite(research)||!Number.isFinite(project[1])||project[1]<=0||project[1]>research)return
  const portion=(project[1]*100/research).toFixed(1)
  return {analysis:project[0]+'占当月研发工时的 '+portion+'%。这一投入反映当月研发资源的分配，不能直接折算为新增编制。',
    advice:'核定研发编制时，只将长期新增职责计入常态用人需求。阶段性高峰优先通过内部调配解决。'}
}
