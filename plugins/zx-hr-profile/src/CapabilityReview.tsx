import {useState} from 'react'
import type {Panel,Report,Row} from './department-report'
import {levels,skillDetail,type Skill} from './capability-panels'
import {InsightLogo} from './InsightLogo'
import {I} from './Charts'
import {Ring} from './StaffReview'

const sum=(ns:number[])=>ns.reduce((s,n)=>s+n,0)
const icons:Record<string,string>={ability:'grid','skill-grade':'columns',coverage:'pie',register:'table',advanced:'medal',concentration:'people',additional:'link',support:'graph'}

function Bars({rows,labels,highlight}:{rows:Row[];labels:string[];highlight?:string[]}){
 const max=Math.max(1,...rows.map(([, ...v])=>sum(v)))
 const stacked=labels.length>1
 return <div className="ca-bars">
   <div className="pf-legend">{labels.map((l,i)=>i!==2||rows.some(r=>r[3])?<span key={l}><i data-series={i}/>{l}</span>:null)}</div>
   {rows.map(([name,...v])=><div className="ca-bar" key={name} data-low={highlight?.includes(name)}>
    <span>{name}</span><div>{v.map((n,i)=>n>0&&<b key={i} data-series={i} data-narrow={n/max<.085&&stacked} style={{width:n*100/max+'%'}} title={labels[i]+' '+n+' 人'}>{n}</b>)}
    {!sum(v)&&<span>0</span>}</div>
    {stacked&&v.some(n=>n&&n/max<.085)&&<small>{v.join(' / ')}</small>}
   </div>)}
 </div>
}

function SkillMap({p,current,choose}:{p:Panel;current:Skill;choose:(key:string)=>void}){
 const peak=Math.max(1,...p.rows.flatMap(([, ...v])=>v))
 return <table className="pf-matrix ca-heat"><thead><tr><th>技能</th>{levels.map(l=><th key={l}>{l}</th>)}</tr></thead>
 <tbody>{p.rows.map(([label,...v],i)=>{
  const r=p.skills![i],selected=current.key===r.key
  return <tr key={r.key} data-selected={selected} onClick={()=>choose(r.key)}>
   <th><button type="button" aria-pressed={selected}>{label}</button></th>
   {v.map((n,j)=><td key={j} style={n?{backgroundColor:'rgba(32,102,211,'+(.13+.85*n/peak)+')',color:n/peak>.45?'white':undefined}:undefined}>{n}</td>)}
  </tr>
 })}</tbody></table>
}

function CardFigure({p,current,choose}:{p:Panel;current?:Skill;choose?:(key:string)=>void}){
 const {rows,id,labels}=p
 if(!rows.length)return <span>本期无适用记录</span>
 if(id==='ability'&&current&&choose)return <SkillMap p={p} current={current} choose={choose}/>
 if(id==='skill-grade'&&current){
   const result=skillDetail(current)
   return <>
     <h4>{current.name}<small>{current.job} · {current.total} 人</small></h4>
     <Bars rows={result.rows} labels={labels}/>
     <div className="ca-score"><span>达到要求 <b>{current.met} 人</b></span>
       <span data-low={!!current.below}>低于要求 <b>{current.below} 人</b></span>
       {!!current.missing&&<span>未登记 <b>{current.missing} 人</b></span>}</div>
   </>
 }
 if(id==='coverage')return <Ring rows={rows} unit="项"/>
 if(p.kind==='table')return <>
  {id==='advanced'&&<div className="ca-score">{levels.map((l,i)=>{
    const n=sum(rows.map(([, ...v])=>v[i]))
    return i===0&&!n?null:<span data-low={i===3&&!!p.keys.length} key={l}>{l} <b>{n} 人</b></span>
  })}</div>}
  <table className="ca-table"><thead><tr><th>{id==='support'?'方向 · 技能':'职级'}</th>{labels.map(l=><th key={l}>{l}</th>)}</tr></thead>
   <tbody>{rows.map(([l,...v])=><tr key={l} data-low={p.highlight?.includes(l)}><th>{l}</th>{v.map((n,i)=><td key={i}>{n<0?'无记录':id==='support'&&i===1&&!n?'未设':n}</td>)}</tr>)}</tbody>
  </table></>
 return <Bars rows={rows} labels={labels} highlight={p.highlight}/>
}

