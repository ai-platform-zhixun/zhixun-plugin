import { useLayoutEffect,useRef,useState,type ReactNode } from 'react'
import { I } from './Charts'
import { InsightLogo } from './InsightLogo'
import { EmployeeLeadership, EmployeeIdentity, Engagement } from './EmployeeCards'
import { EmployeeFile } from './EmployeeFile'
import { Benchmarks } from './EmployeeLeadership'
import { useInsightTopic } from './OrgTopics'
import { Card } from './ui'
import { Effort, EmployeeSkills, Pulse, Radar } from './EmployeeCharts'
import { EmployeePerformance } from './EmployeePerformance'
import { CareerReview, SkillAnalysis, AchievementAnalysis, EngagementAnalysis } from './EmployeeDepth'
import { WorkReview } from './EmployeeWorkReview'
import { employeeTopics, type EmployeeReading } from './employee-reading'
import { PersonalityPanel, PreferenceLabels, Ratings } from './EmployeePersonality'
import { Loading } from './Loading'
import type { EmployeeCanvas } from './ProfileDialogue'
import type { EmployeeReview } from './employee-review'

const topics=employeeTopics.map((name,i)=>[name,['user','work','medal','compare','degree','clock','trend'][i]] as const)
type Props={reading:EmployeeReading;tab:number;report:boolean;to:(i:number)=>void;ask:(question?:string)=>void;evidence:(i:number)=>ReactNode
  canvas?:EmployeeCanvas;reset?:()=>void}
type Detail={x:EmployeeReading}

function DetailLayout({children}:{children:ReactNode}){
  const ref=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const layout=ref.current
    const scroll=layout?.closest<HTMLElement>('.v2-main')
    if(!layout||!scroll)return
    const setHeight=()=>layout.style.setProperty('--ed-visible',scroll.clientHeight+'px')
    setHeight()
    const observer=new ResizeObserver(setHeight)
    observer.observe(scroll)
    return ()=>observer.disconnect()
  },[])
  return <div className="ed-layout" ref={ref}>{children}</div>
}

function ProfessionalJourney({x}:Detail){
  return <div className="ep-path">
    <h4>{x.overview.area}<small>专业历练</small></h4>
    {x.overview.external.map(r=><div key={r.when+r.name}><time>{r.when}</time><b>{r.name}</b><span>{r.note}</span></div>)}
    {x.career.slice().reverse().map(r=><div key={r.start+r.department}>
      <time>{r.start} 至 {r.end||'今'}</time>
      <span><b>{r.department}</b> · {r.job}</span>
      <span>{r.skills.join('、')}</span>
    </div>)}
    {!x.career.length&&<p>暂无任职经历。</p>}
    {x.career.some(r=>r.skills.length>0)&&<small>技能按本人登记的使用时期列示。</small>}
  </div>
}

function Style({x}:Detail){
  if(x.personality)return <PersonalityPanel key={x.member.id} x={x} result={x.personality}/>
  return <div className="ep-split ep-style">
    <div className="ep-field"><h4>协作评价 {x.radar.length>0&&<small>{x.feedback[0].轮次}</small>}</h4><Radar x={x}/></div>
    <div><h4>工作中的表现</h4>
      {x.style.map(r=><div key={r.情境} className="ep-pair"><span>{r.情境}</span><b>{r.观察结果}</b></div>)}
      {x.example?<p>{x.example.具体行为}</p>:<small>暂无核准的观察记录</small>}
    </div></div>
}

function EngagementDetails({x}:Detail){
  return <>
    <div className="ep-split"><div className="ep-field"><h4>敬业度综合评价<small>{x.overview.cycle}</small></h4>
      <Engagement x={x}/>
      <small>评价选取责任落实、沟通表达、协作推进三项。360° 评价按同事及下级反馈人数加权，领导单列，两方各占一半。仅与部门同轮双来源完整者比较。</small>
    </div><Ratings x={x}/></div>
    <h4>敬业度回访</h4><Pulse x={x}/>
  </>
}

function SkillsDetail({x}:Detail){
  const f=x.matchedSkills
  return <>
    {!!f.required&&<div className="ep-field"><h4>岗位必需技能　{f.matched} / {f.required}</h4>
      <div className="ec-require">{f.items.map(s=><span key={s} data-tone={f.missing.includes(s)?'caution':'positive'}>
        {s}　{f.missing.includes(s)?'未登记':x.skills.find(r=>r.name===s)?.level}</span>)}</div>
      {!!f.extra&&<small>已登记的优先技能　{f.more.join('、')}</small>}
    </div>}
    <EmployeeSkills x={x}/>
  </>
}

const charts=[EmployeeFile,ProfessionalJourney,SkillsDetail,Style,EmployeePerformance,Effort,EngagementDetails]
const details=[null,CareerReview,SkillAnalysis,null,AchievementAnalysis,WorkReview,EngagementAnalysis] as const

