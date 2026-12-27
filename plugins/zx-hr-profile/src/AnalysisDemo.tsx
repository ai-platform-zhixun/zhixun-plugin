import {TagGallery} from './TagGallery'
import {derive,supportsCondition,sourceStage} from './tag-condition'
import {ResultLibrary,initialLibrary} from './ResultLibrary'
import {entryKey} from './demo-results'
import {TaskConsole} from './TaskConsole'
import {control,inPool,initialQueue,issueOf,tick,executeNow,makeJob,type Task} from './demo-queue'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {Brand,Mark,MeaningBadge,Method,TopicArt} from './DemoArt'
import {Dialog} from './TagViews'
import {DemoAssistant} from './DemoAssistant'
import {reviewAdvice} from './demo-assistant'
import {DemoWizard,type Draft} from './DemoWizard'
import {McpSummary} from './McpConfig'
import {dimensionOf,originTerms,origins,themeOf,type Dimension} from './portrait-tags'
import {topics,scenario,meanings,type Meaning,type Topic,type Story} from './demo-catalog'
import {actions,blockers,catalogPlans,completedFor,displayRule,flow,focusPlan,fork,phaseLabels,promptFor,recipeOf,refreshText,resolvePlan,sameTag,scopeRows,signalFor,signalRule,type Job,type Plan} from './demo-rules'

