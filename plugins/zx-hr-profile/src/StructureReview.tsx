import { AbilityBrief, PeopleEvidence } from './ProfessionalReview'
import { InsightLogo } from './InsightLogo'
import { type ReactNode } from 'react'
import { I } from './Charts'
import type { Signals } from './org-reading'
import { deriveStructure, labels, type Review } from './structure-review'
import { sum, share, details } from './staffing'

export function Reading({children}:{children:Review['grades']}){
  const {analysis,advice}=children
  return <div className="sr-reading"><strong><InsightLogo size={28}/>智询洞察</strong><div><b>分析</b>{analysis}<p><b>建议</b>{advice}</p></div></div>
}
export function Block({id,name,warning,action,children,reading,status}:{status?:string;id:string;name:string;warning:boolean;action?:ReactNode;children:ReactNode;reading:Review['grades']}){
  return <section className={'sr-block sr-'+id} tabIndex={-1}>
    <header><h2>{name}</h2><span data-alert={warning}>{status??(warning?'需关注':'正常')}</span>{action}</header>
    <div className="sr-body">{children}</div>
    <Reading>{reading}</Reading>
  </section>
}
export function Stacks({data,tenure=false}:{data:Pick<Review,"jobs">;tenure?:boolean}){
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
export function GradeChart({data:d}:{data:Pick<Review,"goal"|"actual">}){
  const step=Math.max(1,Math.ceil(Math.max(...d.goal,...d.actual)/4))
  return <div className="sr-chart">
    <div className="sr-caption"><h3>职级人数对比</h3><div className="sr-key"><span><i className="sr-target"/>部门目标</span><span><i className="sr-actual"/>实际 · 人</span></div></div>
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
function GradeBlock({data:d}:{data:Review}){
  const scenario=d.scenario
  return <Block id="grades" name="职级配置" warning={!!(d.changes.length||d.appGap)}
    reading={d.grades}>
    <div className="sr-gradegrid">
      {d.goal.length>0&&<div className="sr-panel"><GradeChart data={d}/>
        <h3 className="sr-rule">岗位职级分布</h3><Stacks data={d}/></div>}
      <div className="sr-panel">
        <div className="sr-caption"><h3>部门目标与实际人数</h3><span>允许浮动 ±5 个百分点</span></div>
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
    {scenario&&<details className="sr-scenario">
      <summary>不增编，如何达到职级要求？</summary>
      <p>假设应用岗有 {scenario.moves} 人经任职评估从初级及以下转为中级，专业人员总数保持 {d.prof} 人。</p>
      <p>{labels.map((name,i)=>name+' '+scenario.after[i]+' 人（'+share(scenario.after[i],d.prof)+'）').join('　')}</p>
      <p>三档比例均在允许范围内，应用岗中级达到最低要求。{scenario.toTarget!=null&&scenario.toTarget>scenario.moves?'若要精确达到目标人数，合计需调整 '+scenario.toTarget+' 人。':''}</p>
    </details>}
    <details className="sr-exact"><summary>各职级明细 · 在册 {d.prof} 人 / 在岗 {sum(d.policy.activeBands)} 人</summary>
      <p>在册　{details(d.policy.grades)}</p><p>在岗　{details(d.policy.activeGrades)}</p>
    </details>
  </Block>
}

export function StructureReview({signals,name,people,back}:{signals:Signals;name:string;people:boolean;back:()=>void}){
  const d=deriveStructure(signals)
  if(!d)return null
  const {policy:p,jobs}=d
  const first=Math.max(0,d.cap-3)
  return <div className="sr-review">
    <div className="sr-top"><button onClick={back}><I k="back" s={17}/>返回智询洞察</button>
      <h1>{name} · {people?'人员配置':'组织结构'}</h1>
      <span>核编 <b>{signals.facts.slots}</b>　 在册 <b>{p.count}</b>　 在岗 <b>{p.onDuty}</b></span>
    </div>
    {people?<><GradeBlock data={d}/><PeopleEvidence signals={signals} data={d}/></>:<>
      <Block id="roles" name="岗位设置" warning={!!d.missing.length} reading={d.roles}>
        <div className="sr-tree"><b>{p.label}</b><div>{jobs.map(j=>
          <div key={j.label} title={j.task}><strong>{j.name}</strong><span>编制 {j.slots} 人</span></div>)}</div></div>
      </Block>
      <Block id="seats" name="岗位编制" warning={!!d.gaps.length} reading={d.seats}>
        <table><thead><tr>{['岗位','核编',...(signals.facts.frozen?['冻结']:[]),'在册','在岗','余缺'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{jobs.map(j=><tr key={j.label}><td>{j.name}</td><td>{j.slots}</td>{!!signals.facts.frozen&&<td>{j.frozen}</td>}
            <td>{j.n}</td><td>{j.on}</td><td data-gap={!!(j.short||j.over)}>{j.short?'缺 '+j.short:j.over?'超 '+j.over:'配齐'}</td></tr>)}</tbody>
        </table>
      </Block>
      <Block id="managers" name="管理人员配比" warning={d.managerIssue} reading={d.managers}>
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
    </>}
  </div>
}

export function DepartmentCard({name,evidence,open,report,children,reading}:{
  name:string;evidence:string;open:()=>void;report?:boolean;children:ReactNode;reading:Review['grades']
}){
  return <section className="sr-block di-card" data-evidence={evidence} tabIndex={-1}>
    <header><h2>{name}</h2>{!report&&<button aria-label={name+'维度详情'} onClick={open}>维度详情<I k="right" s={16}/></button>}</header>
    <figure aria-label={name+'依据'}>{children}</figure>
    <Reading>{reading}</Reading>
  </section>
}

export function ReviewBriefs({data:d,open,report,signals}:{data:Review;signals:Signals;open:(i:number)=>void;report:boolean}){
  const p=d.policy
  return <div className="sr-briefs">
    <DepartmentCard name="组织结构" evidence="structure" open={()=>open(1)} report={report} reading={d.structureOnly}>
      <div className="di-map">
        <strong>{p.label}</strong>
        <div className="di-jobs" data-wide={d.jobs.length>5} style={{gridTemplateColumns:'repeat('+d.jobs.length+', minmax(0,1fr))'}}>
          {d.jobs.map(j=><div key={j.label} title={j.task}><div data-gap={!!(j.short||j.over)}>
            <h3>{j.name}</h3>
            <div><span>核编<b>{j.slots}</b></span><span>在册<b>{j.n}</b></span><span>在岗<b data-lower={j.on<j.n}>{j.on}</b></span></div>
            {!!j.frozen&&<small>冻结 {j.frozen} 人</small>}
          </div></div>)}
        </div>
        <div className="di-note">管理人员 {p.heads+p.deputies} 人 · 上限 {d.cap} 人{p.leave>0&&'　休产假 '+p.leave+' 人，保留编制'}</div>
      </div>
    </DepartmentCard>
    <DepartmentCard name="人员配置" evidence="staffing" open={()=>open(2)} report={report}
      reading={d.scenario?d.summary:d.changes.length||d.appGap?d.grades:d.staff}>
      <div className="di-split">
        {d.goal.length?<div className="sr-panel" role="img" aria-label={labels.map((v,i)=>v+'目标 '+d.goal[i]+' 人，实际 '+d.actual[i]+' 人').join('。')}>
          <GradeChart data={d}/>
        </div>:<div className="sr-panel"><h3>专业人员入职年限</h3><Stacks data={d} tenure/></div>}
        <div className="sr-panel"><h3>岗位职级分布</h3><Stacks data={d}/>
          <div className="di-note">{d.app?<>应用工程师 · 中级至少 2 人，实际 <b>{d.app.levels[1]} 人</b></>:<>专业人员 {d.prof} 人，近三年入职 {d.fresh} 人</>}</div>
        </div>
      </div>
    </DepartmentCard>
    <AbilityBrief signals={signals} open={open} report={report}/>
  </div>
}
