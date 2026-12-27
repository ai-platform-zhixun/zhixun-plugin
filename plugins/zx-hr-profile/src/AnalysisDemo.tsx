import { useRef, useState } from 'react'
import {Dialog} from './TagViews'
import {DemoWizard,type Draft} from './DemoWizard'
import {isOrg,topics,scenario,type Topic,type Story} from './demo-catalog'
import {actions,blockers,chain,displayRule,flow,focusPlan,fork,initialPlans,newPlan,phaseLabels,promptFor,recipeOf,scopeRows,type Job,type Plan} from './demo-rules'

type Nav='数据源管理'|'标签管理'|'任务中心'|'洞察结果'
const pages:Nav[]=['数据源管理','标签管理','任务中心','洞察结果']
const glyphs=[
  'M3 6a9 3 0 1 0 18 0a9 3 0 1 0-18 0v12a9 3 0 1 0 18 0V6M3 12a9 3 0 1 0 18 0',
  'M3 4h9l9 9-8 8-10-10ZM8 8h.1',
  'M9 4H4v17h16V4h-5M9 3h6v4H9zM8 14l3 3 5-6',
  'M4 3v17h17M8 16v-4m5 4V6m5 10V9',
]
type Pick={id:string;index:number}
function rowsOf(plans:Plan[]){
  return plans.flatMap(plan=>flow(plan).flatMap((stage,index)=>
    plan.id===plan.topic||plan.focus===index?[{plan,stage,index}]:[]))
}
function TagFlow({plan,active,choose}:{plan:Plan;active?:number;choose?:(i:number)=>void}){
  const steps=flow(plan)
  return <div className="dm-path">{plan.names.map((n,i)=><button key={i} type="button" data-hot={i===active} data-parallel={i>0&&!steps[i].refs.length}
    disabled={!choose} onClick={()=>choose?.(i)}>{n}</button>)}<span>洞察结论</span></div>
}

function StoryResult({job,row,trace}:{job:Job;row:Story;trace?:()=>void}){
  const p=job.plan,recipe=recipeOf(p)
  return <div className="dm-output">
    <div className="dm-head"><h3>{row.subject}</h3><span>{recipe.period}</span>{trace&&<button className="dm-link" onClick={trace}>查看生成任务</button>}</div>
    <div className="dm-conclusion">
      <b>{recipe.title}</b><p>{row.finding}</p>
      {p.purpose==='情况与建议'&&<div><strong>建议跟进</strong>　{row.advice}</div>}
    </div>
    <h3>结论依据</h3>
    {chain(p,row).map((s,i)=><div className="dm-proof" key={i}>
      <div><b>{s.name}</b><strong>{s.value}</strong></div>
      <p>{s.evidence}</p>
      <details><summary>{s.source} · 查看字段和口径</summary>
        <p>{s.fields.join('　／　')}</p><p>{displayRule(p,i)}</p>
      </details>
    </div>)}
    <details className="dm-more"><summary>洞察提示词与输出要求</summary>
      <p>{p.prompt||promptFor(p)}</p><p>演示版按场景展示预设结论，不调用模型。</p>
    </details>
  </div>
}

function JobDetail({job,plans,advance,open}:{job:Job;plans:Plan[];advance:()=>void;open:(s:Story)=>void}){
  const {plan:p,phase}=job,recipe=recipeOf(p),rows=scopeRows(p)
  const issue=phase<3?blockers(p,plans):''
  return <div className="dm-card dm-job">
    <div className="dm-head"><h3>{p.names[p.focus]} · v{p.version}</h3><span>任务 #{job.id}</span>
      {phase<3?<button disabled={!!issue} className="tg-primary" onClick={advance}>{actions[phase]}</button>:
        <button className="tg-primary" onClick={()=>open(rows[0])}>查看洞察</button>}</div>
    <p>{p.scope}　·　{recipe.period}　·　{p.frequency}</p>
    <div className="dm-progress">{['读取字段','生成标签','生成洞察'].map((label,i)=>
      <div key={i} data-status={phase>i?'done':phase===i?'current':'waiting'}><b>{phase>i?'✓':i+1}</b>{label}</div>)}</div>
    {issue&&<div className="dm-alert" role="alert">{issue}</div>}
    {phase===0&&<><h3>本次任务将使用以下标签</h3><TagFlow plan={p}/></>}
    {phase>=1&&<details open={phase===1} className="dm-more" key={phase}><summary>字段来源与引用关系</summary>
      {flow(p).map((s,i)=><div className="dm-source" key={i}><strong>{s.name}</strong><div>{s.source} · {s.fields.join('、')}
        {s.refs.length>0&&<p>引用　{s.refs.map(j=>p.names[j]).join('、')}</p>}</div></div>)}
    </details>}
    {phase>=2&&<><h3>标签结果</h3>
      <div className="dm-table"><table><thead><tr><th>对象</th>{p.names.map((n,i)=><th key={i}>{n}</th>)}</tr></thead>
        <tbody>{rows.map(row=><tr key={row.subject}><td>{row.subject}</td>
          {p.names.map((_,i)=><td key={i}>{row.values[i]??'不适用'}</td>)}</tr>)}</tbody></table></div>
      <details className="dm-more"><summary>用于生成洞察的提示词</summary><p>{p.prompt||promptFor(p)}</p></details>
    </>}
    {phase===3&&<><h3>洞察结果</h3>
      {rows.map(row=><button className="dm-result" key={row.subject} onClick={()=>open(row)}><b>{row.subject}</b><span>{row.finding}</span><strong>查看依据 →</strong></button>)}
    </>}
  </div>
}