type Nav='标签总览'|'数据源管理'|'标签管理'|'任务中心'|'洞察结果'
const pages:Nav[]=['数据源管理','标签总览','标签管理','任务中心','洞察结果']
const glyphs=[
  'M3 6a9 3 0 1 0 18 0a9 3 0 1 0-18 0v12a9 3 0 1 0 18 0V6M3 12a9 3 0 1 0 18 0',
  'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  'M3 4h9l9 9-8 8-10-10ZM8 8h.1',
  'M9 4H4v17h16V4h-5M9 3h6v4H9zM8 14l3 3 5-6',
  'M4 3v17h17M8 16v-4m5 4V6m5 10V9',
]
type Pick={id:string;index:number}
function rowsOf(plans:Plan[]){
  return plans.map(plan=>({plan,stage:flow(plan)[plan.focus],index:plan.focus}))
}
const fieldMeanings:Record<string,string>={
  画像对象:'按画像中的组织或员工确定记录归属',原文标签:'保留画像中使用的短语，合并同一口径下的不同取值',洞察依据:'同一对象的维度小结、证据或重点发现，未提及的情况不作判断',
  员工编号:'关联同一员工的履历与在册信息，统计时按人去重',最高学历:'按已毕业的最高学历判断是否符合学历范围',毕业日期:'筛选统计基准日及以前已毕业的记录',
  行政归属:'按在册人员的行政组织分组，兼岗人员只计一次',在册状态:'确定统计基准日的在册范围',
  考核年度:'核对考核年份是否连续、完整',考核等级:'逐年核对是否达到优秀等级',
  牵头人:'关联承担项目牵头责任的员工',首次牵头日期:'判断首次带队发生的时间',项目级别:'筛选纳入统计范围的重点项目',
  项目编号:'关联项目与验收记录',验收状态:'区分已验收与尚未验收的项目',
  月份:'识别连续的完整统计月',实际工时:'计算当月日均工时的分子',有效工作日:'计算日均工时的分母，为零时不计算',
  预计退休日:'判断是否进入未来十二个月的退休窗口',主岗:'定位需交接的主要岗位',
  带教人:'识别经验传授人',学员:'关联参加带教和演练的员工',演练纪要:'查找演练角色与实际操作的原文依据',独立主持记录:'核对是否独立主持过整场恢复',
  关键任务:'确定需要接手的工作',交接要求:'核对接替人应当具备的独立操作记录',
  成果编号:'关联同一成果的登记与使用记录，按成果去重',所属组织:'按牵头单位归集成果',登记日期:'判断成果是否在本期登记',
  使用状态:'区分正式采纳、已使用、试用和待评审',使用单位:'核对成果的实际使用方',
}
function SourceBrowser({plans,start,assist}:{plans:Plan[];assist:(p:Plan)=>void;start:(p:Plan,i:number)=>void}){
  const rows=rowsOf(plans.filter(p=>!p.condition))
  const [selection,pick]=useState(0)
  const origin=rows[selection]??rows[0]
  const {source,fields,method,target}=origin.stage
  const sources=Array.from(new Set(rows.map(r=>r.stage.source)))
  const related=rows.filter(r=>r.stage.source===source)
  return <>
    <div className="dm-head"><h2>数据源管理</h2><span>{sources.length} 个数据来源　·　{rows.length} 个关联标签</span></div>
    <div className="dm-split">
      <div className="dm-card dm-index da-sources">{sources.map(key=>{
        const group=rows.filter(r=>r.stage.source===key)
        return <button key={key} aria-pressed={source===key} onClick={()=>pick(rows.indexOf(group[0]))}>
          <Mark name="source"/><b>{key}</b><span>{group.length}</span>
        </button>
      })}</div>
      <div className="dm-card dm-detail da-dictionary">
        <div className="dm-head"><h3>{source}</h3><span>{recipeOf(origin.plan).period}</span>
          <div className="da-creation"><button className="tg-secondary da-ai" onClick={()=>assist(origin.plan)}><Brand size={20}/>智询推荐标签</button>
            <button className="tg-primary" onClick={()=>start(origin.plan,origin.index)}><Mark name="plus"/>用这些字段新建标签</button></div></div>
        <h4>关联标签</h4>
        <div className="da-fields">{related.map(r=><button key={r.plan.id+'-'+r.index} aria-pressed={r===origin}
          onClick={()=>pick(rows.indexOf(r))}><Mark name="tag" size={15}/>{r.stage.name}</button>)}</div>
        <div className="dm-head"><h4>引用字段</h4><span>{fields.length} 项</span></div>
        <div className="dm-table"><table aria-label="字段用途"><thead><tr><th>字段名称</th><th>业务用途</th></tr></thead>
          <tbody>{fields.map(f=><tr key={f}><td><b>{f}</b></td><td>{fieldMeanings[f]}</td></tr>)}</tbody></table></div>
        <div className="dm-head"><h4>生成规则</h4><span>{target}标签</span><Method kind={method}/></div>
        <div className="dm-note">{displayRule(origin.plan,origin.index)}</div>
      </div>
    </div>
  </>
}
function Drawer({children,close,advisor=false}:{children:ReactNode;close:()=>void;advisor?:boolean}){
  const title=advisor?'智询建标签':'标签详情'
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node=ref.current!
    node.showModal()
    return ()=>node.close()
  },[])
  return <dialog ref={ref} className="da-sheet" aria-label={title} onCancel={close}
    onClick={event=>{if(event.target===event.currentTarget)close()}}>
    <div className="da-drawer"><div className="da-drawer-head"><b>{advisor&&<Brand size={25}/>}{title}</b>
      <button aria-label={advisor?"关闭智询":"关闭详情"} onClick={close}><Mark name="close" size={20}/></button></div>
      {children}
    </div>
  </dialog>
}
function TagFlow({plan,active,choose}:{plan:Plan;active?:number;choose?:(i:number)=>void}){
  const steps=flow(plan)
  return <div className="dm-path">{plan.names.map((n,i)=><button key={i} type="button" data-hot={i===active} data-parallel={i>0&&!steps[i].refs.length}
    disabled={!choose} onClick={()=>choose?.(i)}>{n}</button>)}<span>洞察结论</span></div>
}

