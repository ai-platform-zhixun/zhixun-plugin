import { useEffect, useState } from 'react'
import { booleanTag, comparisons, compatible, feeds, linked, numeric, operators, pinName, subjects,
  type Config, type LinkRule, type Member, type Pin, type Tag } from './tag-model'
import type { Action } from './TagViews'

type Props={c:Config; change:(v:Partial<Config>)=>void; tags:Tag[]; id?:string; invoke:Action}

export function References({c,change,tags,id,section}:Props & {section:"config"|"sources"}) {
  const rule=linked(c)
  const {refs,op,value}=rule
  const set=(v:Partial<LinkRule>)=>change({option:{...rule,...v}})
  const candidates=tags.filter(t=>t.live&&t.enabled&&compatible(c,t.live)&&!feeds(t,id,tags))
  const selected=candidates.find(t=>t.id===refs[0]?.[0]&&t.version===refs[0][1])?.live
  const invalid=refs.filter(([k,v])=>!candidates.some(t=>t.id===k&&t.version===v))
  const formula=c.kind==='formula'
  const multi=c.kind==='combine'||c.kind==='ai'
  const [term,search]=useState('')
  const remove=(key:string)=>set({refs:refs.filter(([k])=>k!==key)})
  const name=(t:Tag)=>t.live!.name+' · v'+t.version+(t.scope?' · '+t.scope:'')
  const allowed=formula?'数值':c.kind==='combine'?'判定结果':'结构化'
  if(section==="sources")return <div className="rule-links">
    <h3>引用标签{multi?' · 已选 '+refs.length+' / 10':''}</h3>
    {candidates.length>0&&<p>{subjects[c.subject]} · 已发布的{allowed}标签</p>}
    {invalid.map(pin=><div className="tg-error" key={pin[0]}>{pinName(pin,tags)}，请重新选择
      <button onClick={()=>remove(pin[0])}>移除</button></div>)}
    {!candidates.length?<div className="tg-empty">暂无可引用的{allowed}标签</div>:
      multi?<><input type="search" aria-label="搜索引用标签" placeholder="搜索标签名称" value={term} onChange={e=>search(e.target.value)}/>
        <div className="rule-options">{candidates.filter(t=>name(t).includes(term.trim())).map(t=>{
          const checked=refs.some(([k,v])=>k===t.id&&v===t.version)
          return <label key={t.id}><input type="checkbox" checked={checked} disabled={!checked&&refs.length>=10}
            onChange={()=>checked?remove(t.id):set({refs:[...refs.filter(([k])=>k!==t.id),[t.id,t.version] as Pin]})}/>{name(t)}</label>
        })}</div></>:<select aria-label="引用标签" value={selected?refs[0][0]:''} onChange={e=>{
          const t=candidates.find(t=>t.id===e.target.value)
          set({refs:t?[[t.id,t.version]]:[],op:formula?'mul':t&&numeric(t.live!)?'ge':'eq',
            value:t&&booleanTag(t.live!)?'命中':''})
        }}><option value="">请选择标签</option>
        {candidates.map(t=><option key={t.id} value={t.id}>{name(t)}</option>)}</select>}
  </div>
  return <div className="rule-links">
    {!refs.length&&<div className="tg-empty">{c.kind==='combine'?'请从引用标签中选择至少两个判定结果':'请选择要引用的标签'}</div>}
    {c.kind==='combine'&&<label>组合方式<select value={op} onChange={e=>set({op:e.target.value})}>
      <option value="all">全部满足（且）</option><option value="any">任一满足（或）</option></select></label>}
    {!multi&&selected&&<>
      <div className="tg-grid">
        <label>{formula?'运算方式':'比较方式'}<select value={op} onChange={e=>set({op:e.target.value})}>
          {Object.entries(formula?operators:comparisons).filter(([k])=>formula||numeric(selected)||['eq','ne'].includes(k))
            .map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label>{formula?'操作数':'比较值'}{booleanTag(selected)?
          <select value={value} onChange={e=>set({value:e.target.value})}><option>命中</option><option>未命中</option></select>:
          <input maxLength={100} inputMode={numeric(selected)?'decimal':'text'} value={value} onChange={e=>set({value:e.target.value})}/>}</label>
      </div>
      {selected.kind==='ratio'&&<p>按百分数计算，100% 对应数值 100。</p>}
    </>}
    {refs.length>0&&<div className="tg-formula">{refs.map(pin=>pinName(pin,tags)).join(multi?(op==='all'?' 且 ':op==='any'?' 或 ':'、'):'')}
      {!multi&&' '+(formula?operators:comparisons)[op]+' '+value}</div>}
  </div>
}

export function Manual({c,change,invoke}:Props) {
  const keys=c.option as string[]
  const [members,list]=useState<Member[]>([])
  const [choices,show]=useState<Member[]>([])
  const [query,search]=useState('')
  async function find(term:string) {
    const reply=await invoke('pick',{subject:c.subject,query:term})
    if(reply)show(reply.options)
  }
  useEffect(()=>{
    async function init(){
      if(keys.length){
        const result=await invoke('pick',{subject:c.subject,query:'',keys:keys.map(k=>k.slice(1))})
        if(!result)return
        list(result.options)
      }
      await find('')
    }
    void init()
  },[])
  return <div className="rule-links">
    <h3>认定对象 · {keys.length} / 80</h3>
    <div className="tg-picker"><input type="search" aria-label="搜索认定对象" placeholder={'搜索'+subjects[c.subject]}
      value={query} maxLength={48} onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')void find(query)}}/>
      <button className="tg-secondary" onClick={()=>void find(query)}>搜索</button>
      <select value="" aria-label="添加认定对象" disabled={keys.length>=80} onChange={e=>{
        const m=choices.find(o=>o.key===e.target.value)
        if(m){list([...members,m]);change({option:[...keys,'+'+m.key]})}
      }}><option value="">添加认定对象</option>
        {choices.filter(m=>!keys.some(k=>k.slice(1)===m.key)).map(m=><option key={m.key} value={m.key}>{m.name} · {m.detail}</option>)}</select>
    </div>
    {keys.map(k=>{
      const m=members.find(item=>item.key===k.slice(1))
      return <div className="manual-row" key={k.slice(1)}><span>{m?m.name+' · '+m.detail:'对象不可用'}</span>
        <select aria-label="认定结果" value={k[0]} onChange={e=>change({option:keys.map(v=>v===k?e.target.value+k.slice(1):v)})}>
          <option value="+">命中</option><option value="-">未命中</option></select>
        <button className="tg-secondary" onClick={()=>change({option:keys.filter(v=>v!==k)})}>移除</button></div>
    })}
    <label>认定依据<textarea rows={4} maxLength={200} value={c.text} onChange={e=>change({text:e.target.value})}/></label>
    <p>未认定的对象记为资料不足。</p>
  </div>
}
