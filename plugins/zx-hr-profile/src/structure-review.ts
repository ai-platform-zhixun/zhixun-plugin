import type { Signals } from './org-reading.ts'
import { decisions } from './department-decisions.ts'
import { sum } from './staffing.ts'

export const labels=['初级及以下','中级','高级及以上']
export const shortRole=(name:string)=>name==='人工智能应用工程师'?'智能应用岗':name.replace('人工智能','').replace('大模型算法工程师','算法工程师')
export function allocate(n:number,ratios:number[]){
  const exact=ratios.map(v=>v*n/100),counts=exact.map(Math.floor)
  const order=counts.map((v,i)=>({i,f:exact[i]-v})).sort((a,b)=>b.f-a.f)
  for(const {i} of order.slice(0,n-sum(counts)))counts[i]++
  return counts
}
function structureFacts(s:Signals,c:import('./department-report.ts').Criteria={}){
  if(s.children?.length)return
  const original=s.team.staffing,roles=s.facts.roles
  const policy=original&&{...original,expected:c.chief??original.expected,planned:c.deputy??original.planned,managerCap:c.firstBand?(c.baseManagers??2)+Math.ceil(Math.max(0,original.count-c.firstBand)/(c.band||15))*(c.increment??1):original.managerCap}
  if(!policy?.posts?.length||!roles?.length||!policy.managerCap||policy.departments.length)return
  const jobs=roles.map(r=>{
    const post=policy.posts?.find(p=>p.label===r.label)
    const slots=c.quotas?.[shortRole(r.label)]??r.slots
    return {...r,slots,short:Math.max(0,slots-r.frozen-r.n),over:Math.max(0,r.n-slots+r.frozen),name:shortRole(r.label),levels:post?.levels??[0,0,0],on:post?.on??0,recent:post?.recent??0,task:post?.task??''}
  }).sort((a,b)=>b.n-a.n)
  const actual=[...policy.bands].reverse(),prof=sum(actual),fresh=sum(jobs.map(j=>j.recent))
  if(sum(jobs.map(j=>j.on))!==policy.onDuty||actual.some((v,i)=>v!==sum(jobs.map(j=>j.levels[i]))))return
  const smart=policy.label==='智能产品部'
  const required=c.requiredJobs??(smart?['智能应用岗','算法工程师','产品经理','评测工程师']:[])
  const missing=required.filter(name=>!jobs.some(j=>j.name===name))
  const gaps=jobs.filter(j=>j.short||j.over)
  const {heads,deputies,expected,planned,managerCap:cap}=policy
  const conflict=heads+deputies>cap||planned+expected>cap
  const managerIssue=conflict||heads!==expected||planned!==deputies
  const ratio=c.ratio??policy.reference?.slice().reverse()
  const comparable=!!prof&&ratio?.length===3&&sum(ratio)===100
  const goal=comparable?allocate(prof,ratio!):[]
  const changes=goal.flatMap((v,i)=>{
    const diff=actual[i]-v
    return Math.abs(actual[i]*100/prof-ratio![i])>(c.tolerance??5)&&diff?
      [labels[i]+(diff>0?'多 ':'少 ')+Math.abs(diff)+' 人']:[]
  })
  const app=smart?jobs.find(j=>j.name===(c.role??'智能应用岗')):undefined
  const targetCount=app?app.levels[1]+(c.scope?app.levels[2]:0):0,minimum=c.min??2,targetLabel=c.scope?'中级及以上':'中级'
  const appGap=app&&app.n>0?Math.max(0,minimum-targetCount):0
  const count=missing.length+gaps.length+Number(managerIssue)+Number(!!changes.length)+Number(!!appGap)
  const staffAlert=smart&&prof>0&&fresh*100<prof*(c.fresh??25)
  const staffCount=Number(staffAlert)
  return {targetCount,minimum,targetLabel,tolerance:c.tolerance??5,staffCount,policy,jobs,smart,missing,gaps,cap,managerIssue,actual,prof,fresh,ratio,goal,app,appGap,changes,count,staffAlert}
}
export type StructureFacts=NonNullable<ReturnType<typeof structureFacts>>
export function deriveStructure(s:Signals,c?:import('./department-report.ts').Criteria){
  const facts=structureFacts(s,c)
  if(facts)return {...facts,...decisions(facts)}
}
export type Review=NonNullable<ReturnType<typeof deriveStructure>>
