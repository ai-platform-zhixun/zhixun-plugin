import {CapabilityReview,CapabilityCard} from './CapabilityReview'
import {StaffCard,StaffReview} from './StaffReview'
import {useState,type ReactNode} from 'react'
import {departmentReport,tabs,type Report,type Panel} from './department-report'
import {useDepartmentWork,usePolicy} from './WorkPriorities'
import {InsightLogo} from './InsightLogo'
import {I} from './Charts'
import {StructureReview} from './StructureReview'
import {ShareRing} from './OrgTopics'
import {Trend} from './OrgInsights'
import type {Signals,OpenDetail} from './org-reading'

export function useDepartmentReport(s:Signals){
 const {rules}=usePolicy()
 const {summary}=useDepartmentWork('飞创公司',s.team.staffing?.label??'',s)
 return s.department?departmentReport(s,summary,rules):undefined
}
const total=(a:number[])=>a.reduce((s,v)=>s+v,0)
function Chart({p,s}:{p:Panel;s:Signals}){
 const {kind,rows,labels}=p
 if(!rows.length)return <span>本期无对应记录</span>
 const max=Math.max(1,...rows.flatMap(([, ...v])=>v))
 if(kind==='trend')return <div className="di-trend ev-split"><Trend points={s.run.trend} reference={s.facts.groupRate}/>
   {!!s.run.positions?.length&&<div className="dm-rank-history" aria-label="近六个月集团饱和度排名">{s.run.positions.slice(-6).map(([m,pos,n])=><span key={m} data-risk={p.rankRule?.months.includes(m)} title={n+' 个部门'}>{Number(m.slice(-2))} 月<b>第 {pos} 名</b></span>)}</div>}
   <div className="di-comparison"><span><i/>集团平均 <b>{s.facts.groupRate}%</b></span><span>本月 <b data-abnormal={(s.run.trend.at(-1)?.[1]??0)>(p.rankRule?.limit??110)}>{s.run.trend.at(-1)?.[1]}%</b></span></div></div>
 if(kind==='ring')return <div className="dm-ring"><ShareRing value={rows[0][1]} total={total(rows.map(r=>r[1]))} label="登记覆盖率"/>
   <div>{rows.map(([l,v])=><div key={l}>{l}　<b>{v} 项</b></div>)}</div></div>
 if(kind==='tiles')return <div className="dm-tiles">{rows.map(([l,v])=><div key={l}><b>{v} 人</b>{l}</div>)}</div>
 if(kind==='table'||kind==='heat')return <table className={'dm-table dm-'+kind}>
   <thead><tr><th>{p.id==='advanced'?'智能应用开发':p.id==='pressure'?'岗位':p.id==='skill-grade'?'低于参考':p.id==='ability'?'技能':'类别'}</th>{labels.map(l=><th key={l}>{l}</th>)}</tr></thead>
   <tbody>{rows.map(([l,...v])=><tr key={l} data-hot={p.highlight?.includes(l)}><td>{l}</td>{v.map((n,i)=><td key={i} data-level-value={n>0} style={kind==='heat'&&n?{backgroundColor:(p.id==='skill-grade'||p.id==='care'?'rgba(236,152,36,':'rgba(55,133,243,')+(.1+.28*n/max)+')'}:{}}>{n}</td>)}</tr>)}</tbody></table>
 return <div className={'dm-rows dm-'+kind}>
  {rows.map(([name,...v])=><div className="dm-row" key={name} data-hot={p.highlight?.includes(name)}><span>{name}</span>
    {kind==='stack'?<div className="dm-stackbar">{v.map((n,i)=>n>0&&<b key={i} data-tone={i} style={{flex:n}} title={labels[i]+' '+n}>{n}</b>)}</div>
    :<div>{v.map((n,i)=><div className="dm-track" key={i}><div><i data-tone={kind==='bars'?1:i} style={{width:n/max*100+'%'}}/></div><b>{n}</b></div>)}</div>}
   </div>)}
   <div className="dm-key">{labels.map((l,i)=><span key={l}><i data-tone={kind==='bars'?1:i}/>{l}</span>)}</div>
 </div>
}
export function BriefCard({model,tab=0}:{model:Report;tab?:number}){
 const {intro,scope,count,focus}=model.briefs[tab]
 const label=tab?tabs[tab]+'摘要':'部门摘要'
 return <section className="dm-brief" aria-label={label} data-warn={count>0}>
   <div className="dm-brief-main">
     <div className="dm-intro"><InsightLogo size={28}/><h2>{intro}</h2></div>
     <p>{scope}{focus&&<span>{focus}</span>}</p>
   </div>
   <div className="dm-brief-count">{count>0?<><b>{count}</b><span>项需关注</span></>:<span>本期无提醒</span>}</div>
 </section>
}
export function Item({p,s,extra}:{p:Panel;s:Signals;extra?:ReactNode}){
 const warn=p.keys.length>0
 // A descriptive breakdown can explain another alert without being a separate check.
 const evaluated=['tenure','register','advanced','load','pressure','care','travel','allocation','coord'].includes(p.id)
 const detail=!!p.detail?.length&&<details><summary>查看依据 · {p.detail.length} 项</summary><div>{p.detail.map(line=><p key={line}>{line}</p>)}</div></details>
 return <article data-problem={warn} data-item={p.id} className={'sr-block di-card dm-item sr-'+p.id}>
  <header><I k="graph"/><h2>{p.name}</h2>{(warn||evaluated)&&<span data-alert={warn} data-priority={p.rankRule?.flagged}>{p.rankRule?.flagged?'重点关注':warn?'需关注':'正常'}</span>}</header>
  <div className="di-body">
   <figure className="sr-panel" aria-label={p.name+'依据'}>{p.rankRule&&p.rankRule.peers>1&&<div className="dm-risk-rule">重点关注饱和度最高的 {p.rankRule.percent}%<span>{p.rankRule.peers} 个部门 · 前 {Math.ceil(p.rankRule.peers*p.rankRule.percent/100)} 名</span></div>}<Chart p={p} s={s}/></figure>
   {warn&&<div className="di-findings"><strong><InsightLogo size={26}/>智询洞察</strong>
    <div className="di-finding"><h3>{p.title}</h3><p>{p.analysis}</p><div><b>建议</b><span>{p.advice}</span></div></div>
    {detail}
    {extra}
   </div>}
  </div>
  {p.fact&&<div className="dm-fact">{p.fact}</div>}
  {!warn&&detail}
 </article>
}
export function DepartmentDetails({model,name,tab,back}:{model:Report;name:string;tab:number;back:()=>void}){
 const items=model.items.filter(p=>p.tab===tab)
 return <div className="sr-review dm-review" data-tab={tab}>
  <div className="sr-top"><button onClick={back}><I k="back" s={17}/>返回智询洞察</button>
   <h1>{name} · {tabs[tab]}</h1><span>{tab===4?model.s.department?.periods[0]+' · 已核工时':model.s.run.day?.date}</span>
  </div>
  {tab===3?<CapabilityReview model={model}/>:tab===2?<StaffReview model={model}/>:<>
  <BriefCard model={model} tab={tab}/>
  {Array.from(new Set(items.map(p=>p.area))).map((area,i)=><section className="dm-area wk-area" key={area}>
    <h2><i>0{i+1}</i>{area}</h2>
    {items.filter(p=>p.area===area).map(p=><Item p={p} key={p.id} s={model.s}/>)}
  </section>)}
  </>}
 </div>
}
function Care({names}:{names:string[]}){
 const [shown,toggle]=useState(false)
 return <div className="di-care"><button aria-expanded={shown} onClick={()=>toggle(!shown)}>{shown?'收起':'查看'}关怀名单 · {names.length} 人</button>{shown&&<p>{names.join('、')}</p>}</div>
}
export function Extracts({model,open,report,names,tab}:{model:Report;open:OpenDetail;report?:boolean;names?:string[];tab:number}){
 if(!model.counts[tab])return null
 const {s}=model
 const members=!report&&names?.length===model.hours.lasting&&model.c.personal===110&&model.c.duration===3?names:undefined
 return <section className="dm-section" data-evidence={['','structure','staffing','capability','effort'][tab]} tabIndex={-1}>
  <div className="dm-label"><h3>{tabs[tab]}</h3><span>{model.counts[tab]} 项需关注</span>
    {!report&&<button aria-label={tabs[tab]+'维度详情'} onClick={()=>open(tab)}>维度详情<I k="right" s={16}/></button>}</div>
  <ol className="dm-issues" aria-label={tabs[tab]+'关注问题'}>{model.issues[tab].map((text,i)=><li key={text}><b>{i+1}</b>{text}</li>)}</ol>
  {tab===3?<div className="pf-grid ca-extract">{model.items.filter(p=>p.tab===3&&p.keys.length).map(p=><CapabilityCard key={p.id} p={p}/>)}</div>:tab===2?<div className="pf-grid">{model.items.filter(p=>p.tab===2&&p.keys.length).map(p=><StaffCard p={p} key={p.id}/>)}</div>:tab===1?<StructureReview signals={s} people={false} name="" extract back={()=>open(1)}/>:model.items.filter(p=>p.tab===tab&&p.keys.length>0).map(p=>
    <Item p={p} key={p.id} s={s} extra={p.id==='care'&&members?.length?<Care names={members}/>:null}/>)}
 </section>
}
