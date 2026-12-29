import type { LocalMember } from './LocalRoster'
import type { FocusProfile } from './focus-reading'
import {compareFeedback} from './employee-personality.ts'
import { highestEducation, serviceYears } from './employee-file.ts'
import { performanceReview } from './employee-performance.ts'
import { employeeTopics, employeeLevels } from './employee-reading.ts'

export type TalentMember = LocalMember & {path:number[]}
export const tagFields = ['登记技能','岗位','专业方向','职级','重点工作'] as const
export type Field = typeof tagFields[number]
export type Tag = { kind:Field; label:string }
export type Talent = {member:TalentMember;tags:Tag[];skills:string[];work?:string;role?:string;grade?:string;area?:string}
export type TalentApp = '标签找人'|'人才对比'

const clean = (v?:string|null) => {
  const s=v?.trim()
  return s && !['—','-','未登记','未申报','暂无'].includes(s) ? s : undefined
}
const words=(s:string)=>s.toLowerCase().replace(/\s+/g,'')
export const sameTag=(a:Tag,b:Tag)=>a.kind===b.kind && a.label===b.label
export const inside=(m:TalentMember,path:number[])=>path.every((id,i)=>id===m.path[i])

/** Only use fields shown in the authorized directory. A roster-only row has no
 * declared skills. Some directories restrict declarations to the current job. */
export function talentIndex(directory:TalentMember[],path:number[]):Talent[]{
  return directory.filter(m=>inside(m,path)).map(member=>{
    const m=member
    const role=m.record?undefined:clean(m.job)
    const area=m.record?undefined:clean(m.specialty)
    const work=m.record?undefined:clean(m.initiative)
    const grade=clean(m.record?m.record.grade:m.grade)
    const skills=m.record?[]:[...new Set((m.jobSkills??m.skills??'').split('、').map(clean).filter((s):s is string=>!!s))]
    const tags:Tag[]=skills.map(label=>({kind:'登记技能',label}))
    if(role)tags.push({kind:'岗位',label:role})
    if(area)tags.push({kind:'专业方向',label:area})
    if(grade)tags.push({kind:'职级',label:grade})
    if(work)tags.push({kind:'重点工作',label:work})
    return {member,tags,skills,role,area,grade,work}
  })
}

export function findPeople(items:Talent[],text:string,tags:Tag[],any:boolean){
  const query=words(text)
  return items.filter(({member:m,tags:listed})=>{
    if(query&&![m.name,m.unit,m.department,...listed.map(t=>t.label)].some(s=>words(s).includes(query)))return false
    const found=(tag:Tag)=>listed.some(t=>sameTag(t,tag))
    return !tags.length || (any?tags.some(found):tags.every(found))
  })
}

export const comparisonLimit=4
export function choosePeople(ids:string[],items:Talent[]){
  const allowed=new Set(items.filter(t=>!t.member.record?.review).map(t=>t.member.id))
  return [...new Set(ids)].filter(id=>allowed.has(id)).slice(0,comparisonLimit)
}

