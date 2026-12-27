import {useEffect,useMemo,useRef,type Dispatch,type SetStateAction} from 'react'
import {Brand,Mark,MeaningBadge} from './DemoArt'
import {meanings,scenario,topics,type Meaning,type Topic} from './demo-catalog'
import {refreshText} from './demo-rules'
import {defaults,entries,queryResults,type Entry,type Query,type Result} from './demo-results'
import type {Task} from './demo-queue'

export type LibraryState=Query&{selected:string;page:number;size:number;order:string}
export const initialLibrary:LibraryState={...defaults,selected:'',page:0,size:10,order:'综合优先'}
type Props={jobs:Task[];state:LibraryState;set:Dispatch<SetStateAction<LibraryState>>;trace:(id:number)=>void}

function Subject({entry:e}:{entry:Entry}){
  return <span className="ri-subject"><i data-org={e.org} aria-hidden="true">{e.org?<Mark name="org"/>:e.row.subject.slice(0,1)}</i><span>{e.row.subject}</span></span>
}

function Detail({entry:e,group,index,total,open,step,trace,close,related}:{
  entry:Entry;group:Result;index:number;total:number;open:(key:string)=>void;step:(offset:number)=>void
  trace:()=>void;close:()=>void;related:()=>void
}){
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node=dialog.current!
    node.showModal()
    return ()=>node.close()
  },[])
  const {job,row,recipe,proofs}=e,p=job.plan
  return <dialog className="da-sheet ri-panel" aria-label="洞察详情" ref={dialog}
    onCancel={close} onClick={event=>{if(event.target===event.currentTarget)close()}}>
    <div className="da-drawer">
      <div className="da-drawer-head"><b>洞察详情</b>
        <div className="ri-turn"><span>{index+1} / {total}</span>
          <button disabled={!index} aria-label="上一条洞察" onClick={()=>step(-1)}><Mark name="left"/></button>
          <button disabled={index>=total-1} aria-label="下一条洞察" onClick={()=>step(1)}><Mark name="right"/></button>
          <button aria-label="关闭洞察" onClick={close}><Mark name="close" size={20}/></button></div>
      </div>
      <div key={e.key} className="dm-output ri-reading">
        <div className="ri-person"><h3><Subject entry={e}/></h3><span>{e.org?'组织':'员工'} · {recipe.topic}</span>
          <button className="dm-link" onClick={related}>查看该{e.org?'组织':'员工'}全部洞察</button></div>
        <section className="dm-conclusion"><b><Brand/>智询解读　·　{e.title}</b>
          <p>{row.finding}</p>
          {p.purpose==='情况与建议'&&row.advice&&<div><strong>建议跟进</strong>　{row.advice}</div>}
        </section>
        <div className="ri-section"><h3>结论依据 <span>{proofs.length}</span></h3>
          <button className="dm-link" onClick={event=>{
            const details=dialog.current!.querySelectorAll<HTMLDetailsElement>('.dm-proof details')
            const expand=Array.from(details).some(d=>!d.open)
            details.forEach(d=>d.open=expand)
            event.currentTarget.blur()
          }}>展开 / 收起口径</button></div>
        <div className="ri-proof-list">{proofs.map((s,i)=><div className="dm-proof" key={i}>
          <div><b><i>{i+1}</i>{s.name}</b><strong>{s.value}<MeaningBadge kind={s.signal}/></strong></div>
          <p>{s.evidence}</p>
          <details><summary>{s.source} · 查看字段和口径</summary>
            <dl><dt>引用字段</dt><dd>{s.fields.join('、')}</dd>
              {s.references.length>0&&<><dt>引用标签</dt><dd>{s.references.join('、')}</dd></>}
              <dt>判断口径</dt><dd>{s.rule}</dd>
              <dt>标色条件</dt><dd>{s.condition}</dd></dl>
          </details>
        </div>)}</div>
        <h3>生成记录</h3>
        <dl className="ri-meta">
          <dt>任务批次</dt><dd>{group.history.length>1?<select aria-label="生成批次" value={e.key}
            onChange={ev=>open(ev.target.value)}>{group.history.map(item=>
              <option value={item.key} key={item.key}>#{item.job.id} · {item.job.plan.scope} · {item.job.plan.frequency}</option>)}</select>:'#'+job.id+' · '+p.scope}</dd>
          <dt>来源标签</dt><dd>{p.names[p.focus]} · v{p.version}</dd>
          <dt>统计期间</dt><dd>{recipe.period}</dd>
          {job.completedAt&&<><dt>生成时间</dt><dd>{new Date(job.completedAt).toLocaleString('zh-CN',{hour12:false})}</dd></>}
          <dt>刷新方式</dt><dd>{refreshText(p)}</dd>
        </dl>
        <details className="dm-more"><summary>洞察提示词与输出要求</summary><p>{e.prompt}</p></details>
      </div>
      <div className="dm-row"><span>任务 #{job.id}　·　{e.kind}洞察</span>
        <button className="tg-primary" onClick={trace}>查看生成任务<Mark name="right"/></button></div>
    </div>
  </dialog>
}

export function ResultLibrary({jobs,state:q,set,trace}:Props){
  const records=useMemo(()=>entries(jobs),[jobs])
  const completed=jobs.filter(j=>j.phase===3)
  const tags=Array.from(new Set(records.flatMap(e=>e.proofs.map(s=>s.name))))
  const groups=queryResults(records,{...q,audience:''})
  const org=groups.filter(e=>e.org).length
  const results=groups.filter(e=>!q.audience||e.org===(q.audience==='组织'))
  if(q.order==='预警优先')results.sort((a,b)=>meanings.indexOf(b.signals[0])-meanings.indexOf(a.signals[0]))
  else if(q.order==='综合优先')results.sort((a,b)=>Number(!!a.job.plan.focusOnly)-Number(!!b.job.plan.focusOnly)||
    Number(b.signals.includes('预警'))-Number(a.signals.includes('预警')))
  else results.sort((a,b)=>b.job.id-a.job.id)
  const index=results.findIndex(e=>e.history.some(v=>v.key===q.selected))
  const group=results[index],entry=group?.history.find(item=>item.key===q.selected)
  const last=Math.max(0,Math.ceil(results.length/q.size)-1)
  const page=index<0?Math.min(q.page,last):Math.floor(index/q.size)
  const rows=results.slice(page*q.size,(page+1)*q.size)
  const apply=(patch:Partial<LibraryState>)=>set(old=>({...old,selected:'',page:0,...patch}))
  const open=(key:string)=>set(old=>({...old,selected:key}))
  const table=useRef<HTMLDivElement>(null)
  useEffect(()=>{table.current?.scrollTo({top:0})},[q.page,q.size,q.order,q.audience,q.topic,q.text,q.kind,q.tag,q.tone,q.batch,q.merge])
  const heading=([['','全部',groups.length],['组织','组织洞察',org],['员工','员工洞察',groups.length-org]] as const)
  return <div className="ri-library">
    <div className="ri-title"><h2>洞察结果</h2><span>{completed.length} 个完成批次　·　{records.length} 条生成记录</span>
      <label><input type="checkbox" checked={q.merge} onChange={e=>apply({merge:e.target.checked})}/>合并重复结论</label>
    </div>
    <section className="dm-card ri-card">
      <div className="ri-head">
        <div className="ri-tabs">{heading.map(([value,name,count])=>
          <button key={value} aria-pressed={q.audience===value} aria-label={name} onClick={()=>apply({audience:value})}>
            {value&&<Mark name={value==='组织'?'org':'person'}/>}{name}<span>{count}</span>
          </button>)}</div>
        <label className="ri-search"><Mark name="search"/><input type="search" aria-label="搜索洞察" placeholder="搜索对象、结论、证据或 #批次" value={q.text} onChange={e=>apply({text:e.target.value})}/></label>
      </div>
      <div className="ri-tools">
        <select aria-label="业务主题" value={q.topic} onChange={e=>apply({topic:e.target.value as Topic|''})}>
          <option value="">全部主题</option>{topics.map(t=><option key={t} value={t}>{scenario(t).topic}</option>)}</select>
        <select aria-label="洞察类型" value={q.kind} onChange={e=>apply({kind:e.target.value as Query['kind']})}>
          <option value="">全部类型</option><option value="综合">综合洞察</option><option value="专题">专题洞察</option></select>
        <select aria-label="标签信号" value={q.tone} onChange={e=>apply({tone:e.target.value as Meaning|''})}>
          <option value="">全部信号</option>{meanings.map(t=><option key={t}>{t}</option>)}</select>
        <select aria-label="依据标签" value={q.tag} onChange={e=>apply({tag:e.target.value})}>
          <option value="">全部标签</option>{tags.map(t=><option key={t}>{t}</option>)}</select>
        <select aria-label="洞察任务" value={q.batch} onChange={e=>apply({batch:e.target.value})}>
          <option value="">全部任务</option>{completed.map(({id,plan:p})=>
          <option key={id} value={id}>#{id} · {p.names[p.focus]} · {p.scope}</option>)}</select>
        <button className="dm-link" onClick={()=>set(initialLibrary)}><Mark name="reset" size={14}/>重置</button>
        <select aria-label="洞察排序" value={q.order} onChange={e=>apply({order:e.target.value})}>
          <option>综合优先</option><option>预警优先</option><option>批次倒序</option></select>
      </div>
      <div className="ri-scroll" ref={table}>
        <table aria-label="已生成洞察"><thead><tr><th>洞察对象</th><th>主题与结论</th><th>标签信号</th><th>统计期间</th><th>来源批次</th><th>追溯</th></tr></thead>
          <tbody>{rows.map(e=><tr key={e.key} onClick={()=>open(e.key)} aria-selected={e===group}>
            <td><Subject entry={e}/></td>
            <td><button className="ri-finding" aria-label={e.row.subject+' · '+e.title+' · #'+e.job.id}>
              <b>{e.title}<small>{e.recipe.topic} · {e.kind}</small></b><span title={e.row.finding}>{e.row.finding}</span>
            </button></td>
            <td><div>{e.signals.map(s=><MeaningBadge key={s} kind={s}/>)}</div></td>
            <td>{e.recipe.period.split(' · ').map(line=><div key={line}>{line}</div>)}</td>
            <td>#{e.job.id}{e.history.length>1&&<small>共 {e.history.length} 批</small>}</td>
            <td><button className="dm-link" aria-label={'查看'+e.row.subject+'的'+e.proofs.length+'项依据'}>{e.proofs.length} 项依据<Mark name="right" size={14}/></button></td>
          </tr>)}</tbody>
        </table>
        {!rows.length&&<div className="dm-empty">没有符合条件的洞察。<button className="dm-link" onClick={()=>set(initialLibrary)}>清除全部筛选</button></div>}
      </div>
      <div className="da-pages"><span>共 {results.length} 条</span>
        <select aria-label="每页洞察数" value={q.size} onChange={e=>apply({size:+e.target.value})}>{[10,20,50].map(n=><option value={n} key={n}>{n} 条 / 页</option>)}</select>
        <button aria-label="上一页" disabled={!page} onClick={()=>apply({page:page-1})}><Mark name="left"/></button>
        {Array.from({length:last+1},(_,i)=>Math.abs(page-i)<3||i===0||i===last?
          <button key={i} aria-current={page===i?'page':undefined} onClick={()=>apply({page:i})}>{i+1}</button>:null)}
        <button aria-label="下一页" disabled={page===last} onClick={()=>apply({page:page+1})}><Mark name="right"/></button>
      </div>
    </section>
    {entry&&group&&<Detail entry={entry} group={group} index={index} total={results.length} open={open}
      close={()=>apply({page})} step={delta=>open(results[index+delta].key)}
      related={()=>set({...initialLibrary,text:'对象：'+entry.row.subject,audience:entry.org?'组织':'员工'})}
      trace={()=>trace(entry.job.id)}/>}
  </div>
}
