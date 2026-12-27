import {themeOf} from './portrait-tags'
import {useState,type ReactNode} from 'react'
import {Brand,Mark,TopicArt} from './DemoArt'
import {topics,scenario,type Story} from './demo-catalog'
import {blockers,resultTitle,scopeRows,type Plan} from './demo-rules'
import {capacity,counts,inPool,issueOf,jobStatus,progress,states,steps,type Action,type Status,type Task} from './demo-queue'

type Props={
  jobs:Task[]
  plans:Plan[]
  active?:Task
  inspect:(id?:number)=>void
  plan:(p?:Plan)=>void
  run:(ids:number[],action:Action)=>void
  view:(job:Task,row:Story)=>void
  backToResult?:()=>void
  children?:ReactNode
}
const rank:Record<Status,number>={'执行中':0,'异常':1,'已暂停':2,'排队中':3,'待执行':4,'已完成':5}
function duration(value:number){
  if(!value)return '—'
  return Math.floor(value/60).toString().padStart(2,'0')+':'+String(value%60).padStart(2,'0')
}
function stage(j:Task){
  if(j.phase===3)return '已完成'
  if(j.mode==='queued')return '等待空位'
  if(j.mode==='idle'&&!j.fault)return '待'+steps[j.phase]
  return steps[j.phase]
}
function Meter({job}:{job:Task}){
  const n=progress(job)
  return <div className="qc-meter"><div><span>{stage(job)}</span><span>{n}%</span></div>
    <progress aria-label="执行进度" value={n} max={100}/></div>
}