type Snapshot={revision:string;date:string}
type ResponseData=Snapshot&{model:string;profile:FocusProfile&{bookRecord?:{number:string}}}
export type TalentFacts=ReturnType<typeof factsFor>
export function factsFor(data:ResponseData,m:TalentMember,scope:Snapshot){
  const p=data.profile,when=scope.date
  if(!scope.revision||!when||data.model!=='2.0'||data.date!==when||data.revision!==scope.revision||
     p?.title!==m.name||m.record?.review||p.bookRecord?.number!==m.record?.number||
     p.sections?.length!==employeeTopics.length||employeeTopics.some((t,i)=>t!==p.sections[i].title)){
    throw Error('人员或数据版本已变化，请返回工作台重新选择。')
  }
  const rows=(section:number,name:string)=>{
    const table=p.sections[section].tables.find(t=>t.title===name)
    return table?.rows.map(r=>Object.fromEntries(table.columns.map((key,i)=>[key,String(r.values[i]??'').trim()])))??[]
  }
  const year=Number(when.slice(0,4))-1
  const jobs=rows(0,'岗位与职责').filter(r=>r.关系==='主岗'&&r.生效日&&r.生效日<=when&&(!r.止日||r.止日>=when))
  const start=jobs.length===1&&jobs[0].岗位===m.job&&jobs[0].部门===m.department?jobs[0].生效日:undefined
  const context=m.record?undefined:p.employeeContext
  const reviews=performanceReview(rows(4,'年度考核'),when,start).annual
  const annual=new Map<number,{result:string;period?:string;standard?:string}>()
  for(const y of [year,year-1,year-2]){
    if(m.record){
      const book=rows(4,'绩效记录').filter(r=>Number(r.年度)===y)
      const result=book.length===1?clean(book[0].登记结果):undefined
      if(result)annual.set(y,{result,standard:'花名册登记'})
    }else{
      const review=reviews.find(r=>Number(r.year)===y)
      if(review)annual.set(y,review)
    }
  }
  const levels=new Map<string,string>()
  const declarations=rows(2,'本人申报').filter(r=>!r.申报日||r.申报日<=when)
  for(const r of declarations){
    const name=r.技能||r.能力
    if(name&&employeeLevels.includes(r.自评)&&declarations.filter(t=>(t.技能||t.能力)===name).length===1)levels.set(name,r.自评)
  }
  const feedback=m.record?[]:compareFeedback(rows(2,'360 评价')).pairs
  const posts=rows(0,'岗位与职责').filter(r=>r.关系==='主岗'&&r.生效日&&r.生效日<=when)
    .sort((a,b)=>b.生效日.localeCompare(a.生效日))
  const prior=posts.find(r=>r.止日&&r.止日<(start??when))
  const hours=new Map<string,number>()
  const work=new Map<string,{total:number;base:number;extra?:number}>()
  const seen=new Set<string>()
  for(const r of rows(5,'每月投入')){
    const month=r.月份
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||month>when.slice(0,7))continue
    if(seen.has(month)){hours.delete(month);work.delete(month);continue}
    seen.add(month)
    if(!r.核实小时||!r.净应出勤)continue
    const total=Number(r.核实小时.replaceAll(',','')),base=Number(r.净应出勤.replaceAll(',',''))
    if(Number.isFinite(total)&&total>=0&&Number.isFinite(base)&&base>0){
      const extra=r.已含加班?Number(r.已含加班.replaceAll(',','')):NaN
      work.set(month,{total,base,extra:extra>=0&&extra<=total?extra:undefined})
      hours.set(month,Number((100*total/base).toFixed(1)))
    }
  }
  return {hours,work,year,annual,feedback,levels,start,
    performance:m.record?undefined:annual.get(year),registered:m.record?annual.get(year)?.result:undefined,
    portrait:context?.file?.portrait,education:highestEducation(context?.file?.study)?.note,
    experience:serviceYears(context?.started,when),companyYears:serviceYears(context?.file?.joined,when),
    tenure:serviceYears(start,when),joined:context?.file?.joined,
    positions:posts.length||undefined,departments:new Set(posts.map(r=>r.部门).filter(Boolean)).size||undefined,
    previous:prior?[prior.部门,prior.岗位].filter(Boolean).join(' · '):undefined}
}

type Series=Map<string,number>
export function commonPeriod(...series:Series[]){
  return [...(series[0]?.keys()??[])].filter(key=>series.every(s=>s.has(key))).sort().at(-1)
}

/** Keep calendar intervals, including months where a person has no record. */
export function comparisonMonths(series:Series[],span:6|12){
  const last=series.flatMap(s=>[...s.keys()]).sort().at(-1)
  if(!last)return []
  const [y,m]=last.split('-').map(Number)
  return Array.from({length:span},(_,i)=>{
    const month=new Date(Date.UTC(y,m-span+i,1)).toISOString().slice(0,7)
    return {month,values:series.map(s=>s.get(month))}
  })
}

export function commonFeedback(facts:TalentFacts[]){
  return (facts[0]?.feedback??[]).flatMap(({name,round})=>{
    const values=facts.map(f=>f.feedback.find(v=>v.name===name&&v.round===round))
    if(!values.every(v=>v!==undefined))return []
    return [{name,round,peer:values.map(v=>v.peer),manager:values.map(v=>v.manager)}]
  })
}

export function skillMatrix(people:Talent[],facts:TalentFacts[]=[]){
  const names=[...new Set(people.flatMap(t=>t.skills))]
  return names.map(name=>{
    const cells=people.map((t,i)=>t.skills.includes(name)?facts[i]?.levels.get(name)??'已登记':undefined)
    const count=cells.filter(Boolean).length
    return {name,cells,count,everyone:count===people.length}
  }).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'zh-CN'))
}

export function workPlot(series:Series[],span:6|12){
  const months=comparisonMonths(series,span)
  const all=months.flatMap(t=>t.values.filter((n):n is number=>n!==undefined))
  const top=Math.max(120,Math.ceil(Math.max(...all)/20)*20)
  const floor=Math.min(...all)>=80&&top<=180?60:0
  const step=Math.ceil((top-floor)/4/10)*10
  const ticks=Array.from({length:5},(_,j)=>floor+j*step)
  const max=ticks[4]
  return {months,ticks,y:(n:number)=>(max-n)*100/(max-floor)}
}
