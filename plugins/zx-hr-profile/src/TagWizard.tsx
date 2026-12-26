import { References, TagRules } from './TagRules'
import { useEffect, useRef, useState } from 'react'
import { categories, linked, multiSubject, fields, initial, kinds, methods, ruleSummary, subjects, type Config, type Field,
  type Group, type Kind, type Member, type Result, type Subject, type Tag } from './tag-model'
import { Dialog, Results, type Action } from './TagViews'

export interface Edit { row?:Tag;config:Config;group:string }
type Form={c:Config; change:(v:Partial<Config>)=>void}
const entries=<T extends Record<string,string>>(obj:T)=>Object.entries(obj) as [keyof T & string,string][]
const levels=['博士','硕士','本科','其他']
const toggle=<T,>(list:T[],value:T)=>list.includes(value)?list.filter(x=>x!==value):[...list,value]
const sourceGroups:[string,Field[]][]=[
  ['基础信息',['education','post','tenure']],['考核信息',['reviews']],['工作投入',['hours']],['成果信息',['outputs']]
]
function Definition({c,change,groups,group,choose}:Form & {
  groups:Group[];group:string;choose:(id:string)=>void
}) {
  return <div className="tg-block mgr-definition">
    <h3>基本信息</h3>
    <div className="tg-grid">
      <label>标签名称<input autoFocus placeholder="输入标签名称" maxLength={48} value={c.name} onChange={e=>change({name:e.target.value})}/></label>
      <label>所属分组<select value={group} onChange={e=>choose(e.target.value)}>
        {groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
        <option value="">未分组</option>
      </select></label>
    </div>
    <div className="mgr-subject"><span>适用对象</span><div>
      {entries(subjects).map(([k,label])=><button key={k} aria-pressed={c.subject===k} disabled={k!=='person'&&!multiSubject(c.kind)} onClick={()=>{
        if(k!==c.subject) change({subject:k,option:c.kind==='ratio'?c.option:initial(c.kind).option})
      }}>{label}</button>)}
    </div></div>
    <label>业务口径<textarea rows={3} value={c.description} placeholder="说明业务含义、统计范围和判断条件" maxLength={200}
      onChange={e=>change({description:e.target.value})}/></label>
    <h3>计算与生成</h3>
    <div className="tg-grid">
      <label>标签类型<input readOnly value={categories[c.kind]}/></label>
      <label>规则方式<select value={c.kind} onChange={e=>{
        const kind=e.target.value as Kind
        change({...initial(kind),name:c.name,description:c.description,subject:multiSubject(kind)?c.subject:'person'})
      }}>
        {entries(kinds).filter(([k])=>categories[k]===categories[c.kind]).map(([k,v])=><option key={k} value={k}>{methods[k]} · {v}</option>)}
      </select></label>
    </div>
  </div>
}

function Configure(props:Form & {tags:Tag[]; id?:string; invoke:Action}) {
  const {c,change}=props
  if(['formula','condition','combine','manual'].includes(c.kind))return <TagRules {...props}/>
  const ratio=c.option as number[]
  const levelsSelected=c.option as string[]
  const custom=c.kind==='ai'||c.kind==='insight'
  const selected:Field[]=custom?c.fields:c.kind==='field'?[c.option as Field]:c.kind==='ratio'?['hours']:c.kind==='reviews'?['reviews']:['education']
  function selectField(k:Field) {
    if(c.kind==='field') change({option:k})
    else {
      const token='{{'+fields[k]+'}}'
      const text=c.kind==='ai'?c.text:selected.includes(k)?c.text.split(token).join(''):(c.text+'\n'+token).trim()
      change({fields:toggle(selected,k),text})
    }
  }
  return <div className="tg-columns">
    <div className="tg-block tg-sources">
      <h3>引用字段</h3>
      {sourceGroups.map(([name,group])=>{
        const available=group.filter(f=>custom||(c.kind==='field'?['education','post','tenure'].includes(f):selected.includes(f)))
        if(!available.length) return null
        return <div key={name}><p>{name}</p>{available.map(f=>
          <label key={f}><input type={c.kind==='field'?'radio':'checkbox'} checked={selected.includes(f)}
            disabled={!custom&&c.kind!=='field'} name={c.kind==='field'?'mapping':undefined}
            onChange={()=>selectField(f)}/>{fields[f]}</label>)}</div>
      })}
    </div>
    <div className="tg-block tg-config">
      {c.kind==='ai'&&<References {...props}/>}
      <h3>{c.kind==='ai'?'提取提示词':c.kind==='insight'?'洞察模板':kinds[c.kind]}</h3>
      <div className="tg-chips">{selected.map(f=><span key={f}>{fields[f]}</span>)}</div>
      {c.kind==='education'&&<>
        <p>画像学历分组属于以下任意一项时命中</p>
        <div className="tg-multi">{levels.map(level=><label key={level}>
          <input type="checkbox" checked={levelsSelected.includes(level)} onChange={()=>{
            change({option:toggle(levelsSelected,level)})
          }}/>{level}</label>)}</div>
        <p>使用画像分组，兼含学历与学位信息。未登记时返回“资料不足”。</p>
      </>}
      {c.kind==='reviews'&&<>
        <label>2023—2025 年优秀次数<select value={Number(c.option)} onChange={e=>change({option:Number(e.target.value)})}>
          {[1,2,3].map(n=><option key={n} value={n}>至少 {n} 次</option>)}</select></label>
        <p>每年须有且仅有一条有效考核记录。缺年、重复或空等级单列为资料不足。</p>
      </>}
      {c.kind==='ratio'&&<>
        <div className="tg-grid">
          <label>统计月份<select value={ratio[0]} onChange={e=>change({option:[Number(e.target.value),ratio[1]]})}>
            {Array.from({length:11},(_,i)=><option key={i} value={i+1}>2026 年 {i+1} 月</option>)}</select></label>
          <label>每日标准工时<input type="number" min={1} max={24} step={0.5} value={ratio[1]||''}
            onChange={e=>change({option:[ratio[0],Number(e.target.value)]})}/></label>
        </div>
        <div className="tg-formula">工时合计 ÷（有效工作日合计 × {ratio[1]||'标准工时'} 小时）× 100%</div>
        <p>按基准日在册归属汇总。排除无有效工作日或工时无效的记录，分母为零时单列资料不足。</p>
      </>}
      {c.kind==='field'&&<p>使用在册员工的{fields[c.option as Field]}作为标签值。缺失时返回资料不足。</p>}
      {custom&&<>
        <textarea aria-label={c.kind==='ai'?'提示词':'模板内容'} maxLength={1200} rows={10} value={c.text} onChange={e=>change({text:e.target.value})}/>
        {c.kind==='ai'?<div className="tg-error">当前文件版未接入模型。可保存提示词和引用配置。</div>:
          <p>用双花括号插入已选字段。月度工时取 2026 年 11 月，成果统计年内已采用的记录。</p>}
      </>}
    </div>
  </div>
}

export function TagWizard({tags,edit,busy,units,groups,invoke,error,clear,close}:{
  tags:Tag[];edit:Edit; busy:boolean;units:string[];groups:Group[];invoke:Action;error:string;clear:()=>void;close:()=>void
}) {
  const [row,store]=useState(edit.row)
  const [c,set]=useState(edit.config)
  const [group,choose]=useState(edit.group)
  const [step,go]=useState(0)
  const [message,hint]=useState('')
  const [scope,range]=useState(edit.row?.scope||'')
  const [options,pick]=useState<Member[]>([])
  const [targets,select]=useState<Member[]>([])
  const [query,search]=useState('')
  const [rows,show]=useState<Result[]>([])
  const [approved,pass]=useState<string[]>([])
  const [leave,confirm]=useState(false)
  const body=useRef<HTMLDivElement>(null)
  const limit=linked(c).refs.map(([key])=>tags.find(t=>t.id===key)?.scope).find(Boolean)
  const checked=rows.length>0&&approved.length===rows.length
  const version=(row?.version||0)+1
  const dirty=group!==(row?.group??edit.group)||JSON.stringify(row?.draft??row?.live??edit.config)!==JSON.stringify(c)
  const steps=['标签定义',c.kind==='ai'?'提示词调优':c.kind==='insight'?'模板配置':'规则配置','验证','发布与运行']
  const ref={id:row?.id||'',stamp:row?.stamp||0}
  useEffect(()=>{body.current?.scrollTo(0,0)},[step])
  function reset() {show([]);pass([]);clear();hint('')}
  function change(v:Partial<Config>) {
    if(v.subject&&v.subject!==c.subject) {select([]);pick([]);range('');search('')}
    reset();set(prev=>({...prev,...v}))
  }
  function previous(i:number) {clear();hint('');go(i)}
  async function save() {
    const config={...c,name:c.name.trim()}
    if(!config.name) {hint('请填写标签名称');return}
    if(config.kind==='education'&&!(config.option as string[]).length) {hint('请至少选中一种学历');return}
    if(config.kind==='ratio') {
      const hours=(config.option as number[])[1]
      if(hours<1||hours>24) {hint('每日标准工时应在 1 至 24 之间');return}
    }
    if(row?.group===group&&JSON.stringify(row?.draft)===JSON.stringify(config)) return row
    const work=await invoke('save',{...ref,config,group})
    if(work) {store(work.current);set(config);reset();return work.current}
  }
  async function load(term:string, preset=false) {
    const reply=await invoke('pick',{subject:c.subject,query:term,...limit?{scope:limit}:{}})
    if(!reply) return false
    pick(reply.options)
    if(preset||targets.some(t=>limit&&t.unit!==limit)) select(reply.options.slice(0,3))
    return true
  }
  async function next() {
    hint('');clear()
    if(step<2) {
      const {refs,value}=linked(c)
      if(step===0&&c.name.trim()&&refs.some(([key,v])=>!tags.some(t=>t.id===key&&t.enabled&&t.version===v))){
        go(1);return
      }
      if(step===1) {
        if(c.kind==='combine'&&refs.length<2){hint('请选择至少两个不同的判定标签');return}
        if(['condition','formula'].includes(c.kind)&&(!refs.length||!value.trim())){hint('请选择引用标签并填写比较值或操作数');return}
        if(c.kind==='manual'&&(!(c.option as string[]).length||!c.text.trim())){hint('请选择认定对象并填写依据');return}
      }
      const saved=await save()
      if(!saved)return
      if(step===1) {
        if(c.kind==='ai') {hint('已保存提示词草稿，当前没有可用模型');return}
        if(c.kind==='manual'){
          const reply=await invoke('pick',{subject:c.subject,query:'',keys:(c.option as string[]).map(v=>v.slice(1))})
          if(!reply)return
          pick(reply.options);select(reply.options.slice(0,3))
        } else if(!await load('',!targets.length))return
        search('')
      }
      go(step+1)
    } else if(step===2) {
      if(checked)go(3)
    } else {
      if(!checked)return
      const response=await invoke('publish',{...ref,scope:limit||scope,approved:rows.map(r=>r.key)})
      if(response)close()
    }
  }
  async function validate() {
    reset()
    const reply=await invoke('validate',{...ref,keys:targets.map(r=>r.key)})
    if(reply) {store(reply.current);show(reply.sample)}
  }
  const noun=c.subject==='person'?'员工':subjects[c.subject]
  const addable=options.filter(o=>!targets.some(t=>t.key===o.key))
  return <fieldset className="tg-wizard" disabled={busy}>
    <div className="ae-tools">
      <button className="tg-secondary" onClick={()=>dirty?confirm(true):close()}>← 标签管理</button>
      <h2>{edit.row?'编辑标签':'新建标签'} · {categories[c.kind]}</h2>
      <span className="tg-version">v{version} · 草稿</span>
    </div>
    <div className="tg-steps">{steps.map((title,i)=><button key={i} disabled={i>=step} onClick={()=>previous(i)}
      aria-current={i===step?'step':undefined} className={i<step?'done':''}>
        <span>{i<step?'✓':i+1}</span>{title}</button>)}</div>
    <div className="tg-scroll" ref={body}>
      {step===0&&<Definition c={c} change={change} groups={groups} group={group} choose={choose}/>}
      {step===1&&<Configure tags={tags} id={row?.id} invoke={invoke} c={c} change={change}/>}
      {step===2&&<>
        <div className="tg-block">
          <div className="ae-tools"><h3>① 选择验证{noun}　{targets.length} / 20</h3>
            <div className="tg-picker">
              <input type="search" aria-label="搜索验证对象" placeholder={'搜索'+noun} value={query} maxLength={48}
                onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')void load(query)}}/>
              <button className="tg-secondary" onClick={()=>void load(query)}>搜索</button>
              <select aria-label="添加验证对象" value="" disabled={targets.length>=20} onChange={e=>{
                const item=options.find(t=>t.key===e.target.value)
                if(item){reset();select([...targets,item])}
              }}><option value="">{addable.length?'＋ 添加验证'+noun:'无可添加对象'}</option>
                {addable.map(o=><option key={o.key} value={o.key}>{o.name} · {o.detail}</option>)}</select>
            </div>
          </div>
          <div className="tg-people">{targets.map(t=>
            <div key={t.key}><b>{t.name.slice(0,1)}</b><div><strong>{t.name}</strong><span>{t.detail}</span></div>
              <button aria-label={'移除'+t.name} onClick={()=>{reset();select(targets.filter(v=>v.key!==t.key))}}>×</button>
            </div>)}</div>
          <div className="ae-tools tg-run"><span>{c.name} · {methods[c.kind]} · v{version}</span>
            <button className="tg-primary" disabled={!targets.length} onClick={()=>void validate()}>{rows.length?'重新运行验证':'运行验证'}</button></div>
        </div>
        <div className="tg-block"><h3>② 查看验证结果</h3>
          {rows.length?<Results rows={rows} approved={approved} review={k=>pass(toggle(approved,k))}/>:
            <div className="tg-empty">尚未运行验证</div>}</div>
      </>}
      {step===3&&<div className="tg-block">
        <h3>发布配置</h3>
        <dl>{[['标签名称',c.name],['所属分组',groups.find(g=>g.id===group)?.name||'未分组'],['版本','v'+version],['适用对象',subjects[c.subject]],['生成方式',kinds[c.kind]],
          ['生效规则',ruleSummary(c,tags)],['业务口径',c.description||'未填写'],['验证结果',approved.length+' 项全部复核通过'],['运行方式','发布后立即运行，后续手动刷新']].map(([k,v])=>
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <label>运行范围<select disabled={!!limit} value={limit||scope} onChange={e=>range(e.target.value)}>
          <option value="">{c.subject==='group'?'集团整体':'集团全部'+noun}</option>
          {c.subject!=='group'&&units.map(u=><option key={u}>{u}</option>)}</select></label>
      </div>}
    </div>
    <div className="tg-footer">
      {(error||message)?<span role="alert">{error||message}</span>:busy?<span role="status">正在处理…</span>:null}
      <button className="tg-secondary" onClick={async()=>{if(await save())close()}}>保存草稿</button>
      {step>0&&<button className="tg-secondary" onClick={()=>previous(step-1)}>上一步</button>}
      <button className="tg-primary" disabled={(step>=2&&!checked)||(step===1&&c.kind==='ai')} onClick={()=>void next()}>
        {['保存并继续','保存并继续','继续配置发布','发布并运行'][step]}</button>
    </div>
    {leave&&<Dialog title="离开编辑？" close={()=>confirm(false)}>
      <p>尚未保存的修改将丢失。已经保存的草稿会保留。</p>
      <div className="ae-tools"><button className="tg-secondary" onClick={close}>放弃修改</button>
        <button className="tg-primary" onClick={()=>confirm(false)}>继续编辑</button></div>
    </Dialog>}
  </fieldset>
}
