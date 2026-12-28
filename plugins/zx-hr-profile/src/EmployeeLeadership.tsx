import type { ReactNode } from 'react'
import type { EmployeeReading } from './employee-reading'
import { I } from './Charts'
import { DefaultPortrait } from './LocalRoster'
import { InsightLogo } from './InsightLogo'
import { Effort } from './EmployeeCharts'
import { Card } from './ui'

type Detail={x:EmployeeReading}
type Props=Detail&{open:(tab:number)=>void;ask:()=>void;report:boolean}
type Reference={count:number;value:string|number|null}

export function Career({x}:Detail){
  return <ol className="ex-career" aria-label="教育与工作轨迹">
    {x.overview.journey.map((r,i)=><li key={i}>
      <time>{r.when}</time><strong>{r.name}</strong><span>{r.note}</span>
    </li>)}
  </ol>
}

function Head({title,icon,onClick}:{title:string;icon:'medal'|'compare'|'clock';onClick:()=>void}){
  return <button className="ex-card-title" onClick={onClick} type="button">
    <I k={icon} s={21}/><b>{title}</b><I k="right" s={16}/>
  </button>
}

function TraitGroups({x}:Detail){
  const p=x.personality
  if(p&&!p.report)return <p>{p.brief}</p>
  if(!p)return <p className="ex-muted">暂无性格测评结果</p>
  return <div className="ex-traits">
    {([['优势',p.positive],['待发展',p.cautions]] as const).map(([title,list])=>
      <div key={title}>
        <small>{title}</small>
        <div>{list.length?list.map(t=>
          <b key={t.title} title={t.description+' '+t.basis}>{t.title}</b>):<span>报告未列出</span>}</div>
      </div>)}
  </div>
}

export function WorkFacts({x}:Detail){
  const s=x.overview.work
  if(!s)return <p className="ex-muted">暂无完整考勤周期</p>
  return <div className="ex-work-facts">
    <span>休假 <b>{s.leave}</b> 天</span>
    <span>出差 <b>{s.trips}</b> 次 <b>{s.days}</b> 天</span>
  </div>
}
export function workPeriod(x:EmployeeReading){
  const s=x.overview.work
  return s?(s.start===s.end?s.start.slice(0,4)+' 年 '+Number(s.start.slice(5))+' 月':
    s.start.slice(0,4)+' 年 '+Number(s.start.slice(5))+' 至 '+Number(s.end.slice(5))+' 月'):''
}

function GroupValue({group}:{group:Reference}){
  return <td title={group.count?'含本人，共 '+group.count+' 人':'缺少可比记录'}>
    {group.value==null?(group.count?'仅 '+group.count+' 人':'—'):<>
      {typeof group.value==='number'?+group.value.toFixed(2):group.value} <small>{group.count} 人</small></>}
  </td>
}

function Bench({title,sub,children,more}:{title:string;sub:string;children:ReactNode;more?:()=>void}){
  return <section className="ex-bench">
    {more?<button onClick={more} type="button"><strong>{title}</strong><small>{sub}</small><I k="right" s={15}/></button>:
      <h4>{title}<small>{sub}</small></h4>}
    <table aria-label={title}>
      <thead><tr><th scope="col">项目</th><th scope="col">本人</th><th scope="col">部门中位</th><th scope="col">公司中位</th></tr></thead>
      <tbody>{children}</tbody>
    </table>
  </section>
}

