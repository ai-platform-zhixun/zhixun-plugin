import { groupLoad, priority, loadRule } from './personnel-rollup.ts'
import { scenario, topics, type Meaning } from './demo-catalog.ts'
import { portraitKeys, signalOrigins } from './portrait-tags.ts'
import { plain, work } from './reading-basis.ts'
import { scenarios } from './reading-examples.ts'
import type { Reading } from './executive-reading.ts'

export type InsightSignal = {
  key: string; subject: string; label: string; meaning: Meaning; period: string
  rule: string; source: string; fact: string; dimension: string
}
const index = new Map<string, InsightSignal>()
const lookup = (name:string, label:string) => name+'\n'+label
// Labels and aliases locate a rule. Only the result of that rule sets the status.
for (const topic of [...topics,...portraitKeys]) {
  const recipe = scenario(topic)
  recipe.stages.forEach((stage,i)=>{
    for (const row of signalOrigins(topic,i)) {
      for (const label of [row.label,...row.aliases??[]]) {
        const key=lookup(row.subject,label)
        if (index.has(key)) continue
        index.set(key,{
          key: topic+'#'+i, subject:row.subject, label, meaning:stage.meaning??'事实',
          dimension:row.source, period:recipe.period, source:stage.source,
          rule:stage.rule.replace('。仅列有明确依据的对象，未提及不作判断。','。'), fact:plain(row.text),
        })
      }
    }
  })
}

export function signalFor(r:Reading,id:string|undefined,label:string):InsightSignal {
  if(r.rotation?.label===label&&label)return {key:'rotation/'+label,subject:r.name,label,
    meaning:r.rotation.meaning,dimension:r.dimensions[1].name,source:'轮岗异动、计划日期与原岗交接安排',period:'截至 '+r.date,
    fact:r.rotation.answer,rule:'已生效按员工去重，交流到岗和未来计划不计入已生效。待交接指尚未明确原岗接手人。'}
  const dim=r.dimensions.find(d=>d.tags.includes(label))
  const base:InsightSignal={key:'record:'+label,subject:r.name,label,meaning:'事实',dimension:dim?.name??'基本信息',
    period:'截至 '+r.date,source:dim?.name??'当前档案',rule:'按当前对象已登记的信息展示。',fact:plain(dim?.summary||label)}
  const v=r.review, sign=v?.signals.find(s=>s.label===label)
  if(v&&sign)return {...base,...sign,key:'360/'+label,period:v.period,dimension:'能力素质',source:v.source}
  const employee=r.employee
  if(employee){
    const perf=employee.performance
    if(label===perf.tag){
      const first=perf.rows[0],last=perf.rows.at(-1)
      const stable=perf.rows.length===3&&perf.excellent!==undefined&&perf.rows.every(row=>['优秀','良好'].includes(row[1]))
      const verified=last?.[1]==='优秀'||(perf.excellent??0)>=2||stable
      return {...base,meaning:verified?'达标':last&&['不合格','需改进','待改进'].includes(last[1])?'关注':'事实',source:'年度绩效考核',fact:plain(perf.summary),
        period:first&&last?first===last?first[0]:first[0]+'至'+last[0]:base.period,
        rule:perf.rows.length?'最近一年优秀、近三年至少两次优秀或连续三年良好及以上标绿。最近一年待改进标黄。':'当前没有可用的年度考核结果。'}
    }
    if(label===employee.award?.[2])return {...base,meaning:'达标',fact:employee.award.join(' · '),source:'获奖登记',rule:'获奖名单中列有该员工姓名。'}
    if(employee.educationTags.includes(label))return {...base,meaning:/硕士|博士/.test(label)?'达标':'事实',source:'教育经历',rule:'已取得硕士或博士学位标绿，仅说明教育背景。',fact:plain(employee.summary)}
    const cert=employee.qualifications.find(row=>row[1].split('、').includes(label))
    if(cert)return {...base,meaning:cert[0]==='资格登记'?'达标':'事实',source:cert[0],fact:cert.join(' · '),rule:'以登记的职业资格为准。'}
  }
  const scoped=r.coverage?.panels.flat().find(s=>s.label===label)
  if(scoped&&(!id||!index.has(lookup(r.name,label))))return scoped
  if(!id||!scenarios.some(s=>s.id===id&&s.name===r.name))return base
  const origin=index.get(lookup(r.name,label))
  if(!origin)return base
  const result={...origin}
  if(origin.key==='load#1'||origin.key==='portrait:加班逐月增加#0'){
    const series=work(id)
    const high=origin.key==='load#1'
    if(!id.startsWith('staff-')||series.length!==3||!series.every((m,i)=>
      (!i||m.month===series[i-1].month+1)&&(high?m.days>0&&m.hours/m.days>=8.5:
        Number.isFinite(m.ot)&&(!i||m.ot>series[i-1].ot))))return base
    result.period='2026 年 9—11 月'
    result.fact=series.map(m=>m.month+' 月'+(high?'日均 '+(m.hours/m.days).toFixed(2):'核准加班 '+m.ot)+' 小时').join('，')+'。'
    result.source=high?'月度工时与有效工作日':'加班审批记录'
  }
  if(origin.key==='load#2'){
    result.meaning='关注'
    result.rule=loadRule
    result.fact=id==='dept'?'部门 3 人持续高负荷，其中 2 人连续三个月加班超过 30 小时，另 1 人夜班集中。':
      groupLoad+priority
  }
  if(origin.key==='portrait:值守演练冲突#0'){
    result.period='2026 年 12 月 6 日'
    result.fact='值守 13:00—17:00，演练协调 14:00—16:00。两项工作重叠 2 小时，替班人员尚未确定。'
    result.source='排班表与演练计划'
  }
  if(origin.key==='portrait:重点工作延期#0')result.fact='截至 11 月底，38 项到期工作中 36 项已验收。通信线路复测、重点产区补访仍未完成。'
  if(origin.key==='portrait:接替人待独立验证#0')result.fact='陈岳明年 5 月退休。两名接替人都能独立巡检，尚未独立主持过交易恢复。'
  if(origin.key==='portrait:部门连续两年优秀#0')result.period='2024—2025 年度'
  if(origin.key==='portrait:连续优秀人数#0'||origin.key==='portrait:连续三年良好及以上#0')result.period='2023—2025 年度'
  return result
}

