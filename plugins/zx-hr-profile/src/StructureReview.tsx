import { useState, type ReactNode } from 'react'
import { I } from './Charts'
import type { Signals } from './org-reading'
import { deriveStructure, labels, type Review } from './structure-review'
import { sum, share, details } from './staffing'

function Reading({children}:{children:ReactNode}){
  return <div className="sr-reading"><strong><I k="sparkle" s={19}/>智询洞察</strong><div>{children}</div></div>
}
function Block({id,name,warning,action,children,reading}:{id:string;name:string;warning:boolean;action?:ReactNode;children:ReactNode;reading:ReactNode}){
  return <section className={'sr-block sr-'+id} tabIndex={-1}>
    <header><h2>{name}</h2><span data-alert={warning}>{warning?'需关注':'正常'}</span>{action}</header>
    <div className="sr-body">{children}</div>
    <Reading>{reading}</Reading>
  </section>
}
function Stacks({data,tenure=false}:{data:Review;tenure?:boolean}){
  const legend=tenure?['近三年入职','入职超三年']:labels
  return <div className="sr-stacks">
    {data.jobs.map(job=>{
      const total=sum(job.levels)
      const values=tenure?[job.recent,total-job.recent]:job.levels
      return <div key={job.label} className="sr-stack"><span title={job.label}>{job.name}</span>
        <div>{total?values.map((n,i)=>n>0&&<b key={i} data-level={i} style={{flex:n}}
          title={legend[i]+' '+n+' 人'} aria-label={legend[i]+' '+n+' 人'}>{n/total>=.075?n:''}</b>):'无专业人员'}</div>
      </div>
    })}
    <div className="sr-key">{legend.map((v,i)=><span key={v}><i data-level={i}/>{v}</span>)}</div>
  </div>
}
function GradeChart({data:d}:{data:Review}){
  const step=Math.max(1,Math.ceil(Math.max(...d.goal,...d.actual)/4))
  return <div className="sr-chart">
    <div className="sr-caption"><h3>目标与实际人数</h3><div className="sr-key"><span><i className="sr-target"/>目标</span><span><i className="sr-actual"/>实际 · 人</span></div></div>
    <div className="sr-plot" aria-hidden="true">
      {[0,1,2,3,4].map(n=><div key={n} className="sr-gridline" style={{bottom:n*25+'%'}}><span>{n*step}</span></div>)}
      {labels.map((v,i)=><div className="sr-pair" key={v}>
        {[d.goal[i],d.actual[i]].map((n,j)=><div className={j?'sr-actual':'sr-target'} key={j}
          style={{height:n*25/step+'%'}}><b>{n}</b></div>)}
        <span>{v}</span>
      </div>)}
    </div>
  </div>
}
function GradeBlock({data:d,reference,change}:{data:Review;reference:boolean;change:(v:boolean)=>void}){
  const toggle=d.smart&&d.policy.reference?<div className="sr-picker">
    {['知识库方案','数据库参考'].map((s,i)=><button key={s} aria-pressed={reference===!!i} onClick={()=>change(!!i)}>{s}</button>)}
  </div>:null
  return <Block id="grades" name="职级配置" warning={!!(d.changes.length||d.appGap)} action={toggle}
    reading={<>{d.gradeText}{d.appGap>0?<p>建议先评估应用岗初级人员能否独立承担中级工作，再考虑内部调配。岗位差额和部门差额不重复相加。</p>:
      d.changes.length>0?<p>结合各岗位的专业要求安排培养或调配，职级差额不直接作为增编人数。</p>:null}</>}>
    <div className="sr-gradegrid">
      {d.goal.length>0&&<div className="sr-panel"><GradeChart data={d}/>
        <h3 className="sr-rule">岗位职级分布</h3><Stacks data={d}/></div>}
      <div className="sr-panel">
        <div className="sr-caption"><h3>{d.smart&&!reference?'知识库方案':'数据库参考'}</h3><span>允许浮动 ±5 个百分点</span></div>
        <table><thead><tr>{['职级','目标占比','目标','实际','差额'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{labels.map((v,i)=>{
            const delta=d.actual[i]-d.goal[i]
            return <tr key={v}><td>{v}</td><td>{d.goal.length?d.ratio![i]+'%':'—'}</td><td>{d.goal[i]??'—'}</td><td>{d.actual[i]}</td>
              <td data-gap={d.changes.some(s=>s.startsWith(v))}>{!d.goal.length?'—':delta>0?'+'+delta:delta||'持平'}</td></tr>
          })}</tbody>
        </table>
        <h3 className="sr-rule">专业人员构成</h3>
        <div className="sr-ratios">{d.actual.map((n,i)=><div key={labels[i]}><span>{labels[i]}</span><b>{share(n,d.prof)}</b></div>)}</div>
        {d.app&&<div className="sr-app"><b>应用工程师 · 中级</b><span>至少 2 人</span><strong data-gap={!!d.appGap}>实际 {d.app.levels[1]} 人</strong></div>}
      </div>
    </div>
    <details className="sr-exact"><summary>各职级明细 · 在册 {d.prof} 人 / 在岗 {sum(d.policy.activeBands)} 人</summary>
      <p>在册　{details(d.policy.grades)}</p><p>在岗　{details(d.policy.activeGrades)}</p>
    </details>
  </Block>
}

export function StructureReview({signals,name,people,back}:{signals:Signals;name:string;people:boolean;back:()=>void}){
  const [reference,setReference]=useState(false)
  const d=deriveStructure(signals,reference)
  if(!d)return null
  const {policy:p,jobs}=d
  const first=Math.max(0,d.cap-3)
  return <div className="sr-review">
    <div className="sr-top"><button onClick={back}><I k="back" s={17}/>返回智询洞察</button>
      <h1>{name} · {people?'人员配置':'组织结构'}</h1>
      <span>核编 <b>{signals.facts.slots}</b>　 在册 <b>{p.count}</b>　 在岗 <b>{p.onDuty}</b></span>
    </div>
    {people?<Block id="tenure" name="新老员工搭配" warning={d.staffAlert} reading={d.staffText}>
      <h3>各岗位专业人员 · 按首次入职集团时间</h3><Stacks data={d} tenure/>
    </Block>:<>
      <Block id="roles" name="岗位设置" warning={!!d.missing.length} reading={d.jobText}>
        <div className="sr-tree"><b>{p.label}</b><div>{jobs.map(j=>
          <div key={j.label} title={j.task}><strong>{j.name}</strong><span>编制 {j.slots} 人</span></div>)}</div></div>
      </Block>
      <Block id="seats" name="岗位编制" warning={!!d.gaps.length} reading={d.seatText}>
        <table><thead><tr>{['岗位','核编',...(signals.facts.frozen?['冻结']:[]),'在册','在岗','余缺'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{jobs.map(j=><tr key={j.label}><td>{j.name}</td><td>{j.slots}</td>{!!signals.facts.frozen&&<td>{j.frozen}</td>}
            <td>{j.n}</td><td>{j.on}</td><td data-gap={!!(j.short||j.over)}>{j.short?'缺 '+j.short:j.over?'超 '+j.over:'配齐'}</td></tr>)}</tbody>
        </table>
      </Block>
      <Block id="managers" name="管理人员配比" warning={d.managerIssue} reading={d.managerText}>
        <div className="sr-managergrid">
          <div className="sr-tiers">{[first,first+1,first+2].map(i=><div key={i} data-current={i+2===d.cap}>
            <span>{i?16+i*15:1}～{30+i*15} 人</span>
            <div>{Array.from({length:Math.min(i+2,6)},(_,k)=><svg key={k} viewBox="0 0 22 25" aria-hidden="true"><circle cx="11" cy="6" r="5"/><rect x="3" y="13" width="16" height="11" rx="4"/></svg>)}{i>4?'＋':''}</div>
            <b>最多 {i+2} 名</b>
          </div>)}</div>
          <table><thead><tr><th>职务</th><th>计划</th><th>实配</th></tr></thead>
            <tbody><tr><td>正职</td><td>{p.expected}</td><td>{p.heads}</td></tr><tr><td>副职</td><td>{p.planned}</td><td>{p.deputies}</td></tr></tbody>
          </table>
        </div>
      </Block>
      <GradeBlock data={d} reference={reference} change={setReference}/>
    </>}
  </div>
}

export function ReviewBriefs({data:d,open,report,rotations}:{data:Review;rotations:Signals['team']['rotations'];open:(i:number)=>void;report:boolean}){
  return <div className="sr-briefs">{['组织结构','人员配置'].map((name,i)=>
    <section key={name} tabIndex={-1} data-evidence={i?'staffing':'structure'} className="sr-block">
      <header><h2>{name}</h2>{!report&&<button aria-label={name+'维度详情'} onClick={()=>open(i+1)}>维度详情 <I k="right" s={16}/></button>}</header>
      <Reading>{i?d.staffText:d.summary}{i===1&&rotations?.map(row=><p key={row.origin}>从{row.origin}轮入 {row.count} 人</p>)}</Reading>
    </section>)}</div>
}