export function CapabilityCard({p,current,choose}:{p:Panel;current?:Skill;choose?:(key:string)=>void}){
 const warn=!!p.keys.length,select=p.id==='skill-grade'&&current
 const fact=select?current.parts.map(r=>['初级','中级','高级及以上'][r.i]+'要求'+levels[r.target]).join('，'):p.fact
 return <article className={'pf-card ca-card di-card sr-'+p.id} data-item={p.id} data-problem={warn}>
  <header><I k={icons[p.id]}/><h3>{p.name}</h3>
   {select?<select aria-label="选择技能" value={current.key} onChange={e=>choose?.(e.target.value)}>{p.skills?.map(r=><option key={r.key} value={r.key}>{r.name}</option>)}</select>:
    warn?<span data-alert="true">{p.id==='register'?p.keys.length+' 项技能有差距':'需关注'}</span>:p.id==='ability'?<span>{p.rows.length} 项必需技能</span>:null}
  </header>
  {!select&&p.id!=='ability'&&<h4>{p.title}</h4>}
  <figure aria-label={p.name+'依据'}><CardFigure p={p} current={current} choose={choose}/></figure>
  {warn&&<div className="pf-alert di-findings"><strong><InsightLogo size={24}/>智询洞察</strong>
    <div className="di-finding"><p>{p.analysis}</p><div><b>建议</b><span>{p.advice}</span></div></div>
  </div>}
  <footer><span>{fact}</span>
   {p.detail?.length?<details><summary>查看依据 · {p.detail.length} 项</summary>{p.detail.map(line=><p key={line}>{line}</p>)}</details>:null}
  </footer>
 </article>
}

export function CapabilityReview({model}:{model:Report}){
 const cards=model.items.filter(p=>p.tab===3)
 const skills=cards[0].skills??[]
 const [key,set]=useState('')
 const current=skills.find(r=>r.key===key)??skills.find(r=>r.name==='模型评测'&&r.below)??skills.find(r=>r.below)??skills[0]
 const focus=current&&skillDetail(current)
 const changed=skills.some(r=>r.parts.some(x=>x.target!==[1,2,2][x.i]))
 const affected=!changed?model.s.review?.skills?.[1]:undefined
 const warnings=cards.filter(c=>c.keys.length)
 return <>
 <div className="dm-brief pf-summary ca-summary" aria-label="组织能力摘要">
   <div><strong>{warnings.slice(0,2).map(p=>p.title).join('，')||'组织能力本期无提醒'}</strong>
    <p>{cards[3].fact}，{cards[2].title}。</p></div>
   <div><span>专业人员<b>{model.d.prof} 人</b></span><span>必需技能<b>{skills.length} 项</b></span>
    {affected!=null?<span data-low={affected>0}>自评低于要求<b>{affected} 人</b></span>:<span>存在差距<b>{cards[3].keys.length} 项技能</b></span>}</div>
 </div>
 {Array.from(new Set(cards.map(p=>p.area))).map((area,i)=><section className="dm-area pf-section ca-section" key={area}>
    <div><h2>{area}</h2><small>{['按本岗技能登记统计 · 单位 人','部门登记与本岗要求','按技能分别计算，人数不可相加','岗位以外的专业资源和发展方向'][i]}</small></div>
    <div className="pf-grid">{cards.filter(p=>p.area===area).map(p=><CapabilityCard key={p.id} p={p} current={current} choose={set}/>)}</div>
    {!i&&current?.below>0&&focus&&<div className="ca-note" aria-live="polite"><strong><InsightLogo size={26}/>智询洞察</strong><div><b>{focus.title}。</b>{focus.analysis}建议{focus.advice}</div></div>}
 </section>)}
 </>
}
