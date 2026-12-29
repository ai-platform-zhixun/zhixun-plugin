import type { LocalMember } from './LocalRoster'
import type { FocusProfile } from './focus-reading'
import { serviceYears } from './employee-file.ts'
import { performanceReview } from './employee-performance.ts'
import { employeeTopics } from './employee-reading.ts'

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

export function choosePair(ids:string[],items:Talent[]){
  return [...new Set(ids)].filter(id=>items.some(t=>t.member.id===id&&!t.member.record?.review)).slice(0,2)
}

export function splitSkills(a:Talent,b:Talent){
  const left=new Set(a.skills),right=new Set(b.skills)
  return {both:a.skills.filter(s=>right.has(s)),left:a.skills.filter(s=>!right.has(s)),right:b.skills.filter(s=>!left.has(s))}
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
  const performance=performanceReview(rows(4,'年度考核'),when,start).annual.find(r=>Number(r.year)===year)
  const book=rows(4,'绩效记录').filter(r=>Number(r.年度)===year)
  const hours=new Map<string,number>()
  const seen=new Set<string>()
  for(const r of rows(5,'每月投入')){
    const month=r.月份
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||month>when.slice(0,7))continue
    if(seen.has(month)){hours.delete(month);continue}
    seen.add(month)
    if(!r.核实小时||!r.净应出勤)continue
    const total=Number(r.核实小时.replaceAll(',','')),base=Number(r.净应出勤.replaceAll(',',''))
    if(Number.isFinite(total)&&total>=0&&Number.isFinite(base)&&base>0)hours.set(month,Number((100*total/base).toFixed(1)))
  }
  return {hours,year,performance:m.record?undefined:performance,
    registered:m.record&&book.length===1?clean(book[0].登记结果):undefined,
    experience:serviceYears(p.employeeContext?.started,when),tenure:serviceYears(start,when)}
}

export function commonPeriod(a:Map<string,number>,b:Map<string,number>){
  return [...a.keys()].filter(month=>b.has(month)).sort().at(-1)
}