function ReviewHeader({view,reset,choose,ask}:{
  view:EmployeeReview;reset?:()=>void;choose:(i:number)=>void;ask:()=>void
}){
  return <Card className="ep-decision" data-decision={view.key}>
    <header>
      <h2><InsightLogo size={26}/>{view.title}</h2>
      <button className="ep-link" type="button" onClick={reset}><I k="restore" s={15}/>返回原画像</button>
    </header>
    <p className="ep-question">{view.question}</p>
    <div className="ep-judgement"><p><b>洞察结论</b>{view.conclusion}</p><p><b>用人建议</b>{view.advice}</p></div>
    {view.comparison?<div className="v2-scroll"><table className="ep-compare" aria-label="跨维度依据对照">
      <thead><tr><th>维度</th><th>本人记录</th><th>对用人的影响</th></tr></thead>
      <tbody>{view.panels.map(({index,fact,reason})=><tr key={index}>
        <th><button type="button" className="ep-link" onClick={()=>choose(index)}>{employeeTopics[index]}</button></th>
        <td>{fact}</td><td>{reason}</td></tr>)}</tbody>
    </table></div>:<nav className="ep-proof" aria-label="查看本轮图表">
      {view.panels.map(({index,fact})=><button key={index} type="button" onClick={()=>choose(index)}>
        <span><I k={topics[index][1]} s={17}/>{employeeTopics[index]}<I k="right" s={14}/></span>
        <strong>{fact}</strong>
      </button>)}
    </nav>}
    <button className="ep-link" type="button" onClick={ask}>追问智询<I k="right" s={15}/></button>
  </Card>
}

export function EmployeeDashboard({reading:x,tab:target,to,ask,report,evidence,canvas,reset}:Props){
  const [layout,setLayout]=useState<'two'|'three'>('three')
  const view=canvas?.complete,waiting=canvas?.pending
  const tab=view||waiting?0:target
  const {review,choose}=useInsightTopic()
  function chapter(i:number){
    const Chart=charts[i]
    const Analysis=tab&&x.isExecutive?details[i]:null
    const [title,icon]=topics[i]
    return <section key={title} className="ep-section" data-topic={i} tabIndex={-1} aria-label={title}>
      <Card className="ep-panel">
        <header><h2><I k={icon} s={23}/>{title}</h2>
          {i===3&&x.personality&&!x.personality.report&&<PreferenceLabels result={x.personality}/>}
          {tab!==1&&<button className="ep-link" onClick={()=>to(tab?0:i+1)}>{tab?'返回综合洞察':'单独查看'}<I k="right" s={16}/></button>}
        </header>
        {Analysis&&<Analysis key={x.member.id} x={x} open={to}/>}
        {view&&i===0?<p>{x.direction}</p>:!Analysis?<Chart x={x}/>:i===2?<EmployeeSkills x={x}/>:
          i===4?<EmployeePerformance x={x} detailed/>:i===6?<EngagementDetails x={x}/>:null}
        {tab&&i===3&&x.personality?.report&&x.style.length>0?<div className="ed-observed">
          <h4>主管工作观察<small>独立于测评结果</small></h4>
          <dl className="ed-metrics">{x.style.map(r=><div key={r.情境}><dt>{r.情境}</dt><dd>{r.观察结果}</dd></div>)}</dl>
        </div>:null}
        {tab>0&&(i===2||i===6)&&<Benchmarks x={x} open={to} show={i===2?'skills':'ratings'}/>}
        {view&&<div className="ep-note">
          <h3><InsightLogo size={22}/>智询洞察</h3><p>{view.panels.find(p=>p.index===i)?.reason}</p>
        </div>}
        {(i!==0||view)&&<details><summary>查看{title}依据</summary>{evidence(i)}</details>}
      </Card>
    </section>
  }
  const side=!!(tab||view||waiting)
  const identity=<EmployeeIdentity x={x} open={to} tab={tab} layout={layout} switchLayout={setLayout} side={side} showLayout={!side&&!report}/>
  const content=waiting?<Card className="ep-wait" aria-busy="true">
      <Loading inline/>
      <h2>{waiting.title}</h2>
      <p>{waiting.panels.map(p=>employeeTopics[p.index]).join('　·　')}</p>
      <div aria-hidden="true"/>
    </Card>:view?<section ref={review} className="oi-review ep-analysis" aria-label="本轮用人洞察">
      <ReviewHeader view={view} choose={choose} reset={reset} ask={()=>ask()}/>
      {view.key==='select'&&<Card className="ex-cross"><Benchmarks x={x} open={to}/></Card>}
      <div className="od-stack">{view.panels.map(p=>chapter(p.index))}</div>
    </section>:tab?chapter(tab-1):<EmployeeLeadership x={x} layout={layout} open={to} ask={ask} report={report}/>
  return <section className="oi-board od-board ep-board" data-reading={side} data-report={report} aria-label="员工画像">
    {side?<DetailLayout>{identity}<div className="ed-body">{content}</div></DetailLayout>:<>{identity}{content}</>}
  </section>
}
