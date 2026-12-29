import type {Criteria} from './department-report'
import {createContext,useContext,useState,type ReactNode} from 'react'
import {Card} from './ui'
import {I} from './Charts'
import {InsightLogo} from './InsightLogo'
import {initialPlan,scopeKey,workSummary,type Plan,type WorkSummary} from './work-priorities'
import type {Signals} from './org-reading'
import {skillRows} from './review-evidence'

type Store={plans:Map<string,Plan>;apply:(key:string,plan?:Plan)=>void}
const WorkContext=createContext<Store|null>(null)
const PolicyContext=createContext<{rules?:Criteria;setRules:(r:Criteria)=>void}>({setRules:()=>{}})
export const usePolicy=()=>useContext(PolicyContext)
export function WorkPlanScope({children}:{children:ReactNode}){
  const [rules,setRules]=useState<Criteria>()
  const [plans,update]=useState(()=>new Map<string,Plan>())
  function apply(key:string,plan?:Plan){
    update(prev=>{
      const next=new Map(prev)
      if(plan)next.set(key,plan)
      else next.delete(key)
      return next
    })
  }
  return <PolicyContext.Provider value={{rules,setRules}}><WorkContext.Provider value={{plans,apply}}>{children}</WorkContext.Provider></PolicyContext.Provider>
}
// Keep edited commitments separate from verified monthly outcomes.
export function useDirectPlans(unit:string,rows?:import('./peer-insights').Peer[]){
  const store=useContext(WorkContext)
  if(!store?.plans.size||rows?.[0]?.path.length!==2)return rows
  return rows.map(row=>{
    const plan=store.plans.get(scopeKey(unit,row.label,'2026年'))
    return plan?{...row,planItems:plan.flatMap(g=>g.items.map(item=>item.name))}:row
  })
}
export function useDepartmentWork(unit:string,title:string,s:Signals){
  const store=useContext(WorkContext)
  const key=scopeKey(unit,title,s.work.period)
  const saved=store?.plans.get(key)
  const base=initialPlan(unit,title,s.work)
  const summary=workSummary(saved??base,skillRows(s))
  return {base,summary,changed:!!saved,apply:(plan?:Plan)=>store?.apply(key,plan)}
}

type Props={summary:WorkSummary;period:string;smart:boolean;changed:boolean;annual?:()=>void}
export function PriorityCard({summary:r,period,smart,go,annual}:Props&{go:()=>void}){
  const ongoing=r.groups.filter(g=>g.goal).length
  const infrastructure=r.rows.filter(x=>x.kind==='基础').length
  return <Card className="oi-summary wp-card">
    <h2><button type="button" onClick={go}><i><I k="work" s={22}/></i>重点工作<I k="right" s={20}/></button></h2>
    <div className="wp-kpis">
      <div><span>长期方向</span><strong>{ongoing||'—'}{ongoing>0&&<small>个</small>}</strong><span>{smart?'十五五 · 人工智能+':'长期工作'}</span></div>
      <div><span>近期工作</span><strong>{r.rows.length}<small>项</small></strong><span>{period}实施方案</span></div>
    </div>
    {r.rows.length>0&&<div className="wp-examples">{r.rows.slice(0,3).map(x=>x.name).join('、')}{r.rows.length>3?'等':''}</div>}
    <div className="wp-split" aria-label="年度重点事项">
      <div>{infrastructure>0&&<span><i/>基础建设 <b>{infrastructure}</b></span>}{r.applications>0&&<span><i/>业务应用 <b>{r.applications}</b></span>}
      {r.rows.length>infrastructure+r.applications&&<span>其他 <b>{r.rows.length-infrastructure-r.applications}</b></span>}
      {annual&&<button className="od-work-detail" onClick={annual}>年度明细<I k="right" s={15}/></button>}</div>
      {r.rows.length>0&&<div className="wp-share" aria-hidden="true"><i style={{width:100*infrastructure/r.rows.length+'%'}}/><i style={{width:100*r.applications/r.rows.length+'%'}}/></div>}
    </div>
    <button type="button" className="wp-link" onClick={go}><I k="layers" s={18}/><span>{r.signal}</span><I k="right" s={17}/></button>
  </Card>
}

