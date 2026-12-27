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

function PersonnelRollup({x,enter,openEmployee,load}:{x:Data;load:boolean}&Navigation){
  const [continuous,filter]=useState(false)
  const data=x.facts!.coverage
  const busy=sum(data,'本月高负荷'),repeat=sum(data,'持续高负荷')
  const staff='年度晋升 '+sum(data,'年度晋升')+' 人 · 三年内退休 '+sum(data,'预计退休')+' 人'
  const children=segments(x,data).sort((a,b)=>sum(b.values,'持续高负荷')-sum(a.values,'持续高负荷'))
  const personal=x.path.length===2
  const careers=x.facts?.careerPeople??[]
  const visible=(x.facts?.loadPeople??[]).filter(person=>!continuous||person.持续)
  const daily=(v:unknown)=>typeof v==='number'?v.toFixed(3):'—'
  return <details className="sc-work sc-rollup">
    <summary>{load?'11 月高负荷 '+busy+' 人 · 连续三个月 '+repeat+' 人':staff}　<span>{personal?(load?'核对人员与月度工时':'查看人员与交接'):'查看分布'}</span></summary>
    {personal&&!load?<>{careers.map(p=><button type="button" className="sc-assignment" key={p.工号} onClick={()=>openEmployee(String(p.工号))}>
      <b>{p.姓名}</b><span>{p.晋升?'已晋升':''}</span>
      <span>{p.晋升?p.晋升+'序列　':''}{p.退休?String(p.退休)+' 预计退休 · '+(p.接手?'已明确接手人':'交接待落实'):''}</span>
      <span>{p.岗位} ›</span>
    </button>)}{!careers.length&&<p>当前范围内没有年度晋升或未来三年退休记录。</p>}</>:personal?<>{!!busy&&<button type="button" aria-pressed={continuous} onClick={()=>filter(!continuous)}>{continuous?'查看本月全部':'只看连续三个月'}</button>}
      <div className="sc-month-head"><b>日均有效工时（小时）</b><span className="sc-month-values"><span>9 月</span><span>10 月</span><span>11 月</span><span>年假安排</span></span></div>
      {visible.map(p=><button type="button" className="sc-assignment sc-month-row" key={p.工号} onClick={()=>openEmployee(String(p.工号))}>
        <b>{p.姓名}</b><span>{p.持续?'连续':'本月'}</span><span className="sc-month-values"><span>{daily(p.九月)}</span><span>{daily(p.十月)}</span><span>{daily(p.十一月)}</span><span>{p.延休?'延休 '+p.延休+' 次':'—'}</span></span><span>{p.岗位} ›</span>
      </button>)}
      {!visible.length&&<p>当前范围内无人达到该标准。</p>}
      <small>日均工时达到 8.5 小时且有效工作日不少于 10 天计入高负荷。工时栏缺月或不足 10 天显示为 —。</small>
    </>:children.map(child=>{
      const n=(k:string)=>sum(child.values,k)
      return <button className="sc-assignment" type="button" key={child.name} disabled={!child.path} onClick={()=>child.path&&enter(child.path)}>
        <b>{child.name}</b><span>{n('人数')} 人</span>
        <span>{load?'本月 '+n('本月高负荷')+' 人 · 连续三个月 '+n('持续高负荷')+' 人':'晋升 '+n('年度晋升')+' 人 · 三年内退休 '+n('预计退休')+' 人 · 一年内 '+n('一年内退休')+' 人'}</span>
        <span>{load?'连续且两次延休 '+n('持续高负荷两次延休')+' 人':'一年内待接手 '+n('待接手')+' 人'}{child.path?' ›':''}</span>
      </button>
    })}</details>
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
  const rollup=!x.person&&typeof x.facts?.coverage?.[0]?.持续高负荷==='number'&&
    (index===3&&name==='新增工时与人员分布'||index===1&&name==='到岗与异动')
  if(!composition&&!tags.length&&!work&&!rollup)return null
  return <div className="sc-section">
    {composition&&<Composition x={x} enter={enter}/>}
    {rollup&&<PersonnelRollup x={x} load={index===3} enter={enter} openEmployee={openEmployee}/>}
    {!!tags.length&&<div className="sc-facets" role="group" aria-label={name+'特点'}>{tags.map(t=>
      <button key={t.key} type="button" data-meaning={t.meaning} aria-haspopup="dialog" title="查看标签依据" onClick={()=>set(t)}>{t.label}</button>)}</div>}
    {work&&work.length>0&&<Contributions work={work} openEmployee={openEmployee}/>}
    {selected&&<SignalDetail signal={selected} close={()=>set(undefined)}/>}
  </div>
}
