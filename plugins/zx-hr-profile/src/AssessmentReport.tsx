import {scrollPixels} from './workbench-zoom'
import {useRef,useState} from 'react'
import {recommendations,topMotives,type Assessment,type Indicator} from './assessment-report'
import {behaviorLabel,healthTopic,workFindings} from './assessment-language'
import {coveredTop} from './OrgTopics'

type Subject={name:string;unit:string;gender?:string|null}
const chapters=['综合评价','典型特征','能力分析','动力类型分析']
const sections=[['岗位工作能力',0,4],['个性特质',4,14],['心理健康',14,17]] as const
const duration=(n:number)=>Math.floor(n/60)+' 分 '+n%60+' 秒'
const average=(items:Indicator[])=>Number((items.reduce((n,p)=>n+p.score,0)/items.length).toFixed(2))

function ScoreProfile({items,jump}:{items:Indicator[];jump:(key:string)=>void}){
  const curve=items.map((item,i)=>[i*100+50,20*(9-item.score)].join(',')).join(' ')
  return <div className="ar-chart" role="group" aria-label="素质画像">
    <div className="ar-groups">{sections.map(([label,start,end])=>
      <button type="button" key={label} onClick={()=>jump(label)}><span>{label}</span><strong>{average(items.slice(start,end))}</strong></button>)}</div>
    <div className="ar-plot">
      {[9,7,5,3,1].map(n=><div key={n} className="ar-rule" style={{top:(9-n)*12.5+'%'}}><span>{n}</span></div>)}
      <svg viewBox="0 0 1700 160" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={curve} vectorEffect="non-scaling-stroke" fill="none" stroke="currentColor" strokeWidth="2"/>
      </svg>
      {items.map(p=>{
        const topic=healthTopic(p.name)
        const meaning=topic?p.description:behaviorLabel(p.name,p.grade)??p.grade
        return <button type="button" key={p.name} data-grade={topic?undefined:p.grade} onClick={()=>jump(p.name)}
          title={p.description} aria-label={(topic??p.name)+' '+p.score+' 分，'+meaning+'，查看释义'}>
          <strong style={{top:(9-p.score)*12.5+'%'}}>{p.score}</strong><span>{topic??p.name}</span>
        </button>
      })}
    </div>
  </div>
}

function Evaluation({report,subject,jump}:{report:Assessment;subject:Subject;jump:(key:string)=>void}){
  const best=topMotives(report)
  return <>
    <div className="ar-overview">
      <div className="ar-mark">
        <div><strong>{report.overall.toFixed(2)}</strong><span> / 9</span></div>
        <div><span aria-label={report.stars+' 星'}>{'★'.repeat(report.stars)}{'☆'.repeat(5-report.stars)}</span>
        <b>{recommendations[report.stars-1]}</b></div>
      </div>
      <div className="ar-meta">
        <strong>{report.project}</strong>
        <div>{[subject.name,subject.gender,subject.unit].filter(Boolean).map((v,i)=><span key={i}>{v}</span>)}</div>
        <div><span>测评日期　{report.day}</span><span>报告编号　{report.number}</span></div>
        <div><span>答题　{report.answered} / {report.total}</span>
          <span>用时　{duration(report.seconds)} / {duration(report.limit)}</span></div>
      </div>
    </div>
    <div className="ar-stars" aria-label="测评星级">{recommendations.map((label,i)=>
      <span key={label} aria-current={i+1===report.stars?'true':undefined}><span>{i+1} 星</span>{label}</span>)}</div>
    <h4>素质画像<small>测评者得分 · 9 分制</small></h4>
    <ScoreProfile items={report.points} jump={jump}/>
    <div className="ar-findings">{['优势','待发展'].map((grade,i)=>{
      const selected=workFindings(report.points,grade)
      return <div key={grade} data-grade={grade}><b>{i?'不足':'优势'}</b>
        {selected.length?<ul>{selected.map(p=><li key={p.name}>{behaviorLabel(p.name,p.grade)}</li>)}</ul>:<span>本次测评未列出</span>}</div>
    })}</div>
    <h4>动力偏好<small>工作价值观前三项</small></h4>
    <div className="ar-top">{best.map((m,i)=><div key={m.name}>
      <b><span>{i+1}</span>{m.name}</b><p>{m.brief}</p></div>)}</div>
  </>
}

function Features({report}:{report:Assessment}){
  return <>
    {report.featureIntro&&<p>{report.featureIntro}</p>}
    <div className="ar-features">{['优势','待发展'].map((grade,i)=>{
      const items=workFindings(report.points,grade).filter(p=>p.application)
      return <div key={grade} data-grade={grade}>
        <h4>{i?'避免劣势':'发挥优势'}<small>{items.length} 项</small></h4>
        {items.map(p=><article key={p.name}><b>{behaviorLabel(p.name,p.grade)}<span>{p.name} · {p.score} 分</span></b><p>{p.application}</p></article>)}
        {!items.length&&<p>本次报告未列出此类建议。</p>}
      </div>
    })}</div>
  </>
}

