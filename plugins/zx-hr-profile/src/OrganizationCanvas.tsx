import {Trend} from './OrgInsights'
import {useState} from 'react'
import {I} from './Charts'
import {InsightLogo} from './InsightLogo'
import {Loading} from './Loading'
import {StaffCard} from './StaffReview'
import {CapabilityCard} from './CapabilityReview'
import {Item} from './DepartmentReview'
import type {Signals} from './org-reading'
import {evidenceQuestion,adviceQuestion,type OrgReview,type Evidence} from './organization-review'

function Plot({data,table,s}:{data:Evidence;table:boolean;s?:Signals}){
 const {panel:p,name,labels,rows,unit,focus}=data
 const [all,expand]=useState(false)
 if(!table&&p&&s){
   if(p.tab===3)return <CapabilityCard p={p}/>
   if(p.tab===2)return <StaffCard p={p}/>
   return <Item p={p} s={s}/>
 }
 if(!table&&name==='近月饱和度'&&s&&rows.length>1){
   const last=rows.at(-1)!
   const limit=s.facts.groupRate
   return <section className="oq-plot oq-trend" aria-label={name}>
     <h3>{name}<small>{Number(last[0].slice(-2))} 月 · {last[1]}%</small></h3>
     <div className="oq-legend"><span><i data-index="0"/>本部门</span>{limit!=null&&<span><i data-index="1"/>集团平均 {limit}%</span>}</div>
     <Trend points={s.run.trend} reference={limit}/>
   </section>
 }
 const limit=Math.max(1,...rows.flatMap(([, ...values])=>values))
 const visible=table||all?rows:rows.slice(0,6)
 return <section className="oq-plot" aria-label={name}>
   <h3>{name}{!p&&<small>单位 · {unit}</small>}</h3>
   {table?<div className="oq-table"><table><thead><tr><th>项目</th>{labels.map(l=><th key={l}>{l}</th>)}</tr></thead>
    <tbody>{rows.map(([label,...values])=><tr key={label} data-focus={focus===label}><th>{label}</th>{values.map((n,i)=><td key={i}>{n<0?'—':n}</td>)}</tr>)}</tbody></table></div>:
    <><div className="oq-legend">{labels.map((label,i)=><span key={label}><i data-index={i}/>{label}</span>)}</div>
      {visible.map(([label,...values])=><div key={label} className="oq-row" data-focus={label===focus}>
        <span>{label}</span><div>{values.map((n,i)=><div key={i} className="oq-track" aria-label={label+' '+labels[i]+' '+n+unit}>
          <div><i data-index={i} style={{width:(100*n/limit)+'%'}}/></div><b>{n}</b></div>)}</div></div>)}
      {rows.length>6&&<button type="button" aria-expanded={all} onClick={()=>expand(!all)}>{all?'收起':'查看全部 '+rows.length+' 项'}</button>}
    </>}
   {p?.detail?.length&&table?<details><summary>查看依据</summary>{p.detail.map(t=><p key={t}>{t}</p>)}</details>:null}
 </section>
}

type Props={name:string;view:OrgReview;pending:boolean;signals?:Signals;reset:()=>void;ask:(q:string)=>void;others:OrgReview[]}
export function OrganizationCanvas({name,view,pending,signals,reset,ask,others}:Props){
 const [table,setTable]=useState(!!view.table)
 if(pending)return <div className="oq-wait" aria-busy="true"><Loading inline/><h2>{view.question}</h2></div>
 const follow=others.filter(v=>v.key!==view.key).slice(0,2)
 return <section className="oi-board od-board pf-board sr-review oq-canvas" data-topic={view.key} aria-label="组织专题分析">
   <header className="oq-tools"><button type="button" onClick={reset}><I k="back" s={17}/>返回智询洞察</button>
    <strong>{name}</strong><span>{view.tier==='岗位'?'部门画像':'直属'+view.tier+'对比'}</span></header>
   <div className="oq-intro">
    <div><InsightLogo size={27}/>智询洞察</div>
    <h2>{view.title}</h2><p>{view.analysis===view.title?view.question:view.analysis}</p>
   </div>
   <div className="oq-switch"><h3>分析依据</h3><button type="button" aria-pressed={table} onClick={()=>setTable(!table)}>{table?'查看图表':'查看数据表'}</button></div>
   <div className="oq-plots pf-grid">{view.charts.map(c=><Plot key={c.name} data={c} table={table} s={signals}/>)}</div>
   <section className="oq-next"><h3><InsightLogo size={24}/>智询建议</h3><p>{view.advice}</p></section>
   <section className="dm-questions"><h2>继续追问</h2><div>
     {[table?adviceQuestion:evidenceQuestion,...follow.map(v=>v.question)].map(q=><button type="button" key={q} onClick={()=>ask(q)}>{q}<I k="right" s={16}/></button>)}
   </div></section>
 </section>
}
