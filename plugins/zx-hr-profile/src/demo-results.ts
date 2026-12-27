import {themeOf} from './portrait-tags.ts'
import {isOrg,type Story,type Meaning,type Topic} from './demo-catalog.ts'
import {chain,displayRule,focusPlan,promptFor,recipeOf,resultTitle,scopeRows,signalFor,signalRule,type Job} from './demo-rules.ts'

export type Query={
  audience:''|'组织'|'员工'
  text:string
  topic:''|Topic
  kind:''|'综合'|'专题'
  tag:string
  batch:string
  tone:''|Meaning
  merge:boolean
}
export const defaults:Query={audience:'',text:'',topic:'',kind:'',tag:'',batch:'',tone:'',merge:true}
export const entryKey=(batch:number,subject:string)=>batch+'·'+subject
type Completed=Job&{completedAt?:number}
function describe(job:Completed,row:Story){
  const p=job.plan,recipe=recipeOf(p)
  const proofChain=chain(p,row)
  const relevant=new Set<number>()
  function include(i:number){
    if(relevant.has(i)||!proofChain[i])return
    relevant.add(i)
    proofChain[i].refs.forEach(include)
  }
  if(p.focusOnly)include(p.focus)
  const proofs=proofChain.flatMap((s,i)=>p.focusOnly&&!relevant.has(i)?[]:[{
    ...s,rule:displayRule(p,i),references:s.refs.map(ref=>p.names[ref]),signal:signalFor(p,row,i),
    condition:signalRule(focusPlan(p,i))
  }])
  const signals:Meaning[]=[]
  for(const kind of ['预警','关注','达标'] as const)if(proofs.some(s=>s.signal===kind))signals.push(kind)
  if(!signals.length)signals.push('事实')
  const title=resultTitle(p),org=isOrg(row.subject),kind=p.focusOnly?'专题':'综合'
  const prompt=p.prompt||promptFor(p)
  const index=[row.subject,title,recipe.topic,recipe.period,row.finding,row.advice,
    ...proofs.flatMap(s=>[s.name,s.source,s.evidence,s.rule,...s.fields])].join(' ').toLowerCase()
  const signature=JSON.stringify([row.subject,p.topic,p.focus,p.id,p.version,title,recipe.period,
    row.finding,p.purpose==='只看事实'?'':row.advice,proofs,prompt])
  return {key:entryKey(job.id,row.subject),title,kind,org,job,row,recipe,proofs,signals,prompt,index,signature}
}
export type Entry=ReturnType<typeof describe>
export type Result=Entry&{history:Entry[]}
export function entries(jobs:Completed[]){
  return jobs.filter(job=>job.phase===3).flatMap(job=>scopeRows(job.plan).map(row=>describe(job,row)))
    .sort((a,b)=>(b.job.completedAt??0)-(a.job.completedAt??0)||
      Number(!!a.job.plan.focusOnly)-Number(!!b.job.plan.focusOnly)||b.job.id-a.job.id)
}
export function queryResults(all:Entry[],q:Query):Result[]{
  const words=q.text.trim().toLowerCase().split(/\s+/)
  const groups=new Map<string,Result>()
  for(const entry of all){
    const {org,job,proofs,signals,kind,index}=entry
    if((q.audience&&q.audience!==(org?'组织':'员工'))||(q.topic&&q.topic!==themeOf(job.plan.topic))||
      (q.kind&&q.kind!==kind)||(q.tag&&!proofs.some(s=>s.name===q.tag))||
      (q.batch&&q.batch!==String(job.id))||(q.tone&&!signals.includes(q.tone))||
      !words.every(w=>/^#\d+$/.test(w)?w==='#'+job.id:w.startsWith('对象：')?entry.row.subject===w.slice(3):index.includes(w)))continue
    const id=q.merge?entry.signature:entry.key
    const match=groups.get(id)
    if(match)match.history.push(entry)
    else groups.set(id,{...entry,history:[entry]})
  }
  return [...groups.values()]
}