// Keep the decision visible when the reader opens the evidence. Unmounting
// the detail resets its local skill filter without changing the department.
export function WorkProof({children}:{children:ReactNode}){
  const [expanded,setExpanded]=useState(false)
  return <details className="wp-proof" onToggle={event=>setExpanded(event.currentTarget.open)}>
    <summary><span>{expanded?'收起证据':'查看证据'}</span><I k="right" s={16}/></summary>
    {expanded&&<div className="wp-proof-body">{children}</div>}
  </details>
}

export function WorkJudgment({analysis,advice}:{analysis:string;advice:string}){
  return <div className="wp-reading">
    <strong><InsightLogo size={27}/>智询洞察</strong>
    <div><p>{analysis}</p><p><b>建议</b>{advice}</p></div>
  </div>
}

export function WorkTable({summary:r,period,smart,changed}:Props){
  const [filter,select]=useState('')
  const active=r.skills.some(x=>x.name===filter)?filter:''
  const shown=r.rows.filter(row=>!active||row.skills.includes(active))
  // The selected skill changes the scope of the advice as well as the rows.
  const selected=active?workSummary(r.groups.map(g=>({
    ...g,skills:[],items:shown.filter(x=>x.group===g.name).map(x=>({...x,skills:[active]})),
  })).filter(g=>g.items.length),r.skills.find(x=>x.name===active)?.jobs??[]):r
  return <div className="wp-detail">
    <div className="wp-tools">
      <strong title={smart?'“十五五”时期“人工智能+”行动方案 · 2026 年人工智能工作落实方案':undefined}>{smart?'“十五五”人工智能规划': '长期工作'}<I k="right" s={17}/>{period}实施方案</strong>
      {changed&&<span>本次工作台配置</span>}
      <label>所需技能<select aria-label="按所需技能筛选" value={active} onChange={e=>select(e.target.value)}>
        <option value="">全部 · {r.rows.length} 项工作</option>
        {r.skills.map(x=><option key={x.name} value={x.name}>{x.name} · {x.tasks.length} 项</option>)}
      </select></label>
    </div>
    {selected.basis&&<div className="wp-basis"><b>{active?active+' · 判断依据':'判断依据'}</b>　{selected.basis}</div>}
    {active&&selected.analysis&&<WorkJudgment analysis={selected.analysis} advice={selected.advice}/>}
    <div className="wp-grid" role="table" aria-label="长期方向与近期工作">
      <div className="wp-head" role="row">{['长期工作','近期事项','阶段目标','所需技能'].map(h=><span key={h} role="columnheader">{h}</span>)}</div>
      {r.groups.length===0&&<div className="wp-empty">本部门尚未配置重点工作</div>}
      {r.groups.map(g=>{
        const list=shown.filter(row=>row.group===g.name)
        if(active&&!list.length)return null
        return <div key={g.name} className="wp-group" role="rowgroup" data-kind={g.kind}>
          <div className="wp-direction"><b>{g.name}</b><span>{g.goal||'未配置长期目标'}</span></div>
          <div className="wp-items">
            {list.length?list.map((row,i)=><div key={i} className="wp-row" role="row">
              <span className="wp-sr" role="cell">{g.name} {g.goal}</span>
              <b role="cell">{row.name}</b><span role="cell">{row.target||'—'}</span>
              <div className="wp-skills" role="cell">{row.skills.length?row.skills.map(name=>
                <button type="button" key={name} aria-pressed={active===name} onClick={()=>select(active===name?'':name)}>{name}</button>):'未配置'}</div>
            </div>):<div className="wp-empty">尚未关联近期事项</div>}
          </div>
        </div>
      })}
    </div>
  </div>
}

export const WorkEvidence=createContext<WorkSummary|null>(null)
export function SkillSource(){
  const r=useContext(WorkEvidence)
  if(!r?.skills.length)return null
  const names=r.unmatched.map(x=>x.name).join('、')
  return <div className="wp-source"><strong>重点工作所需技能</strong>
    <span>{r.rows.length} 项工作涉及 {r.skills.length} 项技能{names?'，其中'+names+'未匹配到同名的岗位技能记录。':'。'}</span></div>
}