function JobDetail({job,plans,advance,open}:{job:Task;plans:Plan[];advance:()=>void;open:(s:Story)=>void}){
  const {plan:p,phase}=job,recipe=recipeOf(p),rows=scopeRows(p)
  const issue=issueOf(job,plans)
  return <div className="dm-card dm-job">
    <div className="dm-head"><h3>{p.names[p.focus]} · v{p.version}</h3><span>任务 #{job.id}</span>
      {phase<3?<button disabled={!!issue||inPool(job)} className="tg-primary" onClick={advance}>{phase===2&&<Brand size={20}/>}{actions[phase]}</button>:
        <button className="tg-primary" onClick={()=>open(rows[0])}>查看洞察</button>}</div>
    <p>{p.scope}　·　{recipe.period}　｜　刷新方式 · {refreshText(p)}</p>
    <McpSummary links={p.mcp}/>
    <div className="dm-progress">{['读取字段','生成标签','生成洞察'].map((label,i)=>
      <div key={i} data-status={phase>i?'done':phase===i?'current':'waiting'}><b>{phase>i?<Mark name="check"/>:i+1}</b>{label}</div>)}</div>
    {issue&&<div className="dm-alert" role="alert">{issue}</div>}
    {phase===0&&<><h3>本次任务将使用以下标签</h3><TagFlow plan={p}/></>}
    {phase>=1&&<details open={phase===1} className="dm-more" key={phase}><summary>字段来源与引用关系</summary>
      {flow(p).map((s,i)=><div className="dm-source" key={i}><strong>{s.name}</strong><div>{s.source} · {s.fields.join('、')}
        {s.refs.length>0&&<p>引用　{s.refs.map(j=>p.names[j]).join('、')}</p>}</div></div>)}
    </details>}
    {phase>=2&&<><h3>标签结果</h3>
      <div className="da-tip"><Brand size={22}/><p><b>智询核对</b>{reviewAdvice(p,rows)}</p></div>
      <div className="dm-table"><table><thead><tr><th>对象</th>{p.names.map((n,i)=><th key={i}>{n}</th>)}</tr></thead>
        <tbody>{rows.map(row=><tr key={row.subject}><td>{row.subject}</td>
          {p.names.map((_,i)=><td key={i}>{row.values[i]??'不适用'}<MeaningBadge kind={signalFor(p,row,i)}/></td>)}</tr>)}</tbody></table></div>
      <details className="dm-more"><summary>用于生成洞察的提示词</summary><p>{p.prompt||promptFor(p)}</p></details>
    </>}
    {phase===3&&<><h3 className="da-ai-label"><Brand/>智询洞察</h3>
      {rows.map(row=><button className="dm-result" key={row.subject} onClick={()=>open(row)}><b>{row.subject}</b><span>{row.finding}</span><strong>查看依据 →</strong></button>)}
    </>}
  </div>
}

