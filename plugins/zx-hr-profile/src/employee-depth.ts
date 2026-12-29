import type {EmployeeReading} from './employee-reading'
import type {WorkMonth} from './employee-brief'

type Profile=EmployeeReading
type Cohort=Profile['performance']['team']
const round=(v:number)=>Math.round((v+Number.EPSILON)*100)/100
const monthIndex=(value:string)=>Number(value.slice(0,4))*12+Number(value.slice(5,7))-1
const monthName=(n:number)=>Math.floor(n/12)+'-'+String(n%12+1).padStart(2,'0')
const positive=(n:number|null|undefined)=>n!=null&&Number.isFinite(n)&&n>=0?n:null
const reference=(g?:WorkMonth['team'])=>g&&Number.isInteger(g.count)&&g.count>=5?positive(g.value):null
const change=(n:number)=>n===0?'持平':(n>0?'增加 ':'减少 ')+round(Math.abs(n))+' 小时'

export function loadReview(x:Profile){
  const valid=x.hours.filter(h=>/^\d{4}-(0[1-9]|1[0-2])$/.test(h.month)&&h.month<=x.archive.when.slice(0,7))
  if(!valid.length)return []
  const dates=valid.map(h=>monthIndex(h.month))
  const last=Math.max(...dates),first=Math.max(last-11,Math.min(...dates))
  const months=Array.from({length:last-first+1},(_,i)=>{
    const month=monthName(first+i)
    const rows=valid.filter(h=>h.month===month)
    const h=rows.length===1?rows[0]:undefined
    const refs=x.history?.filter(r=>r.month===month)
    const r=h&&refs?.length===1?refs[0]:undefined
    const base=positive(h?.base),total=positive(h?.total)
    const team=reference(r?.team),company=reference(r?.company)
    return {month,base,total,rate:base&&total!=null?positive(h?.rate):null,overtime:positive(h?.overtime),
      team,company,teamCount:team==null?null:r!.team.count,companyCount:company==null?null:r!.company.count,
      leave:positive(r?.leave),days:positive(r?.days)}
  })
  return months.map((m,i)=>{
    const prev=months[i-1]
    const delta=prev?.rate!=null&&m.rate!=null?round(m.rate-prev.rate):null
    const reason=m.rate==null?m.base===0?'净应出勤为零，本月不计算饱和度。':'缺少完整考勤记录。':
      delta==null?'缺少相邻月份的可比记录。':
      '较上月，核实工时'+change(m.total!-prev.total!)+'，净应出勤'+change(m.base!-prev.base!)+'。'
    return {...m,delta,reason}
  })
}

export function careerStages(x:Profile){
  const when=x.archive.when
  const inside=x.jobs.map(job=>{
    const start=job.生效日,end=job.止日||null
    const link=x.career.find(c=>c.start===start.slice(0,7)&&c.department===job.部门&&c.job===job.岗位)
    const post=x.archive.file?.posts?.find(p=>p[0]===start&&p[2]===job.部门&&p[3]===job.岗位&&p[6]==='主岗')
    return {start,end,name:job.部门,note:job.岗位,skills:link?.skills??[],current:x.home?.生效日===start&&x.home.岗位===job.岗位,
      change:post?.[7]||'',external:false}
  })
  const outside=x.overview.external.map(r=>({...r,skills:[] as string[],current:false,change:'入职前',external:true}))
  return [...inside,...outside].filter(t=>t.start&&t.start<=when&&(!t.end||t.end>=t.start))
    .sort((a,b)=>a.start.localeCompare(b.start)).map(t=>{
      const until=t.end&&t.end<when?t.end:when
      // Count calendar months touched, not completed years of service.
      const months=monthIndex(until)-monthIndex(t.start)+1
      const grades=t.external?[]:x.performance.annual.filter(a=>a.level>=0&&a.year+'-01-01'>=t.start&&a.year+'-12-31'<=until&&
        inside.filter(p=>p.start<=a.year+'-12-31'&&(!p.end||p.end>=a.year+'-01-01')).length===1)
      return {...t,months,grades:grades.reverse()}
    })
}

export function gradePosition(g:Cohort,level:number){
  if(!g||g.count<5||!Number.isInteger(level)||level<0||level>3||g.grades.length!==4||
    g.grades.some(n=>!Number.isInteger(n)||n<0)||g.grades.reduce((sum,n)=>sum+n,0)!==g.count)return null
  return {count:g.count,same:g.grades[level],above:g.grades.slice(0,level).reduce((a,b)=>a+b,0)}
}

export function skillReview(x:Profile){
  const {items,more}=x.matchedSkills
  const keys=[...new Set([...items,...x.skills.map(s=>s.name)])]
  return keys.map(name=>{
    const s=x.skills.find(skill=>skill.name===name)
    const r=x.overview.skills.find(skill=>skill.name===name)
    const peer=x.coverage?.entries.find(e=>e.name===name)
    return {name,level:s?.level||null,months:positive(s?.months),last:s?.last,kind:s?.kind,
      role:items.includes(name)?'岗位必需':more.includes(name)?'岗位优先':'其他登记',
      status:!s?'未登记':s.active?'现用':'过往登记',
      team:r&&r.team.count>=5?r.team.value:null,company:r&&r.company.count>=5?r.company.value:null,
      count:peer&&x.coverage&&x.coverage.total>=5?peer.number:null}
  })
}

export function perspectives(x:Profile){
  if(!x.overview.cycle)return []
  return ['责任落实','沟通表达','协作推进'].flatMap(name=>{
    const rows=x.feedback.filter(r=>r.轮次===x.overview.cycle&&r.能力===name&&
      ['上级','同事','下级'].includes(r.来源)&&Number.isInteger(+r.人数)&&+r.人数>=(r.来源==='上级'?1:3)&&
      +r.组均值>=1&&+r.组均值<=5)
    const lead=rows.find(r=>r.来源==='上级')
    const rest=rows.filter(r=>r.来源!=='上级')
    if(!lead||!rest.length||new Set(rows.map(r=>r.来源)).size!==rows.length)return []
    const manager=+lead.组均值
    const others=round(rest.reduce((n,r)=>n+(+r.人数)*(+r.组均值),0)/rest.reduce((n,r)=>n+(+r.人数),0))
    return [{name,manager,others,delta:round(manager-others)}]
  })
}