export function TaskConsole({jobs,plans,active,inspect,plan,run,view,backToResult,children}:Props){
  const [filter,setFilter]=useState<Status|''>('')
  const [keyword,search]=useState('')
  const [topic,theme]=useState('')
  const [mode,changeMode]=useState('')
  const [page,turn]=useState(0)
  const [size,resize]=useState(10)
  const [selected,select]=useState<number[]>([])
  const [sort,order]=useState('优先处理')
  const summary=counts(jobs,plans)
  const status=(j:Task)=>jobStatus(j,plans)
  const reset=()=>{turn(0);select([])}
  const clear=()=>{reset();setFilter('');search('');theme('');changeMode('')}
  const matches=jobs.filter(j=>{
    const p=j.plan
    return (!filter||status(j)===filter)&&(!topic||themeOf(p.topic)===topic)&&(!mode||p.frequency===mode)&&
      [resultTitle(p),p.names[p.focus],p.scope,'#'+j.id].join(' ').includes(keyword.trim())
  }).sort((a,b)=>sort==='最新创建'?b.id-a.id:
    rank[status(a)]-rank[status(b)]||(a.mode==='queued'&&b.mode==='queued'?a.ticket-b.ticket:b.id-a.id))
  const last=Math.max(0,Math.ceil(matches.length/size)-1)
  const current=Math.min(last,page)
  const visible=matches.slice(current*size,(current+1)*size)
  const chosen=jobs.filter(j=>selected.includes(j.id))
  const pool=chosen.length?chosen:matches
  const startable=pool.filter(j=>j.phase<3&&!inPool(j)&&!blockers(j.plan,plans)&&
    (chosen.length||filter==='异常'||filter==='已暂停'||status(j)==='待执行'))
  const running=pool.filter(inPool)
  const execute=(items:Task[],action:Action)=>{run(items.map(j=>j.id),action);select([])}
  const toggle=(items:Task[],value:boolean)=>{
    const ids=new Set(selected)
    for(const j of items)value?ids.add(j.id):ids.delete(j.id)
    select([...ids])
  }
  const single=(j:Task)=>{
    if(j.phase===3)return <button className="dm-link" onClick={()=>view(j,scopeRows(j.plan)[0])}>查看洞察</button>
    if(blockers(j.plan,plans))return <button className="dm-link" onClick={()=>plan(j.plan)}>处理</button>
    const label=inPool(j)?'暂停':j.fault?'重试':j.mode==='paused'?'继续':'执行'
    return <button className="dm-link" onClick={()=>run([j.id],inPool(j)?'pause':'start')}>{label}</button>
  }
  if(active){
    const issue=issueOf(active,plans)
    return <>
      <div className="dm-head qc-back"><button className="dm-link" onClick={()=>inspect()}><Mark name="back"/>返回看板</button>
        <span>/</span><h2>{resultTitle(active.plan)}</h2><span>#{active.id}</span>
        {backToResult&&<button className="tg-secondary" onClick={backToResult}>返回洞察结果</button>}</div>
      <div className="qc-detail">
        {children}
        <aside className="qc-monitor dm-card" data-state={status(active)}>
          <div><h3>执行状态</h3><span className="qc-state">{status(active)}</span></div>
          <Meter job={active}/>
          <dl><dt>执行范围</dt><dd>{active.plan.scope}</dd><dt>累计用时</dt><dd>{duration(active.elapsed)}</dd>
            <dt>洞察产出</dt><dd>{active.phase===3?scopeRows(active.plan).length:0} 条</dd></dl>
          {active.phase<3&&<div className="qc-control">
            {issue||inPool(active)||active.mode==='paused'?single(active):
              <button className="tg-secondary" onClick={()=>run([active.id],'start')}><Mark name="run"/>自动执行至完成</button>}
          </div>}
          <h3>执行记录</h3>
          <ol>{active.log.map((entry,i)=><li key={i}>{entry}</li>)}</ol>
        </aside>
      </div>
    </>
  }
  const allChecked=visible.length>0&&visible.every(j=>selected.includes(j.id))
  const startLabel=chosen.length?'执行所选':filter==='异常'?'重试异常':filter==='已暂停'?'继续执行':'执行待办'
  let arc=0
  const arcs=states.map(name=>{
    const start=arc
    arc+=summary.states[name]/jobs.length*100
    return 'var(--q'+states.indexOf(name)+') '+start+'% '+arc+'%'
  })
  return <div className="qc-board">
    <div className="qc-title"><h2>任务中心</h2><span className="qc-cap">并行执行 {summary.states['执行中']} / {capacity}</span>
      <button className="tg-secondary" onClick={()=>plan()}><Mark name="plus"/>从标签创建任务</button>
    </div>
    <section className="qc-summary dm-card" aria-label="执行概况">
      <button aria-label="全部任务" aria-pressed={!filter} onClick={clear}>
        <i style={{background:'conic-gradient('+arcs.join(',')+')'}}/><span>全部任务<strong>{jobs.length}</strong></span>
      </button>
      {(['待执行','排队中','执行中','已暂停','异常','已完成'] as const).map(name=><button key={name} data-state={name} aria-label={name} aria-pressed={filter===name}
        onClick={()=>{reset();setFilter(filter===name?'':name)}}>
        <span><span className="qc-state">{name}</span><strong>{summary.states[name]}</strong></span>
      </button>)}
      <div className="qc-yield"><b><Brand size={21}/>智询洞察产出</b>
        <span>组织 <strong>{summary.org}</strong>　员工 <strong>{summary.staff}</strong></span></div>
    </section>
    <section className="qc-list dm-card" aria-label="执行队列">
      <div className="qc-tools">
        <label><Mark name="search"/><input type="search" aria-label="搜索任务" placeholder="搜索任务、对象或编号" value={keyword}
          onChange={e=>{reset();search(e.target.value)}}/></label>
        <select aria-label="业务主题" value={topic} onChange={e=>{reset();theme(e.target.value)}}>
          <option value="">全部主题</option>{topics.map(t=><option value={t} key={t}>{scenario(t).topic}</option>)}</select>
        <select aria-label="刷新方式" value={mode} onChange={e=>{reset();changeMode(e.target.value)}}>
          <option value="">全部方式</option><option>定时</option><option>手动</option></select>
        <select aria-label="任务排序" value={sort} onChange={e=>{reset();order(e.target.value)}}><option>优先处理</option><option>最新创建</option></select>
        <span className="qc-spacer"/>
        {chosen.length>0&&<button className="dm-link" onClick={()=>select([])}>取消选择 {chosen.length}</button>}
        <button className="tg-secondary" disabled={!running.length} onClick={()=>execute(running,'pause')}>
          <Mark name="pause"/>{chosen.length?'暂停所选':filter||keyword||topic||mode?'暂停当前':'暂停队列'}</button>
        <button className="tg-primary" disabled={!startable.length} onClick={()=>execute(startable,'start')}>
          <Mark name="run"/>{startLabel} {startable.length}</button>
      </div>
      <div className="qc-scroll" key={[current,filter,keyword,topic,mode,sort,size].join('-')}>
        <table aria-label="任务列表">
          <thead><tr><th><input aria-label="全选本页" type="checkbox" checked={allChecked} disabled={!visible.length}
            ref={el=>{if(el)el.indeterminate=!allChecked&&visible.some(j=>selected.includes(j.id))}}
            onChange={e=>toggle(visible,e.target.checked)}/></th>
            <th>洞察任务 / 来源标签</th><th>执行对象</th><th>刷新方式</th><th>状态</th><th>执行进度</th><th>用时</th><th>洞察产出</th><th>操作</th>
          </tr></thead>
          <tbody>{visible.map(j=>{
            const p=j.plan,issue=issueOf(j,plans)
            return <tr key={j.id} data-state={status(j)} aria-selected={selected.includes(j.id)}>
              <td><input type="checkbox" aria-label={'选择任务 #'+j.id} checked={selected.includes(j.id)} onChange={e=>toggle([j],e.target.checked)}/></td>
              <td><button className="qc-name" onClick={()=>inspect(j.id)}><TopicArt topic={p.topic}/>
                <span><b>{resultTitle(p)}</b><small title={p.names[p.focus]}>#{j.id}　{p.names[p.focus]}</small></span>
              </button></td>
              <td>{p.scope}</td><td>{p.frequency}</td>
              <td><span className="qc-state">{status(j)}</span></td>
              <td>{issue?<button className="qc-error" title={issue} onClick={()=>inspect(j.id)}>{issue}</button>:<Meter job={j}/>}</td>
              <td>{duration(j.elapsed)}</td><td>{j.phase===3?scopeRows(p).length+' 条':'—'}</td>
              <td>{single(j)}<button className="dm-link" onClick={()=>inspect(j.id)}>详情</button></td>
            </tr>
          })}</tbody>
        </table>
        {!visible.length&&<div className="dm-empty">没有符合条件的任务。<button className="dm-link" onClick={clear}>查看全部</button></div>}
      </div>
      <div className="da-pages"><span>共 {matches.length} 条</span>
        <select aria-label="每页任务数" value={size} onChange={e=>{turn(0);resize(+e.target.value)}}>
          {[10,20,50].map(n=><option value={n} key={n}>{n} 条 / 页</option>)}</select>
        <button aria-label="上一页" disabled={!current} onClick={()=>turn(current-1)}><Mark name="left"/></button>
        {Array.from({length:last+1},(_,i)=><button key={i} aria-current={current===i?'page':undefined} onClick={()=>turn(i)}>{i+1}</button>)}
        <button aria-label="下一页" disabled={current===last} onClick={()=>turn(current+1)}><Mark name="right"/></button>
      </div>
    </section>
  </div>
}
