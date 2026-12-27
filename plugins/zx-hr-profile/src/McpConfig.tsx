import {useState} from 'react'
import {Dialog} from './TagViews'
import {Mark} from './DemoArt'
import {bindingText,codeFor,valueText,preset,requestFor,systems,toDraft,validateBinding,
  type Binding,type Field,type McpDraft,type SubjectType,type SystemType} from './tag-mcp'

type Props={target:SubjectType;subjects:string[];links:Binding[];update:(links:Binding[])=>void}
const kinds=Object.keys(systems) as SystemType[]

export function McpSummary({links}:{links?:Binding[]}){
  if(!links?.length)return null
  return <section className="mc-summary"><h4>MCP 引用 · 本地校验</h4>
    {links.map(link=><p key={link.name}>{bindingText(link)}</p>)}
  </section>
}

export function McpConfig(props:Props){
  const {links,update,subjects}=props
  const [edit,open]=useState<number>()
  return <section className="mc-links da-divider-top">
    <div className="dm-head"><h3>MCP 配置</h3>
      <button type="button" className="dm-link" disabled={!subjects.length} onClick={()=>open(links.length)}>
        <Mark name="plus" size={14}/>添加系统</button></div>
    {!links.length?<p>{subjects.length?'引用差旅、财务等系统的字段':'当前范围没有对应对象'}</p>:links.map((link,i)=>
      <div className="mc-link" key={link.name}>
        <div className="dm-head"><b>{link.name}</b>
          <button className="dm-link" aria-label={'编辑'+link.name} onClick={()=>open(i)}>编辑</button>
          <button className="dm-link" aria-label={'移除'+link.name} onClick={()=>update(links.filter((_,j)=>i!==j))}>移除</button>
        </div>
        <span>{link.month} · {link.fields.map(f=>f.label).join('、')}</span>
      </div>)}
    {edit!==undefined&&<Editor {...props} index={edit} close={()=>open(undefined)}/>}
  </section>
}

function Editor({target,subjects,links,update,index,close}:Props&{index:number;close:()=>void}){
  const existing=links[index]
  const [d,set]=useState<McpDraft>(()=>existing?toDraft(existing,target):
    preset(kinds.find(k=>!links.some(v=>v.kind===k))??'custom',target))
  const [verified,confirm]=useState<Binding>()
  const [error,fail]=useState('')
  function change(patch:Partial<McpDraft>){
    set(prev=>({...prev,...patch}));confirm(undefined);fail('')
  }
  function changeFields(fields:Field[]){
    change({fields,selected:fields.map(f=>f.key)})
  }
  function check(){
    try{
      const binding=validateBinding(d,target,subjects)
      if(links.some((v,i)=>i!==index&&(v.name===binding.name||
        v.endpoint===binding.endpoint&&v.tool===binding.tool&&v.month===binding.month))){
        throw new Error('系统名称或工具与月份重复，请编辑已有引用。')
      }
      confirm(binding);fail('')
    }catch(e){fail(e instanceof Error?e.message:'校验未完成，请核对配置。');confirm(undefined)}
  }
  function save(){
    if(!verified)return
    const next=links.slice()
    next[index]=verified
    update(next);close()
  }
  const sample=preset(d.kind,target)
  const request=requestFor(d,codeFor(subjects[0])??'')
  return <Dialog title="MCP 配置" close={close}>
    <div className="mc-editor">
      <div className="mc-picker" role="group" aria-label="选择系统">{kinds.map(k=>
        <button key={k} aria-pressed={d.kind===k} onClick={()=>{if(k!==d.kind)change(preset(k,target))}}>
          {systems[k]}</button>)}</div>
      <div className="mc-grid">
        <label>系统名称<input value={d.name} maxLength={32} placeholder="例如 采购系统" onChange={e=>change({name:e.target.value})}/></label>
        <label>统计月份<input type="month" value={d.month} onChange={e=>change({month:e.target.value})}/></label>
        <label className="mc-wide">MCP 服务地址<input type="url" value={d.endpoint} autoComplete="off" placeholder="https://service.example/mcp" onChange={e=>change({endpoint:e.target.value})}/></label>
        <label>只读工具<input value={d.tool} autoComplete="off" placeholder="get_summary" onChange={e=>change({tool:e.target.value})}/></label>
        <label>关联字段<input readOnly value={(target==='组织'?'组织编码':'员工编号')+' · '+d.key}/></label>
      </div>
      <div className="dm-head"><h3>引用字段</h3>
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
      <details className="mc-json" open={d.kind==='custom'||undefined}>
        <summary>查看工具请求与返回样例</summary>
        <pre>{JSON.stringify(request,null,2)}</pre>
        <div className="dm-head"><b>工具返回 JSON</b><button className="dm-link" onClick={()=>change({response:sample.response,month:sample.month})}>恢复返回样例</button></div>
        <textarea aria-label="工具返回 JSON" spellCheck={false} value={d.response} onChange={e=>change({response:e.target.value})}/>
      </details>
      {error&&<div className="dm-alert" role="alert">{error}</div>}
      {verified&&<div className="mc-report" role="status">
        <b>本地校验通过 · 匹配 {verified.rows.filter(row=>row.values.some(v=>v!==null)).length} / {subjects.length} 个对象</b>
        {subjects.map(subject=><div key={subject}><span>{subject}</span><span>{valueText(verified,subject)}</span></div>)}
      </div>}
      <div className="mc-foot">
        <span>仅校验本地返回内容，不发起网络请求</span>
        <button className="tg-secondary" onClick={close}>取消</button>
        <button className={verified?'tg-secondary':'tg-primary'} onClick={check}>校验字段</button>
        <button className="tg-primary" onClick={save} disabled={!verified}>保存引用</button>
      </div>
    </div>
  </Dialog>
}