export function AnalysisDemo({leave,back}:{leave?:()=>void;back?:()=>void}){
  const [page,go]=useState<Nav>(()=>!leave&&location.hash==='#tasks'?'任务中心':!leave&&location.hash==='#results'?'洞察结果':!leave&&location.hash==='#tags'?'标签总览':'标签管理')
  const [recent,highlight]=useState<Job>()
  const [saved,setPlans]=useState(catalogPlans)
  const plans=saved.map(p=>resolvePlan(p,saved))
  const [deleting,removeDraft]=useState<Draft>()
  const [jobs,setJobs]=useState(initialQueue)
  const [started,activate]=useState(page==='任务中心')
  const busy=started&&jobs.some(inPool)
  useEffect(()=>{
    if(!busy)return
    const timer=window.setInterval(()=>{const now=Date.now();setJobs(list=>tick(list,saved,now))},1000)
    return ()=>window.clearInterval(timer)
  },[busy,saved])
  const [library,setLibrary]=useState(initialLibrary)
  const [originBatch,fromResult]=useState<number>()
  const [drafts,store]=useState<Draft[]>([])
  const [editor,edit]=useState<Draft>()
  const [confirm,ask]=useState<'返回工作区'|'工作台首页'>()
  const [advisor,assist]=useState<{origin?:Plan}>()
  const [pick,select]=useState<Pick>()
  const [tone,selectTone]=useState<Meaning|''>('')
  const [method,selectMethod]=useState('')
  const [status,selectStatus]=useState('')
  const [offset,turn]=useState(0)
  const [size,perPage]=useState(10)
  const [fold,collapse]=useState(false)
  const [theme,filter]=useState<Topic|''>('')
  const [target,scope]=useState('')
  const [term,search]=useState('')
  const [jobId,choose]=useState<number>()
  const main=useRef<HTMLElement>(null)
  const serial=useRef(0)
  const all=rowsOf(plans)
  const candidates=all.filter(({plan:p,stage:s,index})=>(!theme||theme===themeOf(p.topic))&&
    (!method||s.method===method)&&(!status||p.enabled[index]===(status==='启用'))&&
    [s.name,s.source,s.method,...s.fields,...originTerms(p)].join(' ').includes(term.trim()))
  const matches=candidates.filter(({plan,index})=>!tone||plan.signals[index].kind===tone)
  const filtered=matches.filter(({stage:s})=>!target||s.target===target)
  const last=Math.max(0,Math.ceil(filtered.length/size)-1),currentPage=Math.min(offset,last)
  const item=pick&&all.find(r=>r.plan.id===pick.id&&r.index===pick.index)
  function clearFilters(){
    search('');scope('');filter('');selectMethod('');selectStatus('');selectTone('');turn(0)
  }
  const table=useRef<HTMLDivElement>(null)
  useEffect(()=>{table.current?.scrollTo({top:0})},[offset,target,theme,method,status,term,size,tone])
  const selectedJob=jobs.find(job=>job.id===jobId)
  const complete=jobs.filter(job=>job.phase===3)
  const top=()=>main.current?.scrollTo({top:0})
  const navigate=(v:Nav,id?:number)=>{if(v==='任务中心')activate(true);choose(id);select(undefined);go(v);edit(undefined);fromResult(undefined);top()}
  function resume(draft:Draft){
    const {plan:p}=draft
    const live=plans.find(v=>sameTag(v,p))
    const plan=resolvePlan(live?{...p,enabled:live.enabled,version:live.version+1}:p,plans)
    edit({...draft,plan});top()
  }
  function start(plan:Plan,index:number,fresh=true){
    select(undefined)
    const existing=drafts.find(d=>sameTag(d.plan,plan))
    if(!fresh&&existing){resume(existing);return}
    edit({fresh,plan:fresh?fork(plan,index,'copy-'+(++serial.current)):{...focusPlan(plan,index),version:plan.version+1}})
    top()
  }
  function create(){
    const candidates=plans.filter(p=>p.id===p.topic&&(!theme||themeOf(p.topic)===theme))
    const preferred=candidates.find(p=>!target||flow(p)[p.focus].target===target)??candidates[0]
    start(preferred,preferred.focus)
  }
  function createFromGallery(dimension?:Dimension,audience=''){
    const possible=plans.filter(p=>supportsCondition(p)&&(!dimension||dimensionOf(p)===dimension)&&
      (!audience||sourceStage(p).target===audience))
    const source=possible.find(p=>sourceStage(p).unit==='%')??possible[0]
    if(!source){
      const fallback=plans.find(p=>p.id===p.topic&&(!dimension||dimensionOf(p)===dimension)&&(!audience||sourceStage(p).target===audience))
      if(fallback)start(fallback,fallback.focus)
      return
    }
    edit({fresh:true,plan:derive(source,'copy-'+(++serial.current))})
    top()
  }
  function task(plan:Plan){
    const id=jobs[0].id+1
    setJobs(list=>[makeJob(plan,id),...list]);navigate('任务中心',id)
  }
  function publish(plan:Plan,immediate=false){
    const next=plans.some(p=>sameTag(p,plan))?plans.map(p=>sameTag(p,plan)?plan:p):[plan,...plans]
    const job=immediate?executeNow(plan,jobs[0].id+1,next,Date.now()):undefined
    setPlans(next)
    store(drafts.filter(d=>!sameTag(d.plan,plan)))
    clearFilters()
    highlight(job)
    if(!job){task(plan);return}
    setJobs(list=>[job,...list])
    navigate('标签总览')
  }
  function view(job:Job,row:Story){
    setLibrary({...initialLibrary,batch:String(job.id),selected:entryKey(job.id,row.subject)});navigate('洞察结果')
  }
  function locate(p:Plan,index:number){
    if(page!=='标签管理'&&page!=='标签总览')navigate('标签管理')
    select({id:p.id,index})
  }
  return <div className="ae tg manager dm" data-folded={fold}>
    <header>{back&&<button className="mgr-back" aria-label="工作台首页" onClick={()=>ask('工作台首页')}><Mark name="back"/></button>}
      <Brand size={30}/><strong className="da-brand">智询<span>智能人力</span></strong>
      <i className="da-divider"/><strong className="da-app">AI 分析引擎</strong>
      {leave&&<div className="dm-actions">
        <button aria-label="返回工作区" title="返回工作区" onClick={()=>ask('返回工作区')}><Mark name="exit"/><span>返回工作区</span></button>
      </div>}
    </header>
    <div className="mgr-shell">
      <nav aria-label="分析模块">
        {pages.map((v,i)=><div key={v}>
          {(i===0||v==='任务中心')&&<div className="da-section">{i===0?'数据与标签':'任务与洞察'}</div>}
          <button aria-label={v} title={v} disabled={!!editor} aria-current={v===page?'page':undefined} onClick={()=>{highlight(undefined);if(v==='洞察结果')setLibrary(initialLibrary);navigate(v)}}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={glyphs[i]}/></svg><span>{v}</span>
            {v==='任务中心'&&jobs.length>complete.length&&<em>{jobs.length-complete.length}</em>}
          </button>
        </div>)}
        <button className="da-collapse" aria-label={fold?'展开侧栏':'收起侧栏'} title={fold?'展开侧栏':'收起侧栏'} onClick={()=>collapse(!fold)}><Mark name="fold"/><span>收起侧栏</span></button>
      </nav>
      <main ref={main} data-results={page==='洞察结果'} data-console={page==='任务中心'&&!selectedJob} data-library={page==='标签管理'&&!editor}>
        {editor?<DemoWizard draft={editor} plans={plans} gallery={page==='标签总览'} cancel={()=>navigate(page==='标签总览'?'标签总览':'标签管理')} publish={publish}
          save={d=>{store([d,...drafts.filter(v=>!sameTag(v.plan,d.plan))]);navigate('标签管理')}}/>:
        <div className="dm-page" key={page}>
          {page==='标签总览'&&<TagGallery plans={plans} recent={recent} create={createFromGallery}
            inspect={p=>locate(p,p.focus)} assist={()=>assist({})}
            result={job=>navigate('任务中心',job.id)}/>}
          {page==='标签管理'&&<>
            <div className="dm-head da-library-head"><h2>标签管理</h2>
              <div className="da-legend" role="group" aria-label="按业务含义筛选">
                {meanings.map(kind=><button key={kind} aria-label={kind} aria-pressed={tone===kind} data-tone={kind}
                  onClick={()=>{selectTone(tone===kind?'':kind);turn(0)}}>
                  <MeaningBadge kind={kind}/><span>{candidates.filter(({plan,index,stage})=>
                    (!target||stage.target===target)&&plan.signals[index].kind===kind).length}</span>
                </button>)}
              </div>
              <div className="da-creation">
                <button className="tg-secondary" aria-label="新建标签" onClick={create}><Mark name="plus" size={16}/>新建标签</button>
                <button className="tg-primary da-ai-main" onClick={()=>assist({})}><Brand size={23}/>智询建标签</button>
              </div></div>
            <div className="dm-cats">{topics.map(k=>{
              const list=all.filter(r=>themeOf(r.plan.topic)===k)
              return <button aria-pressed={theme===k} key={k} onClick={()=>{filter(theme===k?'':k);turn(0)}}>
                <span>{scenario(k).topic}</span><strong>{list.length}</strong>
                <TopicArt topic={k}/>
              </button>
            })}</div>
            {drafts.map(d=><div className="dm-draft" key={d.plan.id+d.plan.focus}><b>草稿</b>{d.plan.names[d.plan.focus]||'未命名标签'}
              <button className="dm-link" onClick={()=>resume(d)}>继续编辑</button>
              <button className="dm-link" onClick={()=>removeDraft(d)}>删除草稿</button></div>)}
            <div className="dm-card dm-library">
              <div className="da-tabs">
                {['','员工','组织'].map(k=><button key={k} onClick={()=>{scope(k);turn(0)}} aria-pressed={target===k}>
                  {k||'全部'}标签<em>{matches.filter(r=>!k||r.stage.target===k).length}</em></button>)}
              </div>
              <div className="dm-filter">
                <div className="da-search"><Mark name="search"/><input type="search" aria-label="搜索标签" placeholder="搜索标签名称、字段或来源" value={term} onChange={e=>{search(e.target.value);turn(0)}}/></div>
                <select aria-label="生成方式" value={method} onChange={e=>{selectMethod(e.target.value);turn(0)}}>
                  <option value="">全部生成方式</option>{['条件判定','数值计算','组合判定','AI 提取','画像摘录'].map(m=><option key={m}>{m}</option>)}
                </select>
                <select aria-label="标签状态" value={status} onChange={e=>{selectStatus(e.target.value);turn(0)}}>
                  <option value="">全部状态</option><option>启用</option><option>停用</option>
                </select>
                <button className="dm-link" onClick={clearFilters}><Mark name="reset" size={15}/>重置</button>
              </div>
              <div className="da-scroll" ref={table}>
                <table className="da-directory" aria-label="标签清单">
                  <thead><tr>{['标签名称','业务主题','适用对象','生成方式','刷新方式','业务含义','状态','操作'].map(v=><th key={v}>{v}</th>)}</tr></thead>
                  <tbody>{filtered.slice(currentPage*size,(currentPage+1)*size).map(({plan:p,stage:s,index:i})=>
                    <tr key={p.id+'-'+i} className="dm-line" onClick={()=>locate(p,i)}>
                      <td><button className="da-name" title={s.name} onClick={e=>{e.stopPropagation();locate(p,i)}}>{s.name}</button></td>
                      <td>{scenario(themeOf(p.topic)).topic}</td>
                      <td><span className={'da-object '+(s.target==='组织'?'org':'person')}><Mark name={s.target==='组织'?'org':'person'} size={15}/>{s.target}</span></td>
                      <td><Method kind={s.method}/></td><td title={refreshText(p)}>{p.frequency}</td>
                      <td title={signalRule(p)}><MeaningBadge kind={p.signals[i].kind}/></td>
                      <td><button className="da-switch" role="switch" aria-checked={p.enabled[i]} aria-label={s.name+'启用状态'}
                        title={p.enabled[i]?'点击停用':'点击启用'} onClick={e=>{e.stopPropagation();setPlans(plans.map(v=>v===p?{...v,enabled:v.enabled.map((b,k)=>k===i?!b:b)}:v))}}><i/>{p.enabled[i]?'启用':'停用'}</button></td>
                      <td onClick={e=>e.stopPropagation()}><div className="da-actions">
                        <button onClick={()=>locate(p,i)}>详情</button>
                        <button onClick={()=>start(p,i,false)}>编辑</button>
                        <button disabled={!!blockers(p,plans)} title={blockers(p,plans)||'创建任务'} onClick={()=>task(focusPlan(p,i))}>创建任务</button>
                      </div></td>
                    </tr>)}</tbody>
                </table>
                {!filtered.length&&<div className="dm-empty">未找到标签。<button className="dm-link" onClick={clearFilters}>清空筛选</button></div>}
              </div>
              <div className="da-pages"><span>共 {filtered.length} 条</span>
                <select aria-label="每页条数" value={size} onChange={e=>{perPage(+e.target.value);turn(0)}}>
                  {[10,20,50].map(v=><option key={v} value={v}>{v} 条 / 页</option>)}</select>
                <button disabled={!currentPage} aria-label="上一页" onClick={()=>turn(currentPage-1)}><Mark name="left"/></button>
                {Array.from({length:last+1},(_,i)=><button key={i} aria-current={i===currentPage?'page':undefined} onClick={()=>turn(i)}>{i+1}</button>)}
                <button disabled={currentPage>=last} aria-label="下一页" onClick={()=>turn(currentPage+1)}><Mark name="right"/></button>
              </div>
            </div>
          </>}
              {item&&(()=>{
                const {plan:p,index:i,stage:s}=item,recipe=recipeOf(p),enabled=p.enabled[i]
                const issue=blockers(p,plans)
                const latest=completedFor(p,complete)
                const results=latest?scopeRows(latest.plan).filter(r=>r.values[i]!==undefined):[]
                const prompt=results.find(row=>row.values[i]==='命中')??results[0]
                const pending=jobs.find(j=>sameTag(j.plan,p)&&j.plan.version===p.version&&j.phase<3&&!blockers(j.plan,plans))
                return <Drawer close={()=>select(undefined)}><div className="dm-detail" key={p.id+i}>
                  <div className="dm-head"><h3>{s.name}</h3><span>v{p.version}</span><button className="dm-link" onClick={()=>start(p,i,false)}>编辑</button></div>
                  <div className="da-subline"><span>{dimensionOf(p)}</span><span>{s.target}标签</span><Method kind={s.method}/><span>{refreshText(p)}</span></div>
                  <div className="da-tone-detail"><MeaningBadge kind={p.signals[i].kind}/>{signalRule(p)}</div>
                  <h4>判断口径</h4><p>{displayRule(p,i)}</p>
                  {!p.condition&&!!origins(p).length&&<><h4>画像依据</h4><div className="ga-evidence">
                    {origins(p).map(({label,text,subject,source,aliases})=><div key={subject+label}>
                      <b>{label}</b>{aliases&&<span>{aliases.join(' · ')}</span>}<span>{subject} · {source}</span><p>{text}</p>
                    </div>)}
                  </div></>}
                  <h4>来源与字段</h4><div className="da-subline"><Mark name="source"/>{s.source}</div><div className="da-fields">{s.fields.map(v=><span key={v}>{v}</span>)}</div>
                  <McpSummary links={p.mcp}/>
                  <h4>标签关系</h4>
                  {s.refs.length>0&&<p>直接引用　{s.refs.map(j=>p.names[j]).join('、')}</p>}
                  <TagFlow plan={p} active={i} choose={j=>locate(i===j?p:p.condition&&j===p.condition.base.focus?p.condition.base:plans.find(v=>v.id===p.topic)!,j)}/>
                  <div className="dm-head"><h4>用于「{recipe.title}」</h4>
                    {latest&&prompt&&<button className="dm-link" onClick={()=>view(latest,prompt)}>查看洞察</button>}</div>
                  {latest&&p.condition&&<div className="ga-results">
                    {results.map(row=><button key={row.subject} onClick={()=>view(latest,row)}>
                      <b>{row.subject}</b><span>{row.values[i-1]}</span><strong>{row.values[i]}</strong>
                      <MeaningBadge kind={signalFor(latest.plan,row,i)}/><Mark name="right" size={15}/>
                    </button>)}
                  </div>}
                  {prompt&&latest?p.condition?null:<div className="dm-note"><b>{prompt.subject}　·　{prompt.values[i]}<MeaningBadge kind={signalFor(latest.plan,prompt,i)}/></b><p>{prompt.evidence[i]}</p><span>任务 #{latest.id}</span></div>:
                    <div className="dm-note">当前版本尚未生成洞察</div>}
                  {pending&&<button className="dm-link" onClick={()=>{navigate('任务中心',pending.id)}}>继续任务 #{pending.id} · {phaseLabels[pending.phase]}</button>}
                  {supportsCondition(p)&&<button className="tg-secondary" onClick={()=>{
                    select(undefined);edit({fresh:true,plan:derive(p,'copy-'+(++serial.current))});top()
                  }}>引用此标签新建</button>}
                  {issue&&<p className="dm-alert">{issue}</p>}
                </div><div className="dm-row"><button className="tg-secondary" onClick={()=>setPlans(plans.map(v=>v===p?{...v,enabled:v.enabled.map((b,k)=>k===i?!b:b)}:v))}>{enabled?'停用':'启用'}</button>
                    <button className="tg-secondary" onClick={()=>start(p,i)}>复制新建</button>
                    <button className="tg-primary" disabled={!!issue} onClick={()=>task(focusPlan(p,i))}>创建任务</button></div>
                </Drawer>
              })()}
          {page==='数据源管理'&&<SourceBrowser plans={plans} start={start} assist={origin=>assist({origin})}/>}
          {page==='任务中心'&&<TaskConsole jobs={jobs} plans={plans} active={selectedJob}
            backToResult={originBatch&&originBatch===jobId?()=>navigate('洞察结果'):undefined}
            inspect={id=>{choose(id);top()}} view={view}
            run={(ids,action)=>{const now=Date.now();setJobs(list=>control(list,saved,ids,action,now))}}
            plan={p=>{clearFilters();navigate('标签管理');if(p)locate(p,p.focus)}}>
            {selectedJob&&<JobDetail key={selectedJob.id} job={selectedJob} plans={plans}
              advance={()=>{const now=Date.now();setJobs(list=>control(list,saved,[selectedJob.id],'step',now))}}
              open={row=>view(selectedJob,row)}/>}
          </TaskConsole>}
          {page==='洞察结果'&&<ResultLibrary jobs={jobs} state={library} set={setLibrary}
            trace={id=>{navigate('任务中心',id);fromResult(id)}}/>}
        </div>}
      </main>
    </div>
    {advisor&&<Drawer advisor close={()=>assist(undefined)}>
      <DemoAssistant origin={advisor.origin} plans={plans} close={()=>assist(undefined)}
        inspect={plan=>{assist(undefined);locate(plan,plan.focus)}}
        adopt={plan=>{
          assist(undefined)
          navigate(page==='标签总览'?'标签总览':'标签管理')
          edit({fresh:true,plan:{...plan,id:'copy-'+(++serial.current)}})
        }}/>
    </Drawer>}
    {deleting&&<Dialog title="删除草稿" close={()=>removeDraft(undefined)}>
      <p>确认删除「{deleting.plan.names[deleting.plan.focus]||'未命名标签'}」的草稿？</p>
      <div className="dm-row"><button className="tg-secondary" onClick={()=>removeDraft(undefined)}>取消</button>
        <button className="tg-primary" onClick={()=>{store(drafts.filter(d=>d!==deleting));removeDraft(undefined)}}>确认删除</button></div>
    </Dialog>}
    {confirm&&<Dialog title={confirm} close={()=>ask(undefined)}><p>离开后将清除本次修改、草稿和任务记录。确定离开吗？</p>
      <div className="dm-row"><button className="tg-secondary" onClick={()=>ask(undefined)}>取消</button>
        <button className="tg-primary" onClick={confirm==='返回工作区'?leave:back}>确认{confirm}</button></div></Dialog>}
  </div>
}
