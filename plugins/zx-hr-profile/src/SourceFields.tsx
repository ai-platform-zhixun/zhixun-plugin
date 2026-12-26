import {useEffect,useState} from 'react'
import {Dialog, type Action} from './TagViews'
import type {EngineData} from './engine'
import {fieldSuggestion, preset, sourceKey, tableLabel} from './field-dictionary'
import type {Binding} from './tag-model'

export type SourceProps={bindings:Binding[];invoke:Action;busy:boolean;error:string;clear:()=>void;create:(b:Binding,ai:boolean)=>void}
type Row={source:string;column:string;kind:string;record?:Binding}

function Definition({row,close,invoke,error,busy,clear}:SourceProps & {row:Row;close:()=>void}){
  const {source,column,record}=row
  const suggestion=fieldSuggestion(source,column)
  const [label,rename]=useState(record?.label??suggestion[0])
  const [unit,measure]=useState(record?.unit??suggestion[1])
  const [note,describe]=useState(record?.note??suggestion[2])
  return <Dialog title={record?'编辑字段语义':'添加语义'} close={close}>
    <form className="source-form" onSubmit={async e=>{
      e.preventDefault()
      if(!busy&&label.trim()&&await invoke('define',{source,column,label:label.trim(),unit:unit.trim(),note:note.trim(),stamp:record?.stamp??0}))close()
    }}>
      <div className="source-pair"><b>{source}</b><span> / </span><b>{column}</b><code>{row.kind}</code></div>
      <div className="tg-grid">
        <label>业务名称<input autoFocus required maxLength={48} placeholder="例如 月度实际工时" value={label} onChange={e=>{clear();rename(e.target.value)}}/></label>
        <label>计量单位<input maxLength={16} placeholder="可不填" value={unit} onChange={e=>measure(e.target.value)}/></label>
      </div>
      <label>业务口径<textarea rows={4} maxLength={240} placeholder="一条记录代表什么、统计期间、使用限制" value={note} onChange={e=>describe(e.target.value)}/></label>
      {error&&<div role="alert" className="tg-error">{error}</div>}
      <div className="lib-buttons"><button type="button" className="tg-secondary" onClick={close}>取消</button>
        <button className="tg-primary" disabled={busy||!label.trim()}>保存语义</button></div>
    </form>
  </Dialog>
}

export function SourceFields(props:SourceProps & {data:EngineData;query:string}){
  const {data,bindings,query,clear,create}=props
  const [picked,select]=useState('hr_plus.monthly')
  const [row,edit]=useState<Row>()
  const [use,choose]=useState<Binding>()
  const [term,search]=useState('')
  const lookup=new Map(bindings.map(b=>[sourceKey(b),b]))
  const matches=(s:string,t:string)=>s.toLowerCase().includes(t.trim().toLowerCase())
  const filtered=data.sources.filter(s=>matches([s.name,s.note,tableLabel(s.name),...s.fields.flat(),...s.fields.map(([field])=>fieldSuggestion(s.name,field)[0]),
    ...bindings.filter(b=>b.source===s.name).map(b=>b.label)].join(' '),query))
  const current=filtered.find(s=>s.name===picked)??filtered[0]
  useEffect(()=>search(''),[current?.name])
  const rows:Row[]=current?.fields.map(([column,kind])=>({source:current.name,column,kind,record:lookup.get(current.name+'.'+column)}))??[]
  const shown=rows.filter(r=>matches([r.column,r.kind,fieldSuggestion(r.source,r.column)[0],r.record?.label,r.record?.note].join(' '),term))
  const local=use&&preset(sourceKey(use))
  return <div className="source-browser">
    <div className="source-tree">
      <h3>数据表 <span>{filtered.length}</span></h3>
      <div>{filtered.map(s=><button key={s.name} aria-label={s.name} aria-pressed={current===s}
        onClick={()=>{select(s.name);search('')}}>
        <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="2" y="3" width="16" height="14" rx="2"/><path d="M2 8h16M8 8v9"/></svg>
        <span>{tableLabel(s.name)}<code>{s.name}</code></span><span>{s.fields.length}</span>
      </button>)}</div>
    </div>
    {current?<div className="source-fields">
      <div className="source-toolbar">
        <div><h3>{tableLabel(current.name)??current.name}</h3>
          <div>{tableLabel(current.name)&&<code>{current.name}　</code>}{current.rows.toLocaleString('zh-CN')} 行 · {rows.length} 个字段 · 已确认 {rows.filter(r=>r.record?.valid).length} 项</div>
        </div>
        <input aria-label="筛选当前字段" type="search" placeholder="筛选当前表的字段或语义" value={term} onChange={e=>search(e.target.value)}/>
      </div>
      <p>{current.note}</p>
      <div className="source-grid"><table aria-label="字段与语义">
        <thead><tr><th>原始字段</th><th>数据类型</th><th>业务名称</th><th>单位</th><th>操作</th></tr></thead>
        <tbody>{shown.map(item=>{
          const b=item.record
          const suggested=fieldSuggestion(item.source,item.column)[0]
          return <tr key={item.column}>
            <td><code>{item.column}</code></td><td>{item.kind}</td>
            <td>{b?<span title={b.note}>{b.label}{!b.valid&&' · 待复核'}</span>:suggested&&suggested!==item.column?<span className="suggestion">{suggested} · 待确认</span>:'—'}</td><td>{b?.unit||'—'}</td>
            <td><button onClick={()=>{clear();edit(item)}}>{b?'编辑语义':'添加语义'}</button>
              {b?.valid&&<button onClick={()=>choose(b)}>用于标签</button>}</td></tr>
        })}</tbody></table>
        {!shown.length&&<div className="tg-empty">没有匹配字段 <button onClick={()=>search('')}>清空筛选</button></div>}
      </div>
    </div>:<div className="tg-empty">没有匹配的数据表</div>}
    {row&&<Definition {...props} row={row} close={()=>{edit(undefined);clear()}}/>}
    {use&&<Dialog title="使用字段创建标签" close={()=>choose(undefined)}>
      <div className="source-form">
        <div className="source-pair"><b>{use.label}</b><code>{sourceKey(use)}</code></div>
        <p>{use.note}</p>
        {local&&<button className="tg-secondary" onClick={()=>create(use,false)}>使用本地规则 · {local.name}</button>}
        <button className="tg-primary" onClick={()=>create(use,true)}>使用 AI 提示词</button>
        <p>AI 提取支持配置字段和保存提示词草稿，当前未连接模型。</p>
      </div>
    </Dialog>}
  </div>
}
