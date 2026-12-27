import {useState} from 'react'
import type {Data} from './analysis'
import {counts,dayLabel,type Rotation} from './rotation'
import {Generation} from './Loading'
import {I} from './Charts'

type Props={x:Data; rotation:Rotation; enter:(path:number[])=>void; visit:(code:string)=>void; dialog?:boolean}

function Breakdown({rotation:v,x,enter,visit}:Props){
  const [filter,setFilter]=useState('全部')
  const [limit,more]=useState(7)
  const people=x.path.length===2
  const rows=v.list.filter(row=>filter==='全部'||(filter==='年内已轮岗'?row.生效:
    filter==='一季度'?row.计划&&String(row.日期)<='2027-03-31':row.计划&&!row.已定))
  const key=x.path.length?'部门':'单位'
  const children=x.path.length?x.depts:x.units
  const groups=Array.from(new Set(rows.map(row=>String(row[key])))).map(name=>{
    const values=counts(rows.filter(row=>row[key]===name))
    const index=children.findIndex(t=>t.label===name)
    return {name,values,index}
  }).sort((a,b)=>b.values.open-a.values.open||b.values.plan-a.values.plan)
  const n=people?rows.length:groups.length
  return <>
    <div className="rot-options" aria-label="筛选轮岗明细">
      {['全部','待定接手人','一季度','年内已轮岗'].map(f=>
        <button key={f} aria-pressed={f===filter} onClick={()=>{setFilter(f);more(7)}}>{f}</button>)}
    </div>
    {!n?<p role="status">当前范围没有符合条件的安排。</p>:
    <div className="rot-rows" data-people={people}>
      {people?rows.slice(0,limit).map(row=>
        <button key={String(row.工号)} onClick={()=>visit(String(row.工号))}>
          <strong>{row.姓名}</strong><span>{row.日期}</span>
          <span>{row.计划?row.方向:row.岗位}</span>
          <b data-alert={!!row.计划&&!row.已定}>{row.生效?'已生效':row.交流?'交流到岗':row.已定?'接手已定':'接手待定'}</b>
          <I k="right" s={13}/>
        </button>):<>
        <div><span>{key}</span><span>已轮岗</span><span>计划轮岗</span><span>接手待定</span></div>
        {groups.slice(0,limit).map(({name,index,values})=>
          <button key={name} disabled={index<0} onClick={()=>enter([...x.path,index])}>
            <strong>{name}</strong><span>{values.done} 人</span><span>{values.plan} 人</span>
            <b data-alert={values.open>0}>{values.open} 人</b>{index>=0&&<I k="right" s={13}/>}
          </button>)}
      </>}
    </div>}
    {limit<n&&<button className="rot-more" onClick={()=>more(n)}>展开全部 {n} {people?'人':'个部门'}</button>}
  </>
}

export function RotationPanel(props:Props){
  const {x,rotation:v,dialog}=props
  const [expand,toggle]=useState(false)
  const open=!!dialog||expand
  const personal=!!x.person
  const title=personal?'轮岗经历与安排':'轮岗与岗位交接'
  const meter=v.plan?Math.round(100*v.defined/v.plan):0
  return <section className="rot-panel" aria-label={title}>
    {!dialog&&<header><strong>{title}</strong>
      {(v.list.length>0||v.history.length>0)&&<button className="rot-more" aria-expanded={open} onClick={()=>toggle(!open)}>
        {open?'收起明细':personal?'查看轮岗记录':x.path.length===2?'查看轮岗人员':x.path.length?'按部门查看':'按单位查看'} <I k="arrow" s={12}/>
      </button>}</header>}
    {!personal&&<div className="rot-kpis">
      <div><span>年内已轮岗</span><strong>{v.done} 人</strong>{v.times>v.done&&<small>{v.times} 次</small>}</div>
      <div><span>至 2027 年底计划</span><strong>{v.plan} 人</strong><small>一季度 {v.soon} 人</small></div>
      <div><span>原岗接手待定</span><strong data-alert={!!v.open}>{v.open} 人</strong><small>已定 {v.defined} 人</small>
      {!!v.plan&&<span className="rot-meter" title={'已明确 '+v.defined+' 人，待明确 '+v.open+' 人'}><i style={{width:meter+'%'}}/></span>}</div>
    </div>}
    {personal?<p>{v.summary}</p>:v.context.replace(/明年一季度安排 \d+ 人。/,'')&&<p>{v.context.replace(/明年一季度安排 \d+ 人。/,'')}</p>}
    {v.next&&<p>{v.next}</p>}
    {open&&<Generation delay={dialog?0:760}>
      {personal?<>
        {v.list.filter(row=>row.计划).map(row=><div className="rot-step" key="plan"><strong>{dayLabel(row.日期)} · 计划</strong>
          <span>{x.person?.基本信息.登记岗位 as string} → {row.方向}</span></div>)}
        {v.history.map((row,i)=><div className="rot-step" key={i}><strong>{dayLabel(row.day)} · 生效</strong><span>{row.move}</span></div>)}
        {!v.history.length&&v.plan>0&&<p>{v.context}</p>}
      </>:<Breakdown {...props}/>}
      <small>生效记录按人去重，交流到岗单列。兼岗、晋升和跟岗不计入轮岗。</small>
    </Generation>}
  </section>
}
