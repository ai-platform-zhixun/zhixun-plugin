import {useEffect,useState} from 'react'
import {Dialog, type Action} from './TagViews'
import type {EngineData} from './engine'
import {preset, sourceKey} from './field-dictionary'
import type {Binding} from './tag-model'

export type SourceProps={bindings:Binding[];invoke:Action;busy:boolean;error:string;clear:()=>void;create:(b:Binding,ai:boolean|'source')=>void}
type Row={source:string;column:string;kind:string;populated:number;record?:Binding}

function Definition({row,close,invoke,error,busy,clear,saved}:SourceProps & {row:Row;close:()=>void;saved:()=>void}){
  const {source,column,record}=row
  const [label,rename]=useState(record?.label??'')
  const [unit,measure]=useState(record?.unit??'')
  const [note,describe]=useState(record?.note??'')
  return <Dialog title={record?'编辑字段语义':'添加语义'} close={close}>
    <form className="source-form" onSubmit={async e=>{
      e.preventDefault()
      if(!busy&&label.trim()&&await invoke('define',{source,column,label:label.trim(),unit:unit.trim(),note:note.trim(),stamp:record?.stamp??0}))saved()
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

type Source=EngineData['sources'][number]
type Status='all'|'edited'|'empty'|'review'
const matches=(value:string,term:string)=>value.toLowerCase().includes(term.trim().toLowerCase())
const count=(n:number)=>n.toLocaleString('zh-CN')

export function SourceFields(props:SourceProps & {data:EngineData;query:string;resetSearch:()=>void}){
  const {data,bindings,query,clear,create,resetSearch}=props
  const [picked,select]=useState('mart.org_membership')
  const [row,edit]=useState<Row>()
  const [use,choose]=useState<Binding>()
  const [topic,filterTopic]=useState('')
  const [status,filterStatus]=useState<Status>('all')
  const [term,search]=useState('')
  const lookup=new Map(bindings.map(b=>[sourceKey(b),b]))
  const topics=Array.from(new Set(data.sources.map(s=>s.topic)))
  const tables=data.sources.map(source=>{
    const rows=source.fields.map(([column,kind])=>({
      source:source.name,column,kind,record:lookup.get(source.name+'.'+column),
      populated:source.populated[column]
    }))
    return {source,rows}
  })
  const all=tables.flatMap(t=>t.rows)
  const valid=all.filter(r=>r.record?.valid).length
  const empty=all.filter(r=>!r.populated).length
  const changed=all.filter(r=>r.record?.stamp).length
  function include(r:Row){
    switch(status){
      case 'edited':return !!r.record?.stamp
      case 'review':return !r.record?.valid
      case 'empty':return !r.populated
      default:return true
    }
  }
  const tableText=(s:Source)=>[s.topic,s.label,s.name,s.note,s.grain].join(' ')
  const fieldText=(r:Row)=>[r.source+'.'+r.column,r.kind,r.record?.label,r.record?.unit,r.record?.note].join(' ')
  const filtered=tables.filter(t=>!topic||t.source.topic===topic).map(({source,rows})=>{
    const tableHit=matches(tableText(source),query)
    return {source,rows:rows.filter(r=>include(r)&&(tableHit||matches(fieldText(r),query)))}
  }).filter(t=>t.rows.length)
  const selected=filtered.find(t=>t.source.name===picked)??filtered[0]
  const current=selected?.source
  const shown=selected?.rows.filter(r=>matches(fieldText(r),term))??[]
  useEffect(()=>search(''),[current?.name,query,status,topic])
  const local=use&&preset(sourceKey(use))
  function reset(){resetSearch();filterTopic('');filterStatus('all');search('')}
  return <div className="source-browser">
    <div className="source-tree">
      <div className="source-topics">
        <select aria-label="筛选业务主题" value={topic} onChange={e=>filterTopic(e.target.value)}>
          <option value="">全部主题（{data.sources.length}）</option>
          {topics.map(name=><option key={name} value={name}>{name}</option>)}
        </select>
      </div>
      <div className="source-list">{filtered.map(({source:s,rows})=><button key={s.name} aria-label={s.name}
        aria-pressed={current===s} onClick={()=>{select(s.name);search('')}}>
        <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="2" y="3" width="16" height="14" rx="2"/><path d="M2 8h16M8 8v9"/></svg>
        <span>{s.label}<code>{s.name}</code></span><span title="匹配字段数">{rows.length}</span>
      </button>)}</div>
    </div>
    <div className="source-fields">
      <div className="source-stats">
        <span>字段语义 <b>{valid} / {all.length}</b></span>
        <span>表 {data.sources.filter(s=>!s.view).length}　视图 {data.sources.filter(s=>s.view).length}</span>
        <span>本批全空 <b>{empty}</b></span>
        <span>本机修订 <b>{changed}</b></span>
        <select aria-label="筛选语义状态" value={status} onChange={e=>filterStatus(e.target.value as Status)}>
          <option value="all">全部字段</option>
          <option value="empty">本批全空</option>
          <option value="edited">本机修订</option>
          <option value="review">待补充或复核</option>
        </select>
      </div>
      {current?<><div className="source-toolbar">
        <div>
          <h3>{current.label}<code>{current.name}</code></h3>
          <div>{current.view?'视图':'表'}　·　{current.topic}　·　{count(current.rows)} 行　·　{current.fields.length} 个字段</div>
        </div>
        <input aria-label="筛选当前字段" type="search" placeholder="筛选本表字段" value={term} onChange={e=>search(e.target.value)}/>
      </div>
      <div className="source-grain"><b>每行含义</b><span>{current.grain}</span><b>使用口径</b><span>{current.note}</span></div>
      <div className="source-grid" key={current.name+status+query+term}><table aria-label="字段与语义">
        <thead><tr><th>业务名称 / 字段</th><th>语义与单位</th><th>非空行数</th><th>操作</th></tr></thead>
        <tbody>{shown.map(item=>{
          const b=item.record
          return <tr key={item.column}>
            <td><strong>{b?.label??'待补充'}</strong>
              <div><code>{item.column}</code> <span>{item.kind}</span></div>
              {b&&!b.valid?<em>类型变更 · 待复核</em>:b?.stamp?<em>本机修订</em>:null}
            </td>
            <td>{b?.unit&&<span className="source-unit">{b.unit}</span>}{b?.note||'尚未填写口径'}</td>
            <td title={'共 '+count(current.rows)+' 行'}>{item.populated?count(item.populated):<em>本批全空</em>}</td>
            <td>{current.usage==='追溯'?'仅供追溯':<><button onClick={()=>{clear();edit(item)}}>{b?'编辑语义':'添加语义'}</button>
              {b?.valid&&<button onClick={()=>choose(b)}>用于标签</button>}</>}</td></tr>
        })}</tbody></table>
        {!shown.length&&<div className="tg-empty">没有匹配字段 <button onClick={()=>search('')}>清空筛选</button></div>}
      </div></>:<div className="tg-empty">没有符合条件的字段 <button className="tg-link" onClick={reset}>清空筛选</button></div>}
    </div>
    {row&&<Definition {...props} row={row} close={()=>{edit(undefined);clear()}} saved={()=>{
      select(row.source);edit(undefined);resetSearch();search('')
      if(status==='review')filterStatus('all')
    }}/> }
    {use&&<Dialog title="使用字段创建标签" close={()=>choose(undefined)}>
      <div className="source-form">
        <div className="source-pair"><b>{use.label}</b><code>{sourceKey(use)}</code></div>
        <p>{use.note}</p>
        {current?.populated[use.column]===0&&<p role="alert">本批该字段全部为空，不能据此判断业务状态。</p>}
        {use.rule?.ops.length?<button className="tg-primary" onClick={()=>create(use,'source')}>按字段制作标签</button>:
          <p>{use.rule?.reason}</p>}
        {local&&<button className="tg-secondary" onClick={()=>create(use,false)}>使用本地规则 · {local.name}</button>}
        <button className="tg-secondary" onClick={()=>create(use,true)}>使用 AI 提示词</button>
        <p>AI 提取支持配置字段和保存提示词草稿，当前未连接模型。</p>
      </div>
    </Dialog>}
  </div>
}