export function Benchmarks({x,open,all=false}:Detail&{open:Props['open'];all?:boolean}){
  const {comparisons,ratings,cycle,skills}=x.overview
  const rows=all?skills:comparisons.slice(0,4)
  if(!rows.length&&!ratings.length)return <p className="ex-muted">暂缺可比的登记或同轮评价。</p>
  return <div className="ex-benchmarks">
    {!!rows.length&&<Bench title="技能水平" sub="本人登记 · 同一技能登记者" more={all?undefined:()=>open(3)}>
      {rows.map(r=><tr key={r.name}><th scope="row">{r.name}</th><td>{r.level}</td>
        <GroupValue group={r.team}/><GroupValue group={r.company}/></tr>)}
    </Bench>}
    {!all&&ratings.length>0&&<Bench title="同事评价" sub={cycle+' · 5 分制'} more={()=>open(4)}>
      {ratings.map(r=><tr key={r.name}><th scope="row">{r.name}</th>
        <td><span className="ex-score"><span style={{width:r.own*20+'%'}}/>{r.own.toFixed(1)}</span></td>
        <GroupValue group={r.team}/><GroupValue group={r.company}/></tr>)}
    </Bench>}
  </div>
}

export function EmployeeLeadership({x,open,ask,report}:Props){
  const {member:m,overview:b}=x
  const duties=m.position&&m.position!=='成员'?m.position:m.job
  const years=x.annual.slice(0,3).reverse()
  const levels=[...new Set(b.top.map(s=>s.level))]
  const skills=levels.slice(0,3).map(level=>({level,names:b.top.filter(s=>s.level===level).slice(0,3).map(s=>s.name)}))
  const time=b.work
  return <section className="ex-leader" aria-label="员工综合洞察">
    <Card className="ex-profile">
      <header>
        {m.defaultPortrait?<DefaultPortrait kind={m.defaultPortrait}/>:<I k="user" s={38}/>}
        <div className="ex-identity"><h1>{m.name}</h1>
          <span>{[m.unit,m.department,duties,m.grade,b.tenure].filter(Boolean).join('　·　')}</span>
        </div>
        <button type="button" onClick={()=>open(5)} className="ex-years" aria-label="查看年度绩效与奖惩" title="查看绩效盘点与九宫格">
          <span>年度绩效{years.length>0&&years.every(r=>r.period==='原岗')&&' · 原岗'}<small className="ex-performance-tag">{x.performance.tag}</small></span>
          {years.length?years.map(r=><span key={r.year} title={r.period}>{r.year}<b>{r.result}</b>{!years.every(a=>a.period===years[0].period)&&<small>{r.period}</small>}</span>):<span>暂无结果</span>}
          <I k="right" s={15}/>
        </button>
      </header>
      <div className="ex-route">
        <Career x={x}/>
        <button type="button" onClick={()=>open(1)} aria-label="查看基本信息和完整履历"><I k="right" s={16}/></button>
      </div>
    </Card>
    <Card className="ex-insight">
      <header><InsightLogo size={24}/><h2>综合洞察</h2></header>
      <p>{b.conclusion}</p>
      {!report&&<button type="button" onClick={ask}>追问智询<I k="right" s={16}/></button>}
    </Card>
    <div className="ex-cards">
      <Card className="ex-card">
        <Head title="能力素质" icon="medal" onClick={()=>open(3)}/>
        {skills.length?<div className="ex-skills">{skills.map(({level,names})=><div key={level}>
          <b>{level}</b><span>{names.join('、')}</span>
        </div>)}</div>:<p className="ex-muted">暂无本人登记</p>}
      </Card>
      <Card className="ex-card">
        <Head title="性格测评" icon="compare" onClick={()=>open(4)}/>
        <TraitGroups x={x}/>
      </Card>
      <Card className="ex-card">
        <Head title="工作投入" icon="clock" onClick={()=>open(6)}/>
        {time&&<><small className="ex-muted">{workPeriod(x)}</small>
          <div className="ex-load"><span>饱和度<b>{time.rate==null?'—':time.rate+'%'}</b></span>
            <div title="近六个月饱和度"><Effort x={x} mini/></div>
          </div></>}
        <WorkFacts x={x}/>
      </Card>
    </div>
    <Card className="ex-compare">
      <h2>部门与公司对比</h2>
      <Benchmarks x={x} open={open}/>
    </Card>
  </section>
}
