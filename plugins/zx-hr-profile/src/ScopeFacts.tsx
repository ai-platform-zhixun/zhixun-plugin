import { useState } from 'react'
import { chartFinding } from './dimension-insights'
import type { Chart } from './layered-model'
import type { Data } from './analysis'
import type { Reading } from './executive-reading'
import type { Row } from './layered-cache'
import { type Highlight, pct, assignmentProgress, sum } from './scope-insights'
import { SignalDetail } from './InsightSignals'

type Navigation={enter:(path:number[])=>void; openEmployee:(code:string)=>void}
type SectionProps=Navigation & {x:Data; reading:Reading; name:string; index:number; charts:Chart[]}
type Segment={name:string; values:Row[]; path?:number[]}

const facets=[
  {name:'男女构成',fields:['男','女'],primary:'女性'},
  {name:'党员构成',fields:['党员'],primary:'党员'},
  {name:'学历层次',fields:['硕士','博士'],primary:'硕博'},
]
function segments(x:Data,values:Row[]):Segment[]{
  const [unit,dept]=x.path
  if(dept!=null)return [{name:x.depts[dept].label??'未分部门',values}]
  const byUnit=unit==null
  const children:Segment[]=(byUnit?x.units:x.depts).map((child,i)=>({
    name:child.label??'未分部门',values:values.filter(s=>child.label&&s[byUnit?'单位':'部门']===child.label),path:byUnit?[i]:[unit,i]
  })).filter(s=>s.values.length)
  const other=values.filter(row=>!children.some(g=>g.values.includes(row)))
  if(other.length)children.push({name:byUnit?'其他单位':'未分部门',values:other})
  return children
}

function Composition({x,enter}:{x:Data;enter:Navigation['enter']}){
  const data=x.facts!.coverage
  const [metric,choose]=useState(0)
  const [more,expand]=useState(false)
  const [counts,count]=useState(false)
  const facet=facets[metric],fields=facet.fields
  const groups=segments(x,data).map(g=>{
    const total=sum(g.values,'人数')
    const a=metric===0?sum(g.values,'女'):sum(g.values,fields[0])
    const b=metric===2?sum(g.values,'博士'):0
    return {...g,total,a,b}
  }).sort((a,b)=>b.total-a.total)
  const rows=more?groups:groups.slice(0,8)
  const note=metric===0?'男女人数按当前在册人员统计。':metric===1?'含预备党员，仅展示组织汇总。':'按最高学位统计，硕士和博士分别计数。'
  const describe=(values:Row[],total:number)=>fields.map(k=>k+' '+sum(values,k)+' 人').join(' · ')+(metric===0?'':' · '+pct(fields.reduce((a,k)=>a+sum(values,k),0),total))
  return <section className="sc-composition" aria-label="在册人员构成">
    <header>
      <b>在册人员构成</b><span>{x.count.toLocaleString('zh-CN')} 人</span>
      <button type="button" onClick={()=>count(!counts)}>{counts?'按占比看':'按人数看'}</button>
    </header>
    <div className="sc-switch" role="group" aria-label="切换构成指标">
      {facets.map((item,i)=><button key={item.name} type="button" aria-pressed={metric===i} onClick={()=>choose(i)}>
        <b>{item.name}</b><span>{item.fields.map(k=>k+' '+sum(data,k)).join('　')}</span>
      </button>)}
    </div>
    <div className="sc-caption" aria-live="polite">
      <b>{facet.primary}占比</b>
      <strong>{pct(groups.reduce((s,g)=>s+g.a+g.b,0),x.count)}</strong>
      <span>{note}</span>
    </div>
    <div className="sc-grid">{rows.map(g=>{
      const denom=counts?groups[0].total:g.total
      return <button type="button" className="sc-line" key={g.name} disabled={!g.path}
        aria-label={g.name+'，在册 '+g.total+' 人，'+describe(g.values,g.total)+(g.path?'，查看画像':'')}
        title={g.name+' · '+describe(g.values,g.total)}
        onClick={()=>g.path&&enter(g.path)}>
        <span>{g.name}{g.path?' ›':''}</span>
        <i aria-hidden="true"><i style={{width:pct(g.a,denom)}}/><i style={{width:pct(g.b,denom)}}/></i>
        <span>{counts?g.a+g.b+' / '+g.total+' 人':pct(g.a+g.b,g.total)}</span>
      </button>
    })}</div>
    {groups.length>8&&<button type="button" className="sc-more" aria-expanded={more} onClick={()=>expand(!more)}>{more?'收起':'展开全部 '+groups.length+' 组'}</button>}
  </section>
}

function Contributions({work,openEmployee}:{work:Row[];openEmployee:Navigation['openEmployee']}){
  const [pending,filter]=useState(false)
  const [limit,show]=useState(15)
  const {people,pending:left}=assignmentProgress(work)
  const visible=pending?left:people
  return <details className="sc-work">
    <summary>查看 {people.length} 人的工作分工与进展　<span>{left.length?left.length+' 人待跟进':'均已完成'}</span></summary>
    {!!left.length&&<button type="button" aria-pressed={pending} onClick={()=>{filter(!pending);show(15)}}>{pending?'显示全部':'只看待跟进'}</button>}
    {visible.slice(0,limit).map(row=><button type="button" className="sc-assignment" key={row.工号}
      onClick={()=>openEmployee(String(row.工号))}>
      <b>{row.事项}</b><span>{row.进度}</span><span>{row.贡献}</span>
      <span>{row.分工} · {row.姓名} ›</span>
    </button>)}
    {visible.length>limit&&<button type="button" onClick={()=>show(limit+15)}>继续查看（剩余 {visible.length-limit} 人）</button>}
  </details>
}

export function ScopeFacts({reading,x,name,index,enter,openEmployee,charts}:SectionProps) {
  const [selected,set]=useState<Highlight>()
  const panel=reading.coverage?.panels[index]??[]
  const tags=panel.filter(s=>s.panel===name)
  if(!tags.length)for(const chart of charts){
    const finding=chartFinding(chart,reading.date)
    if(!finding?.label||finding.label.length>17||/党群|性别|民族|家庭|合计/.test(chart.title)||tags.some(t=>t.label===finding.label))continue
    tags.push({...finding,panel:name,dimension:reading.dimensions[index].name,source:chart.title,
      key:chart.title+finding.label,period:'截至 '+reading.date,subject:reading.name,meaning:'事实'})
    if(tags.length===2)break
  }
  const composition=!x.person&&!index&&name==='人员分布'
  const work=!x.person&&index===2&&name==='任务与研究成果'&&x.facts?.directoryWork
  if(!composition&&!tags.length&&!work)return null
  return <div className="sc-section">
    {composition&&<Composition x={x} enter={enter}/>}
    {!!tags.length&&<div className="sc-facets" role="group" aria-label={name+'特点'}>{tags.map(t=>
      <button key={t.key} type="button" data-meaning={t.meaning} aria-haspopup="dialog" title="查看标签依据" onClick={()=>set(t)}>{t.label}</button>)}</div>}
    {work&&work.length>0&&<Contributions work={work} openEmployee={openEmployee}/>}
    {selected&&<SignalDetail signal={selected} close={()=>set(undefined)}/>}
  </div>
}
