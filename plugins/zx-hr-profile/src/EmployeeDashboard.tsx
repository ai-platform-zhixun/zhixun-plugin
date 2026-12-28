import type { ReactNode } from 'react'
import { I } from './Charts'
import { GroupTitle } from './GroupTitle'
import { InsightLogo } from './InsightLogo'
import { DefaultPortrait } from './LocalRoster'
import { EmployeeLeadership, Benchmarks, Career } from './EmployeeLeadership'
import { useInsightTopic } from './OrgTopics'
import { Card } from './ui'
import { Effort, EmployeeSkills, Pulse, Radar, YearTrack } from './EmployeeCharts'
import { employeeTopics, type EmployeeReading } from './employee-reading'
import { PersonalityPanel, PreferenceLabels } from './EmployeePersonality'
import { Loading } from './Loading'
import type { EmployeeCanvas } from './ProfileDialogue'
import type { EmployeeReview } from './employee-review'

const topics=employeeTopics.map((name,i)=>[name,['user','work','medal','compare','degree','clock','trend'][i]] as const)
type Props={reading:EmployeeReading;tab:number;report:boolean;to:(i:number)=>void;ask:()=>void;evidence:(i:number)=>ReactNode
  canvas?:EmployeeCanvas;reset?:()=>void}
type Detail={x:EmployeeReading}

function Basics({x}:Detail){
  const {member:m}=x
  const degree=x.education.slice().sort((a,b)=>(b.结束月??'').localeCompare(a.结束月??'')).find(r=>r.学校||r.核验==='已核')
  const facts=[
    ['专业方向',x.specialty||m.family],['岗位职级',m.grade],['当前主岗起始',x.home?.生效日],
    ['年度重点工作',m.initiative],['教育经历',degree&&[degree.专业,degree.学历].filter(Boolean).join(' · ')],
    ['资格记录',x.certs.find(c=>c.核验==='已核')?.名称]
  ].filter(([,value])=>value)
  return <div className="ep-split">
    <dl className="ep-facts">{facts.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
    <div className="ep-field"><h4>教育与工作经历</h4><Career x={x}/></div>
  </div>
}

function Contributions({x}:Detail){
  if(!x.outputs.length)return x.tasks.length?<div className="ep-list">{x.tasks.slice(0,4).map((r,i)=><div key={i}><b>{r.任务}</b><span>{r.角色}</span></div>)}</div>:<p>暂无已确认的履职经历。</p>
  return <div className="ep-contributions">
    {x.outputs.slice(0,4).map((r,i)=><div key={i}>
      <div><b>{r.验收日}</b><small>{r.任职阶段||'任职经历'} · 通过验收</small></div>
      <span><b>{r.成果}</b><small>{r.本人工作}</small></span>
      <span>{r.任务角色||r.贡献类型}<small>{r.履职结论||r.任务能力}</small></span>
    </div>)}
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

function Performance({x}:Detail){
  return <div className="ep-split">
    <div><h4>年度绩效</h4><YearTrack x={x}/></div>
    <div className="ep-field"><h4>奖惩情况</h4>
      {x.awards.length?x.awards.map((r,i)=><div key={i} className="ep-pair">
        <span>{r.获得日} · {r.层级}</span><b>{r.名称} · {r.角色}</b></div>):<p>当前资料未见表彰或奖励记录</p>}
      <small>处分资料未接入，不能据此判断有无处分。</small>
    </div></div>
}

const charts=[Basics,Contributions,EmployeeSkills,Style,Performance,Effort,Pulse]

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
  const {member:m}=x
  const view=canvas?.complete,waiting=canvas?.pending
  const tab=view||waiting?0:target
  const {review,choose}=useInsightTopic()
  function chapter(i:number){
    const Chart=charts[i]
    const [title,icon]=topics[i]
    return <section key={title} className="ep-section" data-topic={i} tabIndex={-1} aria-label={title}>
      <Card className="ep-panel">
        <header><h2><I k={icon} s={23}/>{title}</h2>
          {i===3&&x.personality&&!x.personality.report&&<PreferenceLabels result={x.personality}/>}
          <button className="ep-link" onClick={()=>to(tab?0:i+1)}>{tab?'返回综合洞察':'单独查看'}<I k="right" s={16}/></button>
        </header>
        <Chart x={x}/>
        {i===2&&tab>0&&<Benchmarks x={x} open={to} all/>}
        <div className={tab?'ep-note v2-judgment':'ep-note'}>
          <h3><InsightLogo size={22}/>{tab?title:'智询洞察'}</h3><p>{view?.panels.find(p=>p.index===i)?.reason??x.notes[i]}</p>
          {tab>0&&<button className="ep-link" onClick={ask}>追问智询<I k="right" s={16}/></button>}
        </div>
        <details><summary>查看{title}依据</summary>{evidence(i)}</details>
      </Card>
    </section>
  }
  return <section className="oi-board od-board ep-board" data-report={report} aria-label="员工画像">
    {(waiting||view||tab>0)&&<div className="v2-title oi-title"><GroupTitle>
      <div className="ep-id">{m.defaultPortrait?<DefaultPortrait kind={m.defaultPortrait}/>:<I k="user" s={38}/>}
        <div><h1>{m.name}</h1><small>{[m.unit,m.department,m.job,m.grade].filter(Boolean).join('　/　')}</small></div>
        {x.personality&&tab!==4&&!waiting&&(!view||view.panels.some(p=>p.index===3))&&<button className="ep-preferences" onClick={()=>to(4)} aria-label="查看性格测评和协作评价">
          <PreferenceLabels result={x.personality}/><I k="right" s={16}/>
        </button>}
      </div>
    </GroupTitle></div>}
    {waiting?<Card className="ep-wait" aria-busy="true">
      <Loading inline/>
      <h2>{waiting.title}</h2>
      <p>{waiting.panels.map(p=>employeeTopics[p.index]).join('　·　')}</p>
      <div aria-hidden="true"/>
    </Card>:view?<section ref={review} className="oi-review ep-analysis" aria-label="本轮用人洞察">
      <ReviewHeader view={view} choose={choose} reset={reset} ask={ask}/>
      {view.key==='select'&&<Card className="ex-cross"><Benchmarks x={x} open={to}/></Card>}
      <div className="od-stack">{view.panels.map(p=>chapter(p.index))}</div>
    </section>:tab?chapter(tab-1):<EmployeeLeadership x={x} open={to} ask={ask} report={report}/> }
  </section>
}