export function AnalysisDemo({leave,reset,back}:{leave?:()=>void;reset:()=>void;back?:()=>void}){
  const [page,go]=useState<Nav>('标签管理')
  const [plans,setPlans]=useState(initialPlans)
  const [jobs,setJobs]=useState<Job[]>(()=>initialPlans().map((plan,i)=>({plan,phase:3,id:topics.length-i})))
  const [drafts,store]=useState<Draft[]>([])
  const [editor,edit]=useState<Draft>()
  const [confirm,ask]=useState<'退出演示'|'重置演示'|'工作台首页'>()
  const [guide,explain]=useState(false)
  const [pick,select]=useState<Pick>({id:'education',index:0})
  const [theme,filter]=useState<Topic|''>('')
  const [target,scope]=useState('')
  const [term,search]=useState('')
  const [jobId,choose]=useState(jobs[0].id)
  const [report,show]=useState({job:jobs[0],row:scopeRows(jobs[0].plan)[0]})
  const [audience,chooseAudience]=useState('')
  const [source,setSource]=useState(0)
  const main=useRef<HTMLElement>(null)
  const serial=useRef(0)
  const all=rowsOf(plans)
  const filtered=all.filter(({plan:p,stage:s})=>(!theme||theme===p.topic)&&(!target||s.target===target)&&
    [s.name,s.source,s.method,...s.fields].join(' ').includes(term.trim()))
  const item=filtered.find(r=>r.plan.id===pick.id&&r.index===pick.index)??filtered[0]
  const selectedJob=jobs.find(job=>job.id===jobId)??jobs[0]
  const complete=jobs.filter(job=>job.phase===3)
  const evidence=complete.flatMap(job=>scopeRows(job.plan).map(row=>({row,job})))
  const reports=evidence.filter(({row})=>!audience||(audience==='组织'?isOrg(row.subject):!isOrg(row.subject)))
  const current=reports.find(r=>r.row.subject===report.row.subject&&r.job.id===report.job.id)??reports[0]
  const top=()=>main.current?.scrollTo({top:0})
  const navigate=(v:Nav)=>{go(v);edit(undefined);top()}
  function start(plan:Plan,index:number,fresh=true){
    const existing=drafts.find(d=>d.plan.id===plan.id)
    if(!fresh&&existing){edit(existing);top();return}
    edit({fresh,plan:fresh?fork(plan,index,'copy-'+(++serial.current)):{...focusPlan(plan,index),version:plan.version+1}})
    top()
  }
  function task(plan:Plan){
    const id=jobs[0].id+1
    setJobs([{id,plan,phase:0},...jobs]);choose(id);navigate('任务中心')
  }
  function publish(plan:Plan){
    setPlans(plans.some(p=>p.id===plan.id)?plans.map(p=>p.id===plan.id?plan:p):[plan,...plans])
    store(drafts.filter(d=>d.plan.id!==plan.id))
    select({id:plan.id,index:plan.focus});filter('');scope('');search('');task(plan)
  }
  function view(job:Job,row:Story){
    chooseAudience('');show({job,row});navigate('洞察结果')
  }
  function locate(p:Plan,index:number){
    filter('');scope('');search('');select({id:p.id,index});navigate('标签管理')
  }
  const origin=all[source]??all[0]
  return <div className="ae tg manager dm">
    <header>{back&&<button className="mgr-back" aria-label="工作台首页" onClick={()=>ask('工作台首页')}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
    </button>}
      <b>AI 分析引擎</b><span className="dm-badge">演示版</span>
      <div className="dm-actions">{!editor&&<button className="dm-link" onClick={()=>explain(true)}>演示路线</button>}<button onClick={()=>ask('重置演示')}>重置演示</button>{leave&&<button onClick={()=>ask('退出演示')}>退出演示</button>}</div>
    </header>
    <div className="mgr-shell">
      <nav aria-label="演示模块">{pages.map((v,i)=><button key={v} disabled={!!editor} aria-current={v===page?'page':undefined} onClick={()=>navigate(v)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={glyphs[i]}/></svg>{v}
      </button>)}</nav>
      <main ref={main}>
        {editor?<DemoWizard draft={editor} plans={plans} cancel={()=>navigate('标签管理')} publish={publish}
          save={d=>{store([d,...drafts.filter(v=>v.plan.id!==d.plan.id)]);navigate('标签管理')}}/>:
        <div className="dm-page" key={page}>
          {page==='标签管理'&&<>
            <div className="dm-head"><h2>标签管理</h2><span>{all.length} 个标签　·　{all.filter(r=>r.stage.target==='员工').length} 个员工标签　·　{all.filter(r=>r.stage.target==='组织').length} 个组织标签</span>
              <button className="tg-primary" aria-label="新建标签" onClick={()=>start(plans.find(p=>p.id===(theme||'education'))!,0)}>＋ 新建标签</button></div>
            <div className="dm-cats">{(['',...topics] as const).map(k=>{
              const list=all.filter(r=>!k||r.plan.topic===k)
              return <button aria-pressed={theme===k} key={k} onClick={()=>{filter(k);search('');scope('')}}>
                {k?scenario(k).topic:'全部标签'}<b>{list.length}</b></button>
            })}</div>
            {drafts.map(d=><div className="dm-draft" key={d.plan.id}><b>草稿</b>{d.plan.names[d.plan.focus]||'未命名标签'}
              <button className="dm-link" onClick={()=>edit(d)}>继续编辑</button>
              <button className="dm-link" onClick={()=>store(drafts.filter(v=>v!==d))}>删除草稿</button></div>)}
            <div className="dm-grid">
              <div className="dm-card dm-library">
                <div className="dm-filter"><input type="search" placeholder="搜索标签、字段或来源" value={term} onChange={e=>search(e.target.value)}/>
                  <select aria-label="适用对象" value={target} onChange={e=>scope(e.target.value)}><option value="">全部对象</option><option>员工</option><option>组织</option></select></div>
                <div className="dm-line dm-label"><span>标签名称</span><span>对象</span><span>生成方式</span><span>状态</span></div>
                {filtered.map(r=><button key={r.plan.id+r.index} className="dm-line" aria-pressed={item===r}
                  onClick={()=>select({id:r.plan.id,index:r.index})}>
                  <b>{r.stage.name}</b><span>{r.stage.target}</span><span>{r.stage.method}</span>
                  <span className={r.plan.enabled[r.index]?'dm-good':''}>{r.plan.enabled[r.index]?'启用':'停用'}</span></button>)}
                {!filtered.length&&<div className="dm-empty">未找到标签。<button className="dm-link" onClick={()=>{search('');filter('');scope('')}}>清空筛选</button></div>}
              </div>
              {item&&(()=>{
                const {plan:p,index:i,stage:s}=item,recipe=recipeOf(p),enabled=p.enabled[i]
                const issue=blockers(p,plans)
                const prompt=scopeRows(focusPlan(p,i))[0]
                const latest=complete.find(j=>j.plan.id===p.id&&j.plan.version===p.version&&scopeRows(j.plan).some(r=>r.subject===prompt.subject))
                return <div className="dm-card dm-detail">
                  <div className="dm-head"><h3>{s.name}</h3><span>v{p.version}</span><button className="dm-link" onClick={()=>start(p,i,false)}>编辑</button></div>
                  <p>{s.target}　·　{s.method}　·　{p.frequency}</p>
                  <h4>判断口径</h4><p>{displayRule(p,i)}</p>
                  <h4>来源与字段</h4><p>{s.source}　·　{s.fields.join('、')}</p>
                  <h4>标签关系</h4>
                  {s.refs.length>0&&<p>直接引用　{s.refs.map(j=>p.names[j]).join('、')}</p>}
                  <TagFlow plan={p} active={i} choose={j=>locate(p.id===p.topic||i===j?p:plans.find(v=>v.id===p.topic)!,j)}/>
                  <div className="dm-head"><h4>用于「{recipe.title}」</h4>
                    {latest&&<button className="dm-link" onClick={()=>view(latest,prompt)}>查看洞察</button>}</div>
                  <div className="dm-note"><b>{prompt.subject}　·　{prompt.values[i]}</b><p>{prompt.evidence[i]}</p></div>
                  {issue&&<p className="dm-alert">{issue}</p>}
                  <div className="dm-row"><button className="tg-secondary" onClick={()=>setPlans(plans.map(v=>v===p?{...v,enabled:v.enabled.map((b,k)=>k===i?!b:b)}:v))}>{enabled?'停用':'启用'}</button>
                    <button className="tg-secondary" onClick={()=>start(p,i)}>复制新建</button>
                    <button className="tg-primary" disabled={!!issue} onClick={()=>task(focusPlan(p,i))}>创建任务</button></div>
                </div>
              })()}
            </div>
          </>}
          {page==='数据源管理'&&<>
            <div className="dm-head"><h2>数据源管理</h2><span>按业务用途选择字段</span></div>
            <div className="dm-split"><div className="dm-card dm-index">{all.map(({stage:s},i)=><button key={i} aria-pressed={i===source} onClick={()=>setSource(i)}>
              <b>{s.source}</b><span>{s.name}</span></button>)}</div>
              <div className="dm-card dm-detail"><h3>{origin.stage.source}</h3><p>{recipeOf(origin.plan).period}</p>
                <h4>用于「{origin.stage.name}」的字段</h4>
                {origin.stage.fields.map((f,i)=><div className="dm-fact" key={f}><b>{i+1}</b>{f}</div>)}
                <h4>使用方式</h4><p>{displayRule(origin.plan,origin.index)}</p>
                <button className="tg-primary" onClick={()=>start(origin.plan,origin.index)}>用这些字段新建标签</button>
              </div></div>
          </>}
          {page==='任务中心'&&<>
            <div className="dm-head"><h2>任务中心</h2><span>{jobs.length-complete.length} 个待处理　·　{complete.length} 个已完成</span>
              <button className="tg-secondary" onClick={()=>navigate('标签管理')}>从标签创建任务</button></div>
            <div className="dm-split"><div className="dm-card dm-index">
              {jobs.map(job=><button key={job.id} aria-pressed={job.id===jobId} onClick={()=>choose(job.id)}>
                <b>{job.plan.names[job.plan.focus]}</b><span>#{job.id}　·　{job.plan.scope}　·　{phaseLabels[job.phase]}</span>
              </button>)}</div>
              <JobDetail key={jobId} job={selectedJob} plans={plans} advance={()=>setJobs(jobs.map(j=>j.id===jobId?{...j,phase:j.phase+1}:j))}
                open={row=>view(selectedJob,row)}/></div>
          </>}
          {page==='洞察结果'&&<>
            <div className="dm-head"><h2>洞察结果</h2><span>按任务保留生成时的标签与依据</span>
              <select value={audience} aria-label="洞察对象" onChange={e=>chooseAudience(e.target.value)}>
                <option value="">全部对象</option><option>组织</option><option>员工</option></select></div>
            <div className="dm-split"><div className="dm-card dm-index">{reports.map(r=><button key={r.job.id+r.row.subject}
              aria-pressed={r===current} onClick={()=>show(r)}><b>{r.row.subject} · {recipeOf(r.job.plan).title}</b>
              <span>任务 #{r.job.id}　·　{r.job.plan.names[r.job.plan.focus]}</span></button>)}</div>
              {current&&<div className="dm-card"><StoryResult job={current.job} row={current.row}
                trace={()=>{choose(current.job.id);navigate('任务中心')}}/></div>}</div>
          </>}
        </div>}
      </main>
    </div>
    {guide&&<Dialog title="演示路线" close={()=>explain(false)}>
      <div className="dm-guide">
        <button onClick={()=>{explain(false);navigate('标签管理');start(newPlan('education'),0)}}>
          <b>01　从字段创建标签</b><span>新建“博士学历”，勾选最高学历，选择“仅博士”。验证 70 人，复核后发布并创建任务。</span></button>
        <button onClick={()=>{explain(false);locate(plans.find(p=>p.id==='performance')!,2)}}>
          <b>02　管理标签和引用关系</b><span>从“首次带队已交付”向前查看持续高绩效和首次带队。停用其中一项，观察下游任务的变化。</span></button>
        <button onClick={()=>{explain(false);task(plans.find(p=>p.id==='performance')!)}}>
          <b>03　通过任务生成洞察</b><span>依次运行任务、生成标签、生成洞察。对照二部 5 人、3 人、2 人和对应员工的项目依据。</span></button>
        <button onClick={()=>{explain(false);const j=[...jobs].reverse().find(v=>v.plan.topic==='handover'&&v.phase===3)!;view(j,scopeRows(j.plan).find(r=>r.subject==='陈岳')!)}}>
          <b>04　从个人结论回查证据</b><span>查看陈岳的交接依据，区分能独立巡检和能指挥恢复，再展开提示词与任务。</span></button>
      </div>
      <p>点击任一步开始。操作只保留在本次演示中，使用画像预设案例，不调用模型或改写业务数据。</p>
    </Dialog>}
    {confirm&&<Dialog title={confirm} close={()=>ask(undefined)}><p>本次演示的更改将被清除。正式工作区不受影响。</p>
      <div className="dm-row"><button className="tg-secondary" onClick={()=>ask(undefined)}>取消</button>
        <button className="tg-primary" onClick={confirm==='退出演示'?leave:confirm==='工作台首页'?back:reset}>确认{confirm}</button></div></Dialog>}
  </div>
}
