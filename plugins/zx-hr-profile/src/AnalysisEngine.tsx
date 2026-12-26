import { useEffect, useRef, useState } from 'react'
import { request } from './Scope'
import { Datasets } from './Datasets'
import type { EngineData } from './engine'
import type { Result, Task, Workspace } from './tag-model'
import { Icon, Library } from './TagLibrary'
import { TagWizard, type Edit } from './TagWizard'
import { Dialog, Results, type Action } from './TagViews'

const menus = [
  ['标签管理','M3 4h9l9 9-8 8-10-10ZM8 8h.1'],
  ['数据源管理','M3 6a9 3 0 1 0 18 0a9 3 0 1 0-18 0v12a9 3 0 0 0 18 0V6M3 12a9 3 0 0 0 18 0'],
  ['任务中心','M9 4H4v17h16V4h-5M9 3h6v4H9zM8 14l3 3 5-6'],
]
const blank:Workspace={tags:[],tasks:[],units:[],groups:[]}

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

export function AnalysisEngine({ back, profile }: { back: () => void; profile:(kind:'员工'|'组织')=>void }) {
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
      else if(w.groups) {
        set(prev=>({...prev||blank,groups:w.groups,tags:w.tags}))
        tell(({move:'已移动标签',groupAdd:'已新建分组',groupRename:'已更新分组名称',groupRemove:'已删除空分组'} as Record<string,string>)[action])
      }
      if(w.current) set(prev=>{
        const before=prev||blank
        const tags=before.tags.some(x=>x.id===w.current.id)
          ? before.tags.map(x=>x.id===w.current.id?w.current:x)
          : [w.current,...before.tags]
        return {...before,tags,tasks:w.task?[w.task,...before.tasks].slice(0,100):before.tasks}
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
    if(i===1) { if(!data) void invoke('source') }
    else if(!workspace) void invoke('list')
  }
  useEffect(()=>{
    if(!notice)return
    const handle=window.setTimeout(()=>tell(''),4000)
    return ()=>clearTimeout(handle)
  },[notice])
  const messages=<>
    {!!error&&<div className="tg-error" role="alert">{error}</div>}
    {!!notice&&<div className="tg-notice" role="status">{notice}</div>}
  </>
  function menu(i:number){
    const [title,path]=menus[i]
    return <button disabled={busy||!!editor} aria-current={page===i?'page':undefined} onClick={()=>navigate(i)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path}/></svg>{title}</button>
  }
  return <div className="ae tg manager" aria-busy={busy}>
    <header>
      <button className="mgr-back" title="工作台首页" aria-label="工作台首页" onClick={back} disabled={busy||!!editor}><Icon name="back"/></button>
      <b>人力画像</b><span className="mgr-name">AI 分析引擎</span>
    </header>
    <div className="mgr-shell">
    <nav aria-label="分析模块">
      <span>前台</span>
      <button disabled={busy||!!editor} onClick={()=>profile('员工')}><Icon name="person"/>员工画像</button>
      <button disabled={busy||!!editor} onClick={()=>profile('组织')}><Icon name="org"/>组织画像</button>
      <span>后台</span>{menu(0)}{menu(2)}
      <span>底座</span>{menu(1)}
    </nav>
    <main data-page={editor?'edit':page}>
      {!editor&&<div className="mgr-feedback">{messages}{busy&&<div className="tg-wait" role="status">正在处理…</div>}</div>}
      {workspace&&<div className="mgr-directory" hidden={!!editor||page!==0}>
        <Library workspace={workspace} busy={busy} invoke={invoke} error={error} clear={()=>{fail('');tell('')}}
          edit={e=>{tell('');fail('');edit(e)}}/>
      </div>}
      {editor?<TagWizard edit={editor} busy={busy} units={workspace?.units||[]} groups={workspace?.groups||[]} invoke={invoke}
          error={error} clear={()=>fail('')} close={()=>{edit(undefined);fail('')}}/>:
        page===1?<section key="sources"><div className="ae-tools"><h2>数据源管理</h2><button className="tg-secondary" disabled={busy}
          onClick={()=>void invoke('source')}>重新读取</button></div>
          {data&&<><div>DuckDB · hr-profile.duckdb · {data.date} · {data.version}</div><Datasets data={data}/></>}
        </section>:!workspace&&!busy?<button className="tg-secondary" onClick={()=>void invoke('list')}>重新读取</button>:
          workspace&&page===2?<section key="tasks"><Tasks tasks={workspace.tasks} invoke={invoke}/></section>:null}
    </main></div>
  </div>
}
