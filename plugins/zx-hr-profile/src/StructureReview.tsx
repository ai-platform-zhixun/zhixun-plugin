import {BriefCard,DepartmentDetails,useDepartmentReport} from './DepartmentReview'
import { AbilityBrief, PeopleEvidence } from './ProfessionalReview'
import { InsightLogo } from './InsightLogo'
import { type ReactNode } from 'react'
import { I } from './Charts'
import type { Signals } from './org-reading'
import { deriveStructure, labels, type Review } from './structure-review'
import { sum, share, details } from './staffing'

export function Reading({children}:{children:Review['grades']&{title?:string}}){
  const {title,analysis,advice}=children
  return <div className="sr-reading"><strong><InsightLogo size={28}/>智询洞察</strong><div><b>{title||'分析'}</b>{analysis}<p><b>建议</b>{advice}</p></div></div>
}
export function Block({id,name,warning,action,children,reading,status,after}:{after?:ReactNode;status?:string;id:string;name:string;warning:boolean;action?:ReactNode;children:ReactNode;reading:Review['grades']}){
  return <section data-problem={warning} className={'sr-block sr-'+id} tabIndex={-1}>
    <header><h2>{name}</h2><span data-alert={warning}>{status??(warning?'需关注':'正常')}</span>{action}</header>
    <div className="sr-body">{children}</div>
    {warning&&<Reading>{reading}</Reading>}
    {after}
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
export function GradeChart({data:d,names=labels,warn=[]}:{names?:string[];warn?:boolean[];data:Pick<Review,"goal"|"actual">}){
  const step=Math.max(1,Math.ceil(Math.max(...d.goal,...d.actual)/4))
  return <div className="sr-chart">
    <div className="sr-caption"><h3>职级人数对比</h3><div className="sr-key"><span><i className="sr-target"/>部门目标</span><span><i className="sr-actual"/>实际 · 人</span>{warn.some(Boolean)&&<span><i data-band="1"/>需关注</span>}</div></div>
    <div className="sr-plot" aria-hidden="true">
      {[0,1,2,3,4].map(n=><div key={n} className="sr-gridline" style={{bottom:n*25+'%'}}><span>{n*step}</span></div>)}
      {names.map((v,i)=><div className="sr-pair" data-warn={warn[i]} key={v}>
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
    reading={d.grades} after={<>
    {scenario&&<details className="sr-scenario">
      <summary>不增编，如何达到职级要求？</summary>
      <p>假设智能应用岗有 {scenario.moves} 人经任职评估从初级及以下转为中级，专业人员总数保持 {d.prof} 人。</p>
      <p>{labels.map((name,i)=>name+' '+scenario.after[i]+' 人（'+share(scenario.after[i],d.prof)+'）').join('　')}</p>
      <p>三档比例均在允许范围内，智能应用岗中级达到最低要求。{scenario.toTarget!=null&&scenario.toTarget>scenario.moves?'若要精确达到目标人数，合计需调整 '+scenario.toTarget+' 人。':''}</p>
    </details>}
    <details className="sr-exact"><summary>各职级明细 · 在册 {d.prof} 人 / 在岗 {sum(d.policy.activeBands)} 人</summary>
      <p>在册　{details(d.policy.grades)}</p><p>在岗　{details(d.policy.activeGrades)}</p>
    </details>
    </>}>
    <div className="sr-gradegrid">
      {d.goal.length>0&&<div className="sr-panel"><GradeChart data={d} warn={labels.map(v=>d.changes.some(k=>k.startsWith(v)))}/>
        <h3 className="sr-rule">岗位职级分布</h3><Stacks data={d}/></div>}
      <div className="sr-panel">
        <div className="sr-caption"><h3>部门目标与实际人数</h3><span>允许浮动 ±{d.tolerance} 个百分点</span></div>
        <table><thead><tr>{['职级','目标占比','目标','实际','差额'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{labels.map((v,i)=>{
            const delta=d.actual[i]-d.goal[i]
            return <tr key={v}><td>{v}</td><td>{d.goal.length?d.ratio![i]+'%':'—'}</td><td>{d.goal[i]??'—'}</td><td>{d.actual[i]}</td>
              <td data-gap={d.changes.some(s=>s.startsWith(v))}>{!d.goal.length?'—':delta>0?'+'+delta:delta||'持平'}</td></tr>
          })}</tbody>
        </table>
        <h3 className="sr-rule">专业人员构成</h3>
        <div className="sr-ratios">{d.actual.map((n,i)=><div key={labels[i]}><span>{labels[i]}</span><b>{share(n,d.prof)}</b></div>)}</div>
        {d.app&&<div className="sr-app"><b>{d.app.name} · {d.targetLabel}</b><span>至少 {d.minimum} 人</span><strong data-gap={!!d.appGap}>实际 {d.targetCount} 人</strong></div>}
      </div>
    </div>
  </Block>
}

export function StructureReview({signals,name,people,back,extract=false}:{extract?:boolean;signals:Signals;name:string;people:boolean;back:()=>void}){
  const model=useDepartmentReport(signals)
  const d=model?.d??deriveStructure(signals)
  if(people&&model)return <DepartmentDetails {...{name,back,model,tab:2}}/>
  if(!d)return null
  const {policy:p,jobs}=d
  const first=Math.max(0,d.cap-3)
  return <div className="sr-review" data-extract={extract}>
    {!extract&&<div className="sr-top"><button onClick={back}><I k="back" s={17}/>返回智询洞察</button>
      <h1>{name} · {people?'人员配置':'组织结构'}</h1>
      <span>核编 <b>{signals.facts.slots}</b>　 在册 <b>{p.count}</b>　 在岗 <b>{p.onDuty}</b></span>
    </div>}
    {!extract&&model&&<BriefCard model={model} tab={1}/>}
    {people?<PeopleEvidence signals={signals} data={d}/>:<>
      {(!extract||!!d.missing.length)&&<Block id="roles" name="岗位设置" warning={!!d.missing.length} reading={d.roles}>
        <div className="sr-tree"><b>{p.label}</b><div>{jobs.map(j=>
          <div key={j.label} title={j.task}><strong>{j.name}</strong><span>编制 {j.slots} 人</span></div>)}</div></div>
      </Block>}
      {(!extract||!!d.gaps.length)&&<Block id="seats" name="岗位编制" warning={!!d.gaps.length} reading={d.seats}>
        <table><thead><tr>{['岗位','核编',...(signals.facts.frozen?['冻结']:[]),'在册','在岗','余缺'].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{jobs.map(j=><tr key={j.label}><td>{j.name}</td><td>{j.slots}</td>{!!signals.facts.frozen&&<td>{j.frozen}</td>}
            <td>{j.n}</td><td>{j.on}</td><td data-gap={!!(j.short||j.over)}>{j.short?'缺 '+j.short:j.over?'超 '+j.over:'配齐'}</td></tr>)}</tbody>
        </table>
        {!!p.leave&&<small>{p.leave} 人休产假，仍计入在册。</small>}
      </Block>}
      {(!extract||d.managerIssue)&&<Block id="managers" name="管理人员配比" warning={d.managerIssue} reading={d.managers}>
        <small>最多 {d.cap} 名管理人员，实配 {p.heads+p.deputies} 名，占在册人数的 {share(p.heads+p.deputies,p.count)}。</small>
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
      </Block>}
      {(!extract||d.changes.length>0||d.appGap>0)&&<GradeBlock data={d}/>}
    </>}
  </div>
}

type Finding=Review['grades']&{title?:string}
export function DepartmentCard({name,evidence,open,report,children,reading,count,extra}:{
  name:string;evidence:string;open:()=>void;report?:boolean;children:ReactNode;reading:Finding|Finding[];count?:number;extra?:ReactNode
}){
  const notes=Array.isArray(reading)?reading:[reading]
  return <section className="sr-block di-card" data-evidence={evidence} tabIndex={-1}>
    <header><h2>{name}</h2>{count!=null&&<span data-alert={count>0}>{count?count+' 项需关注'+(count>notes.length?' · 展示 '+notes.length+' 项':''):'正常'}</span>}
      {!report&&<button aria-label={name+'维度详情'} onClick={open}>维度详情<I k="right" s={16}/></button>}</header>
    <div className="di-body">
      <figure className="sr-panel" aria-label={name+'依据'}>{children}</figure>
      <div className="di-findings">
        <strong><InsightLogo size={26}/>智询洞察</strong>
        {notes.map(({title,analysis,advice},i)=><div className="di-finding" key={i}>
          {title&&<h3>{title}</h3>}<p>{analysis}</p><div><b>建议</b><span>{advice}</span></div>
        </div>)}
        {extra}
      </div>
    </div>
  </section>
}

function StructureBrief({d,open,report}:{d:Review;open:()=>void;report:boolean}){
  const {policy:p,app,goal,actual}=d
  const showGrade=!!goal.length&&!!(d.changes.length||d.appGap)&&!d.gaps.length&&!d.missing.length&&!d.managerIssue
  const findings:Finding[]=[]
  if(showGrade&&d.changes.length){
    const middle=goal[1]>actual[1]&&actual[0]>goal[0]
    findings.push({title:middle?'中级力量偏薄，初级人员占比较高':'职级比例偏离部门目标',
      analysis:d.prof+' 名专业人员中，'+d.changes.join('，')+'。'+(d.scenario?'若有 '+d.scenario.moves+' 人达到中级任职条件并转级，中级占比可达 '+share(d.scenario.after[1],d.prof)+'。':'职级差额不能直接换算成招聘人数。'),
      advice:d.scenario?'优先从智能应用岗选拔符合条件的人员，岗位和部门可同时达标。':d.grades.advice})
  }
  if(showGrade&&d.appGap&&app)findings.push({title:app.name+'中级人员少 '+d.appGap+' 人',
    analysis:app.n+' 人中仅 '+app.levels[1]+' 人为中级，岗位要求至少 2 人。复杂开发可能更依赖高级人员。',
    advice:'结合独立开发和排障表现评估人选，暂无合适人选时从同专业团队调配。'})
  const chartLabels=app?[...labels,app.name+'中级']:labels
  const comparison=app?{goal:[...goal,2],actual:[...actual,app.levels[1]]}:d
  return <DepartmentCard name="组织结构" evidence="structure" open={open} report={report} count={d.count}
    reading={findings.length?findings:d.structureOnly}>
    {showGrade?<div role="img" aria-label={chartLabels.map((v,i)=>v+'目标 '+comparison.goal[i]+' 人，实际 '+comparison.actual[i]+' 人').join('。')}>
      <GradeChart data={comparison} names={chartLabels} warn={chartLabels.map((v,i)=>i===3?!!d.appGap:d.changes.some(x=>x.startsWith(v)))}/>
      <div className="di-note">部门职级比例允许浮动 5 个百分点{app&&' · 智能应用岗中级至少 2 人'}</div>
    </div>:<div className="di-roles"><h3>{p.label} · 岗位与编制</h3>
      <div><span>岗位</span><span>核编</span><span>在册</span><span>在岗</span></div>
      {d.jobs.map(j=><div key={j.label} data-warn={!!(j.short||j.over)}><b>{j.name}</b><span>{j.slots}</span><span>{j.n}</span><span>{j.on}</span></div>)}
      <div data-warn={d.managerIssue}>管理人员 {p.heads+p.deputies} 人 · 计划 {p.expected+p.planned} 人 · 上限 {d.cap} 人</div>
    </div>}
  </DepartmentCard>
}

export function ReviewBriefs({data:d,open,report,signals}:{data:Review;signals:Signals;open:(i:number)=>void;report:boolean}){
  const intake=d.prof&&d.smart?{title:d.staffAlert?'新入职人员占比低于目标':'新入职人员储备充足',
    analysis:'近三年首次入集团的专业人员占 '+share(d.fresh,d.prof)+'，部门下限为 25%。入职时间短不等于缺乏专业经验。',
    advice:d.staffAlert?d.staff.advice:'按既往经历和独立交付表现分组，让有经验的人员承担完整模块。'}:d.staff
  return <div className="sr-briefs">
    <StructureBrief d={d} open={()=>open(1)} report={report}/>
    <DepartmentCard name="人员配置" evidence="staffing" open={()=>open(2)} report={report}
      reading={intake} count={d.smart&&d.prof?d.staffCount:undefined}>
      <div className="sr-caption"><h3>岗位新老搭配</h3><span>近三年入职 {d.fresh} / {d.prof} 人</span></div>
      <Stacks data={d} tenure/>
    </DepartmentCard>
    <AbilityBrief signals={signals} open={open} report={report}/>
  </div>
}
