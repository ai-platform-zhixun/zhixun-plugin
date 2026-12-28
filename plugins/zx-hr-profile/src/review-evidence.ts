import type { Signals } from './org-reading.ts'
import { shortRole } from './structure-review.ts'

export function skillRows(s:Signals){
  const bySkill=new Map<string,{name:string;job:string;total:number;below:number;missing:number;met:number;bins:number[];upper:number}>()
  for(const job of s.team.staffing?.posts??[]){
    for(const [name,band,total,...bins] of job.register??[]){
      const key=job.label+' · '+name
      const item=bySkill.get(key)??{name,job:shortRole(job.label),total:0,below:0,missing:0,met:0,bins:[0,0,0,0],upper:0}
      const registered=bins.reduce((a,b)=>a+b,0)
      const below=bins[0]+(band>0?bins[1]:0)
      item.total+=total
      item.below+=below
      item.missing+=total-registered
      item.met+=registered-below
      item.upper+=band>0?below:0
      bins.forEach((v,i)=>item.bins[i]+=v)
      bySkill.set(key,item)
    }
  }
  return [...bySkill.values()].sort((a,b)=>b.upper-a.upper||b.below-a.below||b.missing-a.missing)
}
export type SkillRow=ReturnType<typeof skillRows>[number]
export function skillDecision(row?:SkillRow){
  if(!row)return {analysis:'当前范围没有可对照的岗位技能标准。',advice:'本期暂缓作出培训和调配决定。'}
  const key=row.job+'的'+row.name
  if(row.below){
    const fact=key+'有 '+row.below+' 人自评低于岗位参考要求。'
    if(row.name.includes('模型评测'))return {analysis:fact+'智能监查试点前，最需要确认的是团队能否识别业务不能接受的漏判和误判。',
      advice:'请业务部门提供易误判的案例，与算法团队共同确定哪些情形必须人工复核。按实测结果决定是否需要专项训练。'}
    if(row.name.includes('应用集成'))return {analysis:fact+'下一批产品线若仍依赖原团队全程支持，会占用新项目的人手。',
      advice:'先由接入部门按现有说明试做，区分工具问题与技能差距，再决定如何投入培训。'}
    return {analysis:fact+'单凭自评无法判断能否胜任。',advice:'请业务负责人选一次近期交付，对照岗位要求复核实际结果，再决定是否需要专项培养。'}
  }
  return row.missing?{analysis:key+'还有 '+row.missing+' 人未登记，当前无法判断整体覆盖。',advice:'先核对现有评审记录，再决定是否追加培训。'}:
    {analysis:key+'的自评均达到岗位参考要求。',advice:'暂不安排普遍补训，下一次业务验收时再核对实际效果。'}
}
export function workloadRows(s:Signals){
  return (s.team.staffing?.posts??[]).flatMap(p=>p.hours&&p.month?[{
    job:shortRole(p.label),n:p.hours[0],high:p.hours[1],rate:p.hours[2],month:p.month,
    leave:p.absence?.[1]?100*p.absence[0]/p.absence[1]:null,
    lasting:s.review?.pressure?.find(t=>t[0]===p.label)?.[1]
  }]:[]).sort((a,b)=>(b.lasting??0)-(a.lasting??0)||b.high-a.high)
}
export function rollout(s:Signals){
  const e=s.review, project=e?.project, research=e?.allocation?.find(row=>row[0]==='研发')?.[1]
  if(!project||!research||project[1]<=0||project[1]>research)return
  const portion=(project[1]*100/research).toFixed(1)
  return {analysis:'明年推广代码知识工程，建议先用现有人手试接一条产品线。上次联调用了 '+portion+'% 的研发工时。',
    advice:'请接入部门试做，记录需要多少人天支援。原有项目能按期交付再扩大范围，若仍需全程支持，先分批推广再决定是否增编。'}
}
