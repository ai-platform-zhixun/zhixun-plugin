import {isOrg} from './demo-catalog.ts'
import {blockers,catalogPlans,initialPlans,scopeRows,type Job,type Plan} from './demo-rules.ts'

export const capacity=3
export const states=['待执行','执行中','已暂停','异常','已完成','排队中'] as const
export type Status=typeof states[number]
export type Action='start'|'pause'|'step'
export type Task=Job & {
  completedAt?:number
  mode:'idle'|'running'|'queued'|'paused'
  seconds:number
  elapsed:number
  ticket:number
  fault:string
  log:string[]
}
export const steps=['读取字段','生成标签','生成洞察']
const duration=[6,9,12]
export function makeJob(plan:Plan,id:number):Task{
  return {id,plan,phase:0,mode:'idle',seconds:0,elapsed:0,ticket:0,fault:'',log:['已创建任务']}
}
export function issueOf(j:Task,plans:Plan[]){
  return j.phase===3?'':blockers(j.plan,plans)||j.fault
}
export function jobStatus(j:Task,plans:Plan[]):Status{
  if(j.phase===3)return '已完成'
  if(issueOf(j,plans))return '异常'
  return j.mode==='queued'?'排队中':j.mode==='running'?'执行中':j.mode==='paused'?'已暂停':'待执行'
}
export function progress(j:Task){
  if(j.phase===3)return 100
  return Math.floor((j.phase+j.seconds/duration[j.phase])*100/3)
}
export function counts(jobs:Task[],plans:Plan[]){
  const states:Record<Status,number>={'待执行':0,'执行中':0,'已暂停':0,'异常':0,'已完成':0,'排队中':0}
  let org=0,staff=0
  for(const job of jobs){
    states[jobStatus(job,plans)]++
    if(job.phase===3)for(const row of scopeRows(job.plan))isOrg(row.subject)?org++:staff++
  }
  return {states,org,staff}
}
function log(j:Task,message:string):Task{
  return {...j,log:[...j.log,message]}
}
function finishStep(j:Task,at?:number):Task{
  const phase=j.phase+1
  return log({...j,phase,completedAt:phase===3?at:undefined,seconds:0,mode:phase===3?'idle':j.mode},steps[j.phase]+'完成')
}
export function executeNow(plan:Plan,id:number,plans:Plan[],at:number):Task{
  const issue=blockers(plan,plans)
  if(issue)throw new Error(issue)
  const job=log(makeJob(plan,id),'发布后立即运行')
  return finishStep(finishStep(finishStep(job)),at)
}
export function initialQueue():Task[]{
  const jobs=initialPlans().reverse().map((p,i)=>{
    const job=finishStep(finishStep(finishStep(makeJob(p,i+1))))
    return {...job,elapsed:27}
  })
  // Each batch is tied to an existing tag and one supported subject.
  const groups=initialPlans().map(base=>catalogPlans().filter(p=>p.topic===base.topic)
    .flatMap(p=>scopeRows(p).map(row=>({...p,scope:row.subject}))))
  const scoped=Array.from({length:Math.max(...groups.map(g=>g.length))},(_,i)=>
    groups.flatMap(group=>group.slice(i,i+1))).flat()
  let scheduled=0
  scoped.forEach((p,i)=>{
    let job=makeJob(p,jobs.length+1)
    if(i<6){
      job=finishStep(finishStep(finishStep(job)))
      job.elapsed=27
    }else if(i<9){
      for(let k=0;k<i-6;k++)job=finishStep(job)
      job=log(job,'已启动自动执行')
      job.mode='running'
      job.seconds=i-5
      job.elapsed=duration.slice(0,job.phase).reduce((a,b)=>a+b,0)+job.seconds
    }else if(i===9||i===10){
      if(i===10)job=finishStep(job)
      job.fault=i===9?'读取字段超时，请重试。':'标签计算中断，请重试。'
      job.elapsed=i===9?4:9
      job=log(job,job.fault)
    }else if(i===11){
      job=log(finishStep(job),'已暂停')
      job.mode='paused'
      job.elapsed=6
    }else if(p.frequency==='定时'&&scheduled<9){
      job=log(job,'定时任务已入队')
      job.mode='queued'
      job.ticket=++scheduled
    }
    jobs.push(job)
  })
  for(const base of catalogPlans()){
    const p:Plan={...base,focusOnly:true,purpose:'只看事实'}
    const job=finishStep(finishStep(finishStep(makeJob(p,jobs.length+1))))
    jobs.push({...job,elapsed:27})
  }
  return jobs.reverse()
}

export function inPool(j:Task){return j.mode==='running'||j.mode==='queued'}
function dispatch(jobs:Task[],plans:Plan[]){
  const safe=jobs.map(j=>inPool(j)&&blockers(j.plan,plans)?
    log({...j,mode:'paused'},'标签依赖变化，已暂停'):j)
  const free=Math.max(0,capacity-safe.filter(j=>j.mode==='running').length)
  const next=safe.filter(j=>j.mode==='queued').sort((a,b)=>a.ticket-b.ticket).slice(0,free)
  return safe.map(j=>next.includes(j)?log({...j,mode:'running'},'开始执行'):j)
}
export function control(jobs:Task[],plans:Plan[],ids:number[],action:Action,at?:number){
  let ticket=Math.max(0,...jobs.map(j=>j.ticket))
  const selected=new Set(ids)
  const next=jobs.map(j=>{
    if(!selected.has(j.id)||j.phase===3)return j
    if(action==='pause')return inPool(j)?log({...j,mode:'paused'},'已暂停'):j
    if(inPool(j)||blockers(j.plan,plans))return j
    if(action==='step')return j.fault?j:finishStep({...j,mode:'idle'},at)
    return log({...j,mode:'queued',ticket:++ticket,fault:''},j.fault?'重试当前步骤':j.mode==='paused'?'继续执行':'进入执行队列')
  })
  return dispatch(next,plans)
}
export function tick(jobs:Task[],plans:Plan[],at?:number){
  const next=jobs.map(j=>{
    if(j.mode!=='running'||blockers(j.plan,plans))return j
    const advanced={...j,elapsed:j.elapsed+1,seconds:j.seconds+1}
    return advanced.seconds>=duration[j.phase]?finishStep(advanced,at):advanced
  })
  return dispatch(next,plans)
}