export function signalsFor(r:Reading,id?:string,labels?:string[]):InsightSignal[] {
  const supplied=(labels??r.tags).map(label=>signalFor(r,id,label))
  if(!labels){
    for(const d of r.dimensions)for(const label of d.tags){
      const sign=signalFor(r,id,label)
      if(sign.meaning==='预警')supplied.push(sign)
    }
  }
  const unique=new Map<string,InsightSignal>()
  for(const s of supplied)if(!unique.has(s.key))unique.set(s.key,s)
  const rank:Record<Meaning,number>={事实:0,达标:1,关注:2,预警:3}
  const all=[...unique.values()]
  const warnings=all.filter(s=>s.meaning==='预警')
  const attention=all.filter(s=>s.meaning==='关注')
  const features=all.filter(s=>rank[s.meaning]<2)
  // Preserve every warning. An employee's profile also needs room for strengths
  // when several items compete for the same six slots.
  const review=r.review
  const reserved=!labels&&review ? [
    features.find(s=>s.label===review.core[0]?.label),
    features.find(s=>!s.key.startsWith('360/')),
    attention.find(s=>!s.key.startsWith('360/')),
    all.find(s=>s.label===r.employee?.performance.tag),
    features.find(s=>s.label===review.core[1]?.label),
  ].filter((s):s is InsightSignal=>!!s) : []
  const ordered=labels?all:[...new Set([...warnings,...reserved,...attention,...features])]
  const limit=labels?ordered.length:Math.max(6,warnings.length)
  return ordered.slice(0,limit).sort((a,b)=>rank[a.meaning]-rank[b.meaning])
}
