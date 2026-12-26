import { useEffect, useRef, useState } from 'react'
import { request } from './Scope'
import { Datasets } from './Datasets'
import type { EngineData } from './engine'
import { categories, configOf, initial, methods, subjects, tagStatus, type Config, type Tag, type Workspace,
  ruleSummary, type Result, type Task, type Version } from './tag-model'
import { TagWizard, type Edit } from './TagWizard'
import { Dialog, Results, type Action } from './TagViews'

const menus = [
  ['标签管理','M3 4h9l9 9-8 8-10-10ZM8 8h.1'],
  ['数据源管理','M3 6a9 3 0 1 0 18 0a9 3 0 1 0-18 0v12a9 3 0 0 0 18 0V6M3 12a9 3 0 0 0 18 0'],
  ['任务中心','M9 4H4v17h16V4h-5M9 3h6v4H9zM8 14l3 3 5-6'],
]
const blank:Workspace={tags:[],tasks:[],units:[]}

function Library({workspace,edit,invoke,busy}:{workspace:Workspace;edit:(x:Edit)=>void;invoke:Action;busy:boolean}) {
  const [query, search] = useState('')
  const [scope, choose] = useState(0)
  const [status, filter] = useState('')
  const [history, view] = useState<Tag>()
  const tags=workspace.tags.filter(t=>{
    const c=configOf(t)
    return (!scope || (c.subject==='person')===(scope===1)) &&
      (!status || (status==='草稿'? t.draft :tagStatus(t)===status)) &&
      [c.name,c.description,t.live?.name,categories[c.kind],methods[c.kind]].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
  function copy(config:Config) { edit({config:{...config,name:config.name.slice(0,43)+' 副本'}}) }
  return <>
    <div className="ae-tools">
      <h2>标签管理</h2>
      <button className="tg-primary" onClick={()=>edit({config:initial('education')})}>＋ 新建标签</button>
    </div>
    <div className="ae-panel">
      <div className="tg-filters">
        <div className="tg-tabs">{['全部标签','人员标签','组织标签'].map((s,i)=>
          <button key={s} aria-pressed={scope===i} onClick={()=>choose(i)}>{s}</button>)}</div>
        <select aria-label="筛选状态" value={status} onChange={e=>filter(e.target.value)}>
          <option value="">全部状态</option>{['草稿','已发布','已停用'].map(s=><option key={s}>{s}</option>)}
        </select>
        <input type="search" aria-label="搜索标签" placeholder="搜索标签名称或口径" value={query} onChange={e=>search(e.target.value)}/>
      </div>
      <div className="tg-table"><table aria-label="标签清单">
        <thead><tr>{['标签名称','适用对象','业务类型','生成方式','版本','状态','操作'].map(v=><th key={v}>{v}</th>)}</tr></thead>
        <tbody>{tags.map(t=>{
          const c=configOf(t)
          const version=t.version+Number(!!t.draft)
          return <tr key={t.id}>
            <td><button className="tg-name" onClick={()=>edit({config:c,row:t})}>{c.name}</button>
              {t.live&&t.live.name!==c.name&&<div>当前运行 · {t.live.name}</div>}</td>
            <td>{subjects[c.subject]}</td><td>{categories[c.kind]}</td><td>{methods[c.kind]}</td>
            <td>{t.live?<button className="tg-link" onClick={()=>view(t)}>v{t.version} ▾</button>:'v1'}</td>
            <td><span className={'tg-pill '+(t.enabled?'good':'')}>{tagStatus(t)}</span>
              {t.draft&&t.live&&<div>v{version} 草稿</div>}</td>
            <td><div className="tg-actions">
              <button onClick={()=>edit({config:c,row:t})}>编辑</button>
              <button onClick={()=>copy(c)}>复制</button>
              {t.enabled&&<button disabled={busy} onClick={()=>void invoke('run',{id:t.id,stamp:t.stamp})}>运行</button>}
              {t.live&&<button disabled={busy} onClick={()=>void invoke('toggle',{id:t.id,stamp:t.stamp})}>{t.enabled?'停用':'启用'}</button>}
            </div></td>
          </tr>
        })}</tbody>
      </table></div>
      {!tags.length&&<div className="tg-empty">未找到符合条件的标签</div>}
    </div>
    {history&&history.live&&<Dialog title="已发布版本" close={()=>view(undefined)}>
      {([{config:history.live,version:history.version,scope:history.scope},...history.history.slice().reverse()] as Version[]).map(v=>
        <article className="tg-block" key={v.version}>
          <h3>v{v.version} · {v.config.name}</h3>
          <p>{subjects[v.config.subject]} · {v.scope||'全部范围'} · {methods[v.config.kind]}</p>
          <p>{v.config.description}</p>
          <p>{ruleSummary(v.config)}</p>
          <button className="tg-link" onClick={()=>copy(v.config)}>复制为新标签</button>
        </article>)}
    </Dialog>}
  </>
}

function Tasks({tasks,invoke}:{tasks:Task[];invoke:Action}) {
  const [detail, show]=useState<{task:Task; offset:number; rows:Result[]}>()
  async function open(task:Task,offset:number) {
    const work=await invoke('results',{task:task.id,offset})
    if(work) show({task,offset,rows:work.rows})
  }
  return <>
    <h2>任务中心</h2>
    <div className="ae-panel">
      {!tasks.length&&<div className="tg-empty">暂无运行记录</div>}
      {tasks.map(t=><div key={t.id} className="ae-row">
        <div><b>{t.name} · v{t.version}</b><span className="ae-detail">{t.time} · {t.scope||'全部范围'} · {t.action==='publish'?'发布并运行':'手动运行'}</span></div>
        <span>共 {t.count} 项{t.hits!==null&&' · 命中 '+t.hits} · 资料不足 {t.missing}
          {t.hits!==null&&t.count>t.missing&&' · 有效样本命中率 '+(100*t.hits/(t.count-t.missing)).toFixed(1)+'%'}</span>
        <button className="tg-link" onClick={()=>void open(t,0)}>查看结果</button>
      </div>)}
    </div>
    {detail&&<Dialog title={detail.task.name+' · v'+detail.task.version} close={()=>show(undefined)}>
      <div className="ae-tools"><span>批次 {detail.task.revision.slice(0,8)} · 共 {detail.task.count} 项</span>
        <div><button disabled={!detail.offset} onClick={()=>void open(detail.task,detail.offset-20)}>上一页</button>
        <button disabled={detail.offset+20>=detail.task.count} onClick={()=>void open(detail.task,detail.offset+20)}>下一页</button></div>
      </div>
      <Results rows={detail.rows}/>
    </Dialog>}
  </>
}

export function AnalysisEngine({ back }: { back: () => void }) {
  const [page, go] = useState(0)
  const [workspace,set]=useState<Workspace>()
  const [data,source]=useState<EngineData>()
  const [editor,edit]=useState<Edit>()
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [notice,tell]=useState('')
  const active=useRef<AbortController|null>(null)
  const invoke:Action=async(action,params={})=>{
    if(active.current) return
    const controller=new AbortController()
    active.current=controller
    wait(true); fail(''); tell('')
    try {
      const response=await request(action==='source'?{op:'analysis'}:{op:'tag',action,...params},controller.signal)
      if(controller.signal.aborted) return
      if(action==='source') { source(response);return }
      const w=response.work
      if(!w||w.error) throw new Error(w?.error||'标签服务不可用')
      if(action==='list') set(w)
      if(w.current) set(prev=>{
        const before=prev||blank
        const tags=before.tags.filter(x=>x.id!==w.current.id)
        return {...before,tags:[w.current,...tags],tasks:w.task?[w.task,...before.tasks].slice(0,100):before.tasks}
      })
      if(w.task) tell(w.task.name+' v'+w.task.version+' 已完成 · 共 '+w.task.count+' 项'+(w.task.hits!==null?' · 命中 '+w.task.hits:'')+' · 资料不足 '+w.task.missing)
      return w
    } catch(e) {
      if(!controller.signal.aborted) {
        if(action==='source') source(undefined)
        fail(e instanceof Error?e.message:'操作失败，请重试')
      }
    } finally {
      if(active.current===controller) { active.current=null; wait(false) }
    }
  }
  useEffect(()=>{
    void invoke('list')
    return ()=>{active.current?.abort();active.current=null}
  },[])
  function navigate(i:number) {
    go(i); fail(''); tell('')
    if(i===1&&!data) void invoke('source')
    else if(i!==1&&!workspace) void invoke('list')
  }
  const messages=<>
    {!!error&&<div className="tg-error" role="alert">{error}</div>}
    {!!notice&&<div className="tg-notice" role="status">{notice}</div>}
  </>
  return <div className="ae tg" aria-busy={busy}>
    <header><button onClick={back} disabled={busy||!!editor}>← 工作台首页</button><b>AI 分析引擎</b></header>
    <div className="ae-shell">
      <nav aria-label="分析模块">{menus.map(([title,path],i)=>
        <button key={title} disabled={busy||!!editor} aria-current={page===i?'page':undefined} onClick={()=>navigate(i)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path}/></svg>{title}
        </button>)}</nav>
      <main key={editor?'edit':page}>
        {editor?<TagWizard edit={editor} busy={busy} units={workspace?.units||[]} invoke={invoke}
          error={error} clear={()=>fail('')} close={()=>{edit(undefined);fail('')}}/>:
          <section>
            {messages}
            {page===1?<><div className="ae-tools"><h2>数据源管理</h2><button className="tg-secondary" disabled={busy}
              onClick={()=>void invoke('source')}>重新读取</button></div>
              {data&&<><div>DuckDB · hr-profile.duckdb · {data.date} · {data.version}</div><Datasets data={data}/></>}
            </>:workspace?page===0?<Library workspace={workspace} busy={busy} invoke={invoke} edit={e=>{tell('');fail('');edit(e)}}/>:
                <Tasks tasks={workspace.tasks} invoke={invoke}/>:!busy&&<button className="tg-secondary" onClick={()=>void invoke('list')}>重新读取</button>}
            {busy&&<div className="tg-wait" role="status">正在处理…</div>}
          </section>}
      </main>
    </div>
  </div>
}