function Scale({p,selected,onSelect}:{p:Indicator;selected:boolean;onSelect?:()=>void}){
  const topic=healthTopic(p.name)
  if(topic)return <div className="ar-indicator ar-health" data-anchor={p.name} data-selected={selected} tabIndex={-1}>
    <div className="ar-health-score">
      <div><b>{topic}</b><small>原量表 · {p.name}</small></div>
      <div><b>{p.score}</b> / 9</div>
    </div>
    <div><p>{p.description}</p>{p.application&&<p>{p.application}</p>}</div>
  </div>
  const content=<><span>{p.name}</span><span><i><i style={{width:p.score*100/9+'%'}}/></i><b>{p.score}</b></span><span>{p.grade}</span></>
  return <div className="ar-indicator" data-anchor={p.name} data-selected={selected} tabIndex={-1}>
    {onSelect?<button type="button" className="ex-scale" data-grade={p.grade}
      aria-pressed={selected} onClick={onSelect} onFocus={onSelect}>{content}</button>:
      <div className="ex-scale" data-grade={p.grade}>{content}</div>}
    <p>{p.description}</p>
  </div>
}

function Analysis({report,selected,select}:{report:Assessment;selected:string;select:(key:string)=>void}){
  return <>{sections.map(([label,start,end])=>{
    const points=report.points.slice(start,end)
    return <section className="ar-scales" key={label} aria-label={label} data-anchor={label} tabIndex={-1}>
      <h4>{label}<em>{average(points)}</em><small> / 9</small></h4>
      {label==='心理健康'
        ?<div className="ar-table-head"><span>关注方面</span><span>原始得分</span><span>测评表现</span></div>
        :<div className="ar-table-head"><span>指标</span><span>得分及等级</span><span>释义</span></div>}
      {points.map(p=><Scale p={p} key={p.name} selected={selected===p.name}
        onSelect={start===4?()=>select(p.name):undefined}/>)}
    </section>
  })}</>
}

function Motivation({report}:{report:Assessment}){
  const best=topMotives(report)
  return <>
    <h4>工作价值观<small>动力偏好 · 100 分制</small></h4>
    <p>{report.valueIntro||'工作价值观反映在职业选择和工作中更看重的条件。分数表示偏好强度，没有好坏之分。重点阅读前三项，最高分对应主要动力。'}</p>
    <div className="ar-motives" aria-label="工作价值观详解">
      <div className="ar-table-head"><span>测评结果</span><span>得分</span><span>工作价值观详解</span></div>
      {report.values.map(m=><div className="ar-indicator" key={m.name} data-priority={best.includes(m)}>
        <div className="ec-report-bar"><span>{m.name}</span><i><i style={{width:m.score+'%'}}/></i><b>{m.score}</b></div>
        <p>{m.detail}</p>
      </div>)}
    </div>
    <h4>激励建议</h4>
    <p>{report.incentiveIntro||'最看重'+best.map(m=>m.name).join('、')+'，可从以下三方面提供支持。'}</p>
    <div className="ar-top ar-action">{best.map((m,i)=><article key={m.name}>
      <b><span>{i+1}</span>{m.name}</b><ul>{m.actions.map((action,k)=><li key={k}>{action}</li>)}</ul></article>)}</div>
  </>
}

export function AssessmentReport({report,subject}:{report:Assessment;subject:Subject}){
  const root=useRef<HTMLDivElement>(null)
  const [selected,select]=useState('')
  function jump(key:string){
    const el=root.current
    const target=Array.from(el?.querySelectorAll<HTMLElement>('[data-anchor]')??[]).find(t=>t.dataset.anchor===key)
    if(!el||!target)return
    const scroll=el.closest<HTMLElement>('.v2-main')
    const top=scroll?.getBoundingClientRect().top??0
    const pinned=coveredTop(target)
    const heading=target.closest<HTMLElement>('.ar-scales')
    // Keep the group in view only when it fits below the fixed employee card.
    const available=(scroll?.clientHeight??window.innerHeight)-pinned-30
    const dest=heading&&scrollPixels(heading,heading.getBoundingClientRect().height)<=available?heading:target
    const offset=scrollPixels(dest,dest.getBoundingClientRect().top-top)-pinned-15
    target.focus({preventScroll:true})
    if(scroll)scroll.scrollTop+=offset
    else window.scrollBy(0,offset)
    select(key)
  }
  return <div className="ar-report" ref={root} data-anchor="目录" tabIndex={-1}>
    <nav aria-label="个人测评报告目录">{chapters.map((label,i)=>
      <button type="button" key={label} onClick={()=>jump(label)}><span>0{i+1}</span>{label}</button>)}</nav>
    {chapters.map((label,i)=><section className="ar-chapter" aria-label={label} data-anchor={label} key={label} tabIndex={-1}>
      <div className="ar-heading"><h3>{label}</h3>{i===0?<small>性格测评 · 个人版报告</small>:
        <button type="button" onClick={()=>jump('目录')}>返回目录 ↑</button>}</div>
      {i===0?<Evaluation report={report} subject={subject} jump={jump}/>:i===1?<Features report={report}/>:
        i===2?<Analysis report={report} selected={selected} select={select}/>:<Motivation report={report}/>}
    </section>)}
  </div>
}
