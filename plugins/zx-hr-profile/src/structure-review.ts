import type { Signals } from './org-reading.ts'
import { share, sum } from './staffing.ts'

export const labels=['初级及以下','中级','高级及以上']
export const shortRole=(name:string)=>name.replace('人工智能','').replace('大模型算法工程师','算法工程师')
export function allocate(n:number,ratios:number[]){
  const exact=ratios.map(v=>v*n/100),counts=exact.map(Math.floor)
  const order=counts.map((v,i)=>({i,f:exact[i]-v})).sort((a,b)=>b.f-a.f)
  for(const {i} of order.slice(0,n-sum(counts)))counts[i]++
  return counts
}
export function deriveStructure(s:Signals,reference=false){
  const policy=s.team.staffing,roles=s.facts.roles
  if(!policy?.posts?.length||!roles?.length||!policy.managerCap||policy.departments.length)return
  const jobs=roles.map(r=>{
    const post=policy.posts?.find(p=>p.label===r.label)
    return {...r,name:shortRole(r.label),levels:post?.levels??[0,0,0],on:post?.on??0,recent:post?.recent??0,task:post?.task??''}
  }).sort((a,b)=>b.n-a.n)
  const actual=[...policy.bands].reverse(),prof=sum(actual),fresh=sum(jobs.map(j=>j.recent))
  if(sum(jobs.map(j=>j.on))!==policy.onDuty||actual.some((v,i)=>v!==sum(jobs.map(j=>j.levels[i]))))return
  const smart=policy.label==='智能产品部'
  const required=smart?['应用工程师','算法工程师','产品经理','评测工程师']:[]
  const missing=required.filter(name=>!jobs.some(j=>j.name===name))
  const gaps=jobs.filter(j=>j.short||j.over)
  const {heads,deputies,expected,planned,managerCap:cap}=policy
  const conflict=heads+deputies>cap||planned+expected>cap
  const managerIssue=conflict||heads!==expected||planned!==deputies
  const ratio=smart&&!reference?[50,30,20]:policy.reference?.slice().reverse()
  const comparable=!!prof&&ratio?.length===3&&sum(ratio)===100
  const goal=comparable?allocate(prof,ratio!):[]
  const changes=goal.flatMap((v,i)=>{
    const diff=actual[i]-v
    return Math.abs(actual[i]*100/prof-ratio![i])>5&&diff?
      [labels[i]+(diff>0?'多 ':'少 ')+Math.abs(diff)+' 人']:[]
  })
  const app=smart?jobs.find(j=>j.name==='应用工程师'):undefined
  const appGap=app&&app.n>0?Math.max(0,2-app.levels[1]):0
  const count=missing.length+gaps.length+Number(managerIssue)+Number(!!changes.length)+Number(!!appGap)
  const gradeText=[changes.length?changes.join('，')+'。':comparable?'各职级比例均在目标范围内。':'暂无可比的职级目标。',
    appGap?'应用岗中级现有 '+app!.levels[1]+' 人，距最低要求还差 '+appGap+' 人。':''].join('')
  const managerText=(conflict?'管理职数超过上限。':managerIssue?'正副职实配与计划不符。':'正副职按计划配齐。')+
    '在册 '+policy.count+' 人，最多 '+cap+' 名管理人员，实配 '+(heads+deputies)+' 名，占 '+share(heads+deputies,policy.count)+'。'
  const jobText=missing.length?'尚未设置'+missing.join('、')+'。':smart?'4 类必设岗位均已设置。':'现设 '+jobs.length+' 类岗位。'
  const seatText=(gaps.length?gaps.map(j=>j.name+(j.over?'超编 '+j.over:'缺编 '+j.short)+' 人').join('，')+'。':'各岗位均按可用编制配齐。')+
    (policy.leave?'其中 '+policy.leave+' 人休产假，仍占编制。':'')
  const staffAlert=smart&&prof>0&&fresh*100<prof*25
  const staffText=prof?prof+' 名专业人员中，'+fresh+' 人近三年首次入职集团，占 '+share(fresh,prof)+
    (smart?(staffAlert?'，低于':'，达到')+'部门设定的 25% 下限。':'。'):'暂无专业人员记录。'
  const summary=[missing.length?jobText:'',gaps.length?seatText:'',managerIssue?managerText:'',changes.length||appGap?gradeText:''].join('')||
    jobText+seatText+gradeText
  return {policy,jobs,smart,missing,gaps,cap,managerIssue,actual,prof,fresh,ratio,goal,app,appGap,changes,count,gradeText,
    managerText,jobText,seatText,staffAlert,staffText,summary}
}
export type Review=NonNullable<ReturnType<typeof deriveStructure>>
