import {createContext,useContext,useMemo} from 'react'
import {I} from './Charts'
import {Card} from './ui'
import {InsightLogo} from './InsightLogo'
import {usePolicy,WorkContext} from './WorkPriorities'
import {scopeKey,initialPlan,workSummary} from './work-priorities'
import {skillRows} from './review-evidence'
import {departmentReport} from './department-report'
import {departmentReviews,peerReviews,type OrgReview} from './organization-review'
import type {Peer,Benchmark} from './peer-insights'
import type {Signals} from './org-reading'

export type AskProfile=(question:string)=>void
export const OrganizationQuestions=createContext<OrgReview[]|undefined>(undefined)

export function useOrganizationReviews(p?:{title:string;subtitle?:string;insights?:Signals;peers?:Peer[];refData?:Benchmark}){
  const {rules}=usePolicy()
  const plans=useContext(WorkContext)?.plans
  const s=p?.insights
  return useMemo(()=>{
    if(p?.peers)return peerReviews(p.peers,p.refData)
    if(!s?.facts||!p||s.children?.length)return []
    const unit=p.subtitle??''
    const plan=plans?.get(scopeKey(unit,p.title,s.work.period))??initialPlan(unit,p.title,s.work)
    const work=workSummary(plan,skillRows(s))
    const report=s.department?departmentReport(s,work,rules):undefined
    return departmentReviews(s,report,work)
  },[s,p?.peers,p?.refData,p?.title,p?.subtitle,plans,rules])
}

export function Questions({ask}:{ask:AskProfile}){
  const items=useContext(OrganizationQuestions)
  if(items&&!items.length)return null
  return <Card className="dm-questions">
    <h2><InsightLogo size={28}/>问问智询</h2>
    <div>{items?.slice(0,4).map(({question,key})=>
      <button type="button" key={key} data-topic={key} onClick={()=>ask(question)}>{question}<I k="right" s={17}/></button>)}</div>
  </Card>
}
