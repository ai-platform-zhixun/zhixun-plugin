import {useState} from 'react'
import {Dialog} from './TagViews'
import {bindingText,keyFor,requestFor,systems,sourcePreset,sourceDraft,exampleFor,buildSource,project,
  type Binding,type Field,type SubjectType,type SystemType,type SourceDraft,type ManagedSource,type Audience} from './tag-mcp'

const kinds=Object.keys(systems) as SystemType[]

export function McpSummary({links}:{links?:Binding[]}){
  if(!links?.length)return null
  return <section className="mc-summary"><h4>MCP 引用 · 本地校验</h4>
    {links.map(link=><p key={link.name}>{bindingText(link)}</p>)}
  </section>
}

type Props={preferred?:string;target:SubjectType;subjects:string[];links:Binding[];systems:ManagedSource[];update:(links:Binding[])=>void}
export function stale(links:Binding[],sources:ManagedSource[]){
  return links.some(link=>!sources.some(s=>s.id===link.sourceId&&s.revision===link.revision))
}

export function McpFields({preferred,target,subjects,systems,links,update}:Props){
  const [query,search]=useState('')
  const [filter,choose]=useState(systems.find(s=>s.id===preferred&&s.bindings.some(b=>b.key===keyFor(target)))?.id??'')
  const sources=systems.filter(s=>s.bindings.some(b=>b.key===keyFor(target)))
  const term=query.trim().toLowerCase()
  const choices=sources.filter(s=>!filter||s.id===filter).map(s=>{
    const b=s.bindings.find(v=>v.key===keyFor(target))!
    return {s,b,fields:b.fields.filter(f=>[b.name,f.label,f.key,f.meaning].join(' ').toLowerCase().includes(term))}
  }).filter(r=>r.fields.length)
  return <section className="mc-links">
    <select aria-label="选择已配置系统" value={filter} onChange={e=>choose(e.target.value)}>
      <option value="">全部系统 · {sources.length}</option>
      {sources.map(s=><option key={s.id} value={s.id}>{s.bindings[0].name}</option>)}
    </select>
    {links.filter(b=>stale([b],systems)).map(link=><div className="dm-alert" key={link.sourceId}>
      {link.name} v{link.revision} 已更新，请移除旧版后重新选择。
      <button className="dm-link" onClick={()=>update(links.filter(b=>b!==link))}>移除旧版</button>
    </div>)}
    <input type="search" aria-label="搜索外部字段" placeholder="搜索系统、字段或语义" value={query} onChange={e=>search(e.target.value)}/>
    {!choices.length&&<p>{term?'未找到匹配字段':'请先在数据源管理中配置'+target+'字段'}</p>}
    {choices.map(({s,b,fields})=>{
      const current=links.find(l=>l.sourceId===s.id)
      const picked=current?.fields.map(f=>f.key)??[]
      const obsolete=current&&current.revision!==s.revision
      return <div key={s.id} className="ds-pick">
        <div><b>{b.name}</b><span>{b.month} · v{s.revision}</span></div>
        {fields.map(f=>{
          let available=true
          try{project(s,target,subjects,[f.key])}catch{available=false}
          const active=picked.includes(f.key)&&!obsolete
          return <label className="dm-fact" key={f.key}>
            <input type="checkbox" aria-label={b.name+' · '+f.label} checked={active} disabled={obsolete||!available} onChange={()=>{
              const next=active?picked.filter(k=>k!==f.key):[...picked,f.key]
              const other=links.filter(l=>l.sourceId!==s.id)
              update(next.length?[...other,project(s,target,subjects,next)]:other)
            }}/>
            <span>{f.label} · {f.unit}<small>{available?f.meaning:'当前范围没有有效值'}</small></span>
          </label>
        })}
      </div>
    })}
  </section>
}

type EditorProps={sources:ManagedSource[];existing?:ManagedSource;newId:string;saveSource:(s:ManagedSource)=>void;close:()=>void}
export function Editor({sources,existing,newId,saveSource,close}:EditorProps){
  const [d,set]=useState<SourceDraft>(()=>existing?sourceDraft(existing):sourcePreset('custom','组织'))
  const [verified,confirm]=useState<ManagedSource>()
  const [error,fail]=useState('')
  function change(patch:Partial<SourceDraft>){
    set(prev=>({...prev,...patch}));confirm(undefined);fail('')
  }
  function changeFields(fields:Field[]){
    change({fields,selected:fields.map(f=>f.key)})
  }
  function check(){
    try{
      const source=buildSource(d,existing?.id??newId,(existing?.revision??0)+1)
      const binding=source.bindings[0]
      if(sources.some(s=>{
        const v=s.bindings[0]
        return s.id!==source.id&&(v.name===binding.name||v.endpoint===binding.endpoint&&v.tool===binding.tool&&v.month===binding.month)
      }))throw new Error('系统名称或工具与月份重复，请编辑已有系统。')
      confirm(source);fail('')
    }catch(e){fail(e instanceof Error?e.message:'校验未完成，请核对配置。');confirm(undefined)}
  }
  const sample=sourcePreset(d.kind,d.audience)
  const request=requestFor(d,d.key==='org_code'?'group':'staff-mu')
  return <section className="mc-links"><Dialog title={existing?'编辑 MCP 系统':'新增 MCP 系统'} close={close}>
    <div className="mc-editor">
      {!existing&&<div className="mc-picker" role="group" aria-label="选择系统">{kinds.map(k=>
        <button key={k} aria-pressed={d.kind===k} onClick={()=>{if(k!==d.kind)change(sourcePreset(k,d.audience))}}>
          {systems[k]}</button>)}</div>}
      <div className="mc-grid">
        <label>系统名称<input value={d.name} maxLength={32} placeholder="例如 采购系统" onChange={e=>change({name:e.target.value})}/></label>
        <label>统计月份<input type="month" value={d.month} onChange={e=>change({month:e.target.value})}/></label>
        <label className="mc-wide">MCP 服务地址<input type="url" value={d.endpoint} autoComplete="off" placeholder="https://service.example/mcp" onChange={e=>change({endpoint:e.target.value})}/></label>
        <label>只读工具<input value={d.tool} autoComplete="off" placeholder="get_summary" onChange={e=>change({tool:e.target.value})}/></label>
        <label>适用对象<select value={d.audience} onChange={e=>{
          const audience=e.target.value as Audience
          const next=sourcePreset(d.kind,audience)
          change({audience,key:next.key,response:d.response===sample.response?next.response:d.response})
        }}><option>组织与员工</option><option>组织</option><option>员工</option></select></label>
        <span className="mc-wide ds-muted">关联字段　{d.audience!=='员工'&&'组织编码 org_code　'}{d.audience!=='组织'&&'员工编号 employee_no　'}统计月 month</span>
      </div>
      <div className="dm-head"><h3>可用字段</h3>
        {d.kind==='custom'?<button className="dm-link" disabled={d.fields.length>=6} onClick={()=>changeFields([...d.fields,{key:'',label:'',unit:''}])}>添加字段</button>:
          <span>已选 {d.selected.length} 项</span>}</div>
      {d.kind==='custom'?d.fields.map((field,i)=><div key={i} className="mc-custom">
        {(['key','label','unit'] as const).map((attr,j)=>{
          const title=['字段标识','字段名称','单位'][j]
          return <input key={attr} aria-label={title+(i+1)} placeholder={title} value={field[attr]} onChange={e=>
            changeFields(d.fields.map((f,n)=>n===i?{...f,[attr]:e.target.value}:f))}/>
        })}
        <button className="dm-link" aria-label={'移除字段'+(i+1)} disabled={d.fields.length===1} onClick={()=>changeFields(d.fields.filter((_,n)=>n!==i))}>移除</button>
      </div>):<div className="mc-grid">{d.fields.map(f=><label className="dm-fact" key={f.key}>
        <input type="checkbox" aria-label={f.label} checked={d.selected.includes(f.key)} onChange={e=>change({selected:e.target.checked?[...d.selected,f.key]:d.selected.filter(k=>k!==f.key)})}/>
        <span>{f.label} · {f.unit}<code>{f.key}</code></span>
      </label>)}</div>}
      {d.fields.map((f,i)=>d.selected.includes(f.key)&&<label key={i} className="ds-meaning">
        {f.label||'字段 '+(i+1)} · 业务语义
        <input aria-label={'业务语义'+(i+1)} value={f.meaning??''} maxLength={100} placeholder="填入统计口径与业务用途"
          onChange={e=>change({fields:d.fields.map((field,n)=>i===n?{...field,meaning:e.target.value}:field)})}/>
      </label>)}
      <details className="mc-json" open={d.kind==='custom'||undefined}>
        <summary>查看工具请求与返回样例</summary>
        <pre>{JSON.stringify(request,null,2)}</pre>
        <div className="dm-head"><b>工具返回 JSON</b><button className="dm-link" onClick={()=>change({response:exampleFor(d)})}>按字段生成样例</button></div>
        <textarea aria-label="工具返回 JSON" spellCheck={false} value={d.response} onChange={e=>change({response:e.target.value})}/>
      </details>
      <div className="mc-foot">
      {error&&<div className="dm-alert" role="alert">{error}</div>}
      {verified&&<div className="mc-report" role="status">
        <b>本地校验通过 · {verified.bindings[0].fields.length} 个字段</b>
        {verified.bindings.map(b=><div key={b.key}><span>{b.key==='org_code'?'组织':'员工'} · {b.month}</span>
          <span>匹配 {b.rows.filter(r=>r.values.some(v=>v!==null)).length} 个对象</span></div>)}
      </div>}
        <span>仅校验本地返回内容，不发起网络请求</span>
        <button className="tg-secondary" onClick={close}>取消</button>
        <button className={verified?'tg-secondary':'tg-primary'} onClick={check}>校验字段</button>
        <button className="tg-primary" onClick={()=>verified&&saveSource(verified)} disabled={!verified}>保存系统</button>
      </div>
    </div>
  </Dialog></section>
}
