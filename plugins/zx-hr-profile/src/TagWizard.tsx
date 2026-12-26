import { DirectoryPicker, FieldRuleEditor } from './FieldRuleEditor'
import { sourceOption } from './tag-model'
import {bound,draftPrompt,fieldPaths,ruleSources,sourceKey} from './field-dictionary'
import type {Binding} from './tag-model'
import { References, Manual } from './TagRules'
import { useEffect, useRef, useState } from 'react'
import { outputTypes, outputKey, outputLabel, pinName, linked, multiSubject, fields, initial, kinds, methods, ruleSummary, subjects, type Config, type Field,
  type Group, type Kind, type Member, type Result, type Subject, type Tag } from './tag-model'
import { Dialog, Results, type Action } from './TagViews'

export interface Edit { row?:Tag;config:Config;group:string }
type Form={c:Config; change:(v:Partial<Config>)=>void}
const entries=<T extends Record<string,string>>(obj:T)=>Object.entries(obj) as [keyof T & string,string][]
const levels=['博士','硕士','本科','其他']
const toggle=<T,>(list:T[],value:T)=>list.includes(value)?list.filter(x=>x!==value):[...list,value]
const sourceGroups:[string,Field[]][]=[
  ['组织归属',['unit','department','orgPath']],['基础信息',['education','post','tenure']],['考核信息',['reviews']],['工作投入',['hours']],['成果信息',['outputs']]
]
const availableKinds=(c:Config)=>entries(kinds).filter(([k])=>
  outputKey(k)===outputKey(c.kind)&&(c.subject==='person'||multiSubject(k)))
function setMethod(c:Config,kind:Kind,subject=c.subject):Config {
  return {...initial(kind),name:c.name,description:c.description,subject}
}
function BindingPicker({bindings:all,c,change}:Form & {bindings:Binding[]}){
  const bindings=all.filter(b=>!b.source.startsWith('ingest.'))
  const [query,search]=useState('')
  const ids=c.bindings??[]
  const [table,select]=useState(()=>bindings.find(b=>ids.includes(b.id))?.source??'')
  const taken=c.fields.map(key=>fieldPaths[key])
  const tables=new Map(bindings.map(b=>[b.source,b.tableName]))
  const term=query.trim().toLowerCase()
  const visible=bindings.filter(b=>term?[b.label,b.tableName,sourceKey(b),b.note].join(' ').toLowerCase().includes(term):
    table?b.source===table:ids.includes(b.id))
  const selected=ids.filter(id=>!visible.some(b=>b.id===id))
  return <div className="binding-picker">
    <h3>语义字段 · 已选 {ids.length} / 20</h3>
    <input type="search" aria-label="搜索语义字段" placeholder="跨表搜索业务名称或字段" value={query} onChange={e=>search(e.target.value)}/>
    <select aria-label="选择字段来源表" value={table} onChange={e=>{select(e.target.value);search('')}}>
      <option value="">已选字段</option>
      {Array.from(tables,([source,name])=><option key={source} value={source}>{name}</option>)}
    </select>
    {!bindings.length?<p>请在数据源管理中为字段添加语义。</p>:!visible.length&&<p>{term?'没有匹配字段':'选择来源表，或在全部字段中搜索。'}</p>}
    <div className="binding-list">{visible.map(b=><label key={b.id} title={b.note}>
      <input type="checkbox" aria-label={b.label} checked={ids.includes(b.id)}
        disabled={!ids.includes(b.id)&&(!b.valid||ids.length>=20||taken.includes(sourceKey(b)))}
        onChange={()=>change({bindings:toggle(ids,b.id)})}/>
      <span>{b.label}{b.unit?'（'+b.unit+'）':''}{!b.valid&&' · 待复核'}<code>{term?b.tableName+' · ':''}{b.column}</code></span>
    </label>)}</div>
    {selected.filter(id=>!bindings.some(b=>b.id===id)).map(id=><button key={id} onClick={()=>change({bindings:toggle(ids,id)})}>移除失效引用</button>)}
  </div>
}
function Definition({bindings,c,change,groups,group,choose}:Form & {
  bindings:Binding[];groups:Group[];group:string;choose:(id:string)=>void
}) {
  const output=outputKey(c.kind)
  const refs=c.kind==='ai'?bound(c,bindings):ruleSources(c,bindings)
  const legacy=output==='insight'
  const range={source:'下一步选择保留取值，或设置命中条件',education:'命中、未命中或资料不足',ratio:'计算值或资料不足',field:'所选字段的原值或资料不足',
    ai:'结构化结论、依据与来源',insight:'按模板输出文本'}
  return <div className="tg-block mgr-definition">
    <h3>基本信息</h3>
    <div className="tg-grid">
      <label>标签名称<input autoFocus placeholder="输入标签名称" maxLength={48} value={c.name} onChange={e=>change({name:e.target.value})}/></label>
      <label>所属分组<select value={group} onChange={e=>choose(e.target.value)}>
        {groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
        <option value="">未分组</option>
      </select></label>
    </div>
    <div className="tg-grid">
      <div className="mgr-subject"><span>适用对象</span><div>
        {entries(subjects).map(([k,label])=><button key={k} aria-pressed={c.subject===k} disabled={legacy&&k!=='person'} onClick={()=>{
          if(k===c.subject)return
          const kind=k==='person'||multiSubject(c.kind)?c.kind:output==='education'?'condition':'ratio'
          if(kind!==c.kind)change(setMethod(c,kind,k))
          else change({subject:k,option:c.kind==='ratio'?c.option:initial(c.kind).option})
        }}>{label}</button>)}
      </div></div>
      <label>输出形式<select value={output} disabled={legacy} onChange={e=>{
        const kind=e.target.value as Kind
        change(setMethod(c,kind==='education'&&c.subject!=='person'?'condition':kind))
      }}>
        {entries(outputTypes).filter(([k])=>legacy?k==='insight':k!=='insight'&&(c.subject==='person'||['source','education','ratio'].includes(k)))
          .map(([k,title])=><option key={k} value={k}>{title}{k==='ai'?'（AI 提示词）':''}</option>)}
      </select></label>
    </div>
    {c.kind==='source' ? <DirectoryPicker {...{bindings,c,change}}/> :
      !legacy && <button type="button" className="tg-link" onClick={()=>change(setMethod(c,'source'))}>从完整字段目录制作</button>}
    {c.kind!=='source'&&(refs.length>0||c.kind==='ai')&&<div className="bound-summary">
      <b>引用字段</b>{refs.map((b,i)=><span key={i}>{b?.valid?b.label+' · '+sourceKey(b):'字段待复核'}</span>)}
      {c.kind==='ai'&&<span>下一步可增减字段与已发布标签，起草提示词。</span>}
    </div>}
    <h3>口径与取值</h3>
    <label>业务口径<textarea rows={3} value={c.description} placeholder="说明业务含义、统计范围和判断条件" maxLength={200}
      onChange={e=>change({description:e.target.value})}/></label>
    <div className="definition-range"><b>结果取值</b><span>{range[output]}</span></div>
  </div>
}

function Configure(props:Form & {bindings:Binding[];tags:Tag[]; id?:string; invoke:Action}) {
  const {c,change,bindings}=props
  const [draft,preview]=useState('')
  if(c.kind==='source')return <FieldRuleEditor {...props}/>
  const ai=c.kind==='ai'
  const refs=ai?bound(c,bindings):ruleSources(c,bindings)
  const label=(f:Field)=>!ai&&refs.find(b=>b&&sourceKey(b)===fieldPaths[f])?.label||fields[f]
  const days=refs.find(b=>b&&sourceKey(b)==='core.work_month.workdays')?.label??'工作日'
  const invalid=refs.some(b=>!b?.valid)
  const paths=refs.flatMap(b=>b?[sourceKey(b)]:[])
  const needsMonth=ai&&/变化|趋势|逐月|环比|同比/.test(c.name+c.description)&&
    (c.fields.includes('hours')||paths.some(p=>p.startsWith('core.work_month.')))&&!paths.includes('core.work_month.month_on')
  const stale=ai&&c.text.startsWith('# 分析目标')&&c.text.includes('# 已选资料')&&c.text!==draftPrompt(c,bindings,props.tags)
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
  const fromTags=['formula','condition','combine'].includes(c.kind)
  const manual=c.kind==='manual'
  const inputs=manual||fromTags?[]:selected
  const pins=linked(c).refs
  const techniques=availableKinds(c)
  const panelTitle=custom?(c.kind==='ai'?'提取提示词':'洞察模板'):'规则配置'
  return <div className="tg-columns" data-prompt={custom}>
    <div className="tg-block tg-sources">
      {manual?<><h3>认定范围</h3><p>{subjects[c.subject]} · 已选择 {(c.option as string[]).length} 项</p></>:!fromTags&&<>
        {ai&&<BindingPicker {...props}/>}
        {(!ai||selected.length>0)&&<h3>{ai?'原有引用':'引用字段'}</h3>}
        {sourceGroups.map(([name,group])=>{
          const available=group.filter(f=>!ai||selected.includes(f)).filter(f=>custom||(c.kind==='field'?['education','post','tenure','unit','department','orgPath'].includes(f):selected.includes(f)))
          if(!available.length) return null
          return <div key={name}><p>{name}</p>{available.map(f=>
            <label key={f}><input aria-label={label(f)} type={c.kind==='field'?'radio':'checkbox'} checked={selected.includes(f)}
              disabled={!custom&&c.kind!=='field'||ai&&refs.some(b=>b&&sourceKey(b)===fieldPaths[f])} name={c.kind==='field'?'mapping':undefined}
              onChange={()=>selectField(f)}/><span>{label(f)}{!custom&&<code className="source-path">{fieldPaths[f]}</code>}</span></label>)}
            {c.kind==='ratio'&&<label><input type="checkbox" disabled checked/><span>{days}<code className="source-path">core.work_month.workdays</code></span></label>}</div>
        })}
      </>}
      {(fromTags||c.kind==='ai')&&<References {...props} section="sources"/>}
    </div>
    <div className="tg-block tg-config">
      <div className="rule-heading"><h3>{panelTitle}</h3>
        {ai&&<button className="tg-secondary" disabled={invalid||!(inputs.length+refs.length+pins.length)}
          onClick={()=>preview(draftPrompt(c,bindings,props.tags))}>根据引用起草</button>}
        {techniques.length>1&&<label>规则方式<select value={c.kind} onChange={e=>change(setMethod(c,e.target.value as Kind))}>
          {techniques.map(([k,v])=><option value={k} key={k}>{v}</option>)}
        </select></label>}
      </div>
      {(custom||inputs.length+pins.length>0)&&<div className="tg-chips"><b>已引用</b>{!inputs.length&&!pins.length&&!refs.length&&<span>未选择字段或标签</span>}{inputs.map(f=><span key={f}>{label(f)}</span>)}
        {c.kind==='ratio'&&<span>{days}</span>}
        {ai&&refs.map((b,i)=><span key={i} title={b?.note}>{b?.valid?b.label:'字段待复核'}</span>)}
        {pins.map(pin=><span key={pin[0]}>{pinName(pin,props.tags)}</span>)}</div>}
      {fromTags&&<References {...props} section="config"/>}
      {manual&&<Manual {...props}/>}
      {c.kind==='education'&&<>
        <p>登记学历分组属于以下任意一项时命中</p>
        <div className="tg-multi">{levels.map(level=><label key={level}>
          <input type="checkbox" checked={levelsSelected.includes(level)} onChange={()=>{
            change({option:toggle(levelsSelected,level)})
          }}/>{level}</label>)}</div>
        <p>按截至基准日已结束的教育经历分组。硕博按学位记录判定，大学或学士计入本科，资料不足时不作判断。</p>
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
        {needsMonth&&<p className="reference-note">分析跨月变化还需要统计月份，请引用月度工时表的 month_on 字段。</p>}
        {stale&&<p className="reference-note">提示词与当前草案有差异，请核对口径与引用。手动编辑的内容已保留。</p>}
        {draft&&<Dialog title="提示词草案" close={()=>preview('')}>
          <p>根据业务口径与引用在本机整理。采用后会替换编辑框中的内容。</p>
          <pre className="prompt-preview">{draft}</pre>
          {draft.length>1200&&<p role="alert">超过 1200 字，请精简字段或业务口径后再起草。</p>}
          <div className="lib-buttons"><button className="tg-secondary" onClick={()=>preview('')}>取消</button>
            <button className="tg-primary" disabled={draft.length>1200} onClick={()=>{change({text:draft});preview('')}}>采用草案</button></div>
        </Dialog>}
        <textarea placeholder={ai?'从左侧勾选字段，点击「根据引用起草」，或在这里直接编写提示词。':undefined} aria-label={c.kind==='ai'?'提示词':'模板内容'} maxLength={1200} rows={10} value={c.text} onChange={e=>change({text:e.target.value})}/>
        {c.kind==='ai'?<div className="rule-model">
          <label>运行模型<select disabled><option>未连接模型</option></select></label>
          <span>当前文件版未接入模型，可保存草稿。</span>
        </div>:
          <p>用双花括号插入已选字段。月度工时取 2026 年 11 月，成果统计年内已采用的记录。</p>}
      </>}
    </div>
  </div>
}

export function TagWizard({bindings,tags,edit,busy,units,groups,invoke,error,clear,close}:{
  bindings:Binding[];tags:Tag[];edit:Edit; busy:boolean;units:string[];groups:Group[];invoke:Action;error:string;clear:()=>void;close:()=>void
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
  const [verified,record]=useState('')
  const [rows,show]=useState<Result[]>([])
  const [approved,pass]=useState<string[]>([])
  const [leave,confirm]=useState(false)
  const [comparison,compare]=useState<number>()
  const prior=row?.history.find(h=>h.version===comparison)
  const compared=prior?.config??row?.live
  const savedForms=useRef(new Map<string,Config>())
  const body=useRef<HTMLDivElement>(null)
  const limit=linked(c).refs.map(([key])=>tags.find(t=>t.id===key)?.scope).find(Boolean)
  const coverage=!(limit||scope)||rows.some(r=>r.unit===(limit||scope))
  const checked=rows.length>0&&approved.length===rows.length
  const version=(row?.version||0)+1
  const dirty=group!==(row?.group??edit.group)||JSON.stringify(row?.draft??row?.live??edit.config)!==JSON.stringify(c)
  const steps=[['标签定义','名称、口径与取值'],[c.kind==='ai'?'提示词调优':'规则配置',c.kind==='ai'?'字段、规则与模型':'取值、条件与范围'],['验证','小范围测试与复核'],['运行','正式运行范围']]
  const ref={id:row?.id||'',stamp:row?.stamp||0}
  useEffect(()=>{body.current?.scrollTo(0,0)},[step])
  function reset() {show([]);pass([]);clear();hint('')}
  function change(v:Partial<Config>) {
    if(v.subject&&v.subject!==c.subject) {select([]);pick([]);range('');search('')}
    // Preserve in-progress inputs when exploring a different output or object.
    if((v.kind&&v.kind!==c.kind)||(v.subject&&v.subject!==c.subject)){
      savedForms.current.set(c.subject+'/'+c.kind,c)
      const last=savedForms.current.get((v.subject??c.subject)+'/'+(v.kind??c.kind))
      if(last)v={...last,name:c.name,description:c.description}
    }
    reset();set(prev=>{
      const next={...prev,...v}
      if(next.kind!=='ai')delete next.bindings
      return next
    })
  }
  function previous(i:number) {clear();hint('');go(i)}
  async function save() {
    const config={...c,name:c.name.trim()}
    if(!config.name) {hint('请填写标签名称');return}
    if(config.kind==='source'&&!sourceOption(config).path){hint('请选择用于计算的业务字段');return}
    if(config.kind==='education'&&!(config.option as string[]).length) {hint('请至少选中一种学历');return}
    if(config.kind==='ratio') {
      const hours=(config.option as number[])[1]
      if(hours<1||hours>24) {hint('每日标准工时应在 1 至 24 之间');return}
    }
    if(row?.group===group&&JSON.stringify(row?.draft)===JSON.stringify(config)) return row
    const work=await invoke('save',{...ref,config,group})
    if(work) {store(work.current);set(work.current.draft??config);reset();return work.current}
  }
  async function load(term:string, preset=false) {
    const selectedUnit=limit||scope
    const reply=await invoke('pick',{subject:c.subject,query:term,...selectedUnit?{scope:selectedUnit}:{}})
    if(!reply) return false
    pick(reply.options)
    if(preset||targets.some(t=>limit&&t.unit!==limit)) select(reply.options.slice(0,3))
    return true
  }
  async function next() {
    hint('');clear()
    if(step<2) {
      const {refs,value}=linked(c)
      if(step===0&&c.kind==='ai'&&bound(c,bindings).some(b=>!b?.valid)){go(1);return}
      if(step===0&&c.name.trim()&&refs.some(([key,v])=>!tags.some(t=>t.id===key&&t.enabled&&t.version===v))){
        go(1);return
      }
      if(step===1) {
        if(c.kind==='source'&&sourceOption(c).cmp&&!sourceOption(c).value.trim()){hint('请填写比较值');return}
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
    if(reply) {store(reply.current);show(reply.sample);record(new Date().toLocaleString('zh-CN',{hour12:false}))}
  }
  const noun=c.subject==='person'?'员工':subjects[c.subject]
  const addable=options.filter(o=>!targets.some(t=>t.key===o.key))
  return <fieldset className="tg-wizard" disabled={busy}>
    <div className="ae-tools">
      <button className="tg-secondary" onClick={()=>dirty?confirm(true):close()}>← 标签管理</button>
      <h2>{edit.row?'编辑':'新增'}{noun}标签</h2>{step>0&&<span className="wizard-name">{c.name}</span>}
      <div className="version-tools">
        {row?.live&&<button onClick={()=>compare(row.version)}>查看版本</button>}
        <span className="tg-version">v{version} · 草稿</span>
      </div>
    </div>
    <div className="tg-steps">{steps.map(([title,caption],i)=><button key={i} disabled={i>=step} onClick={()=>previous(i)}
      aria-current={i===step?'step':undefined} className={i<step?'done':''}>
        <span>{i<step?'✓':i+1}</span><div><b>{title}</b><em>{caption}</em></div></button>)}</div>
    <div className="tg-scroll" data-step={step} ref={body}>
      {step===0&&<Definition bindings={bindings} c={c} change={change} groups={groups} group={group} choose={choose}/>}
      {step===1&&<Configure bindings={bindings} tags={tags} id={row?.id} invoke={invoke} c={c} change={change}/>}
      {step===2&&<>
        <div className="tg-block">
          <div className="ae-tools"><h3>① 选择验证{noun}</h3>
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
          <p className="sample-count">已选 {targets.length} / 20 {c.subject==='person'?'人':'项'}</p>
          <div className="tg-people">{targets.map(t=>
            <div key={t.key}><b>{t.name.slice(0,1)}</b><div><strong>{t.name}</strong><span>{t.detail}</span></div>
              <button aria-label={'移除'+t.name} onClick={()=>{reset();select(targets.filter(v=>v.key!==t.key))}}>×</button>
            </div>)}</div>
          <div className="ae-tools tg-run"><span>{c.name} · {methods[c.kind]} · v{version}</span>
            <button className="tg-primary" disabled={!targets.length} onClick={()=>void validate()}>{rows.length?'重新运行验证':'运行验证'}</button></div>
        </div>
        <div className="tg-block"><h3>② 查看验证结果</h3>
          {rows.length>0&&<p className="sample-count">共 {rows.length} 条　已复核 {approved.length} / {rows.length}　{verified}</p>}
          {rows.length?<Results rows={rows} source={kinds[c.kind]} verified={verified} approved={approved} review={k=>pass(toggle(approved,k))}/>:
            <div className="tg-empty">尚未运行验证</div>}</div>
      </>}
      {step===3&&<div className="tg-block tg-publish">
        {!coverage&&<div role="alert" className="tg-error">验证样本没有覆盖所选单位。
          <button type="button" className="tg-link" onClick={async()=>{reset();if(await load('',true))go(2)}}>重新选择验证样本</button>
        </div>}
        <h3>发布配置</h3>
        <dl>{[['标签名称',c.name],['所属分组',groups.find(g=>g.id===group)?.name||'未分组'],['版本','v'+version],['适用对象',subjects[c.subject]],['输出形式',outputLabel(c)],['生成方式',kinds[c.kind]],
          ['生效规则',ruleSummary(c,tags,bindings)],['业务口径',c.description||'未填写'],['验证结果',approved.length+' 项全部复核通过'],['运行方式','发布后立即运行，后续手动刷新']].map(([k,v])=>
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <label>运行范围<select disabled={!!limit} value={limit||scope} onChange={e=>range(e.target.value)}>
          <option value="">{c.subject==='group'?'集团整体':'集团全部'+noun}</option>
          {c.subject!=='group'&&units.map(u=><option key={u}>{u}</option>)}</select></label>
      </div>}
    </div>
    <div className="tg-footer">
      {(error||message)?<span role="alert">{error||message}</span>:busy?<span role="status">正在处理…</span>:null}
      <button className="tg-secondary" onClick={async()=>{if(await save())close()}}>保存草稿</button>
      <button className="tg-secondary" disabled={!step} onClick={()=>previous(step-1)}>上一步</button>
      <button className="tg-primary" disabled={(step===3&&!coverage)||(step>=2&&!checked)||(step===1&&c.kind==='ai')} onClick={()=>void next()}>
        {['保存并继续','保存并继续','继续配置发布','发布并运行'][step]}</button>
    </div>
    {comparison!==undefined&&compared&&row?.live&&<Dialog title="查看版本" close={()=>compare(undefined)}>
      <select aria-label="选择历史版本" value={comparison} onChange={e=>compare(Number(e.target.value))}>
        <option value={row.version}>v{row.version} · {row.enabled?'已发布':'已停用'}</option>
        {row.history.slice().reverse().map(v=><option key={v.version} value={v.version}>v{v.version} · 历史版本</option>)}
      </select>
      <dl>{[['标签名称',compared.name],['适用对象',subjects[compared.subject]],['业务口径',compared.description||'未填写'],
        ['生效规则',ruleSummary(compared,tags)],['运行范围',(prior?.scope??row.scope)||'全部范围']].map(([k,v])=>
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </Dialog>}
    {leave&&<Dialog title="离开编辑？" close={()=>confirm(false)}>
      <p>尚未保存的修改将丢失。已经保存的草稿会保留。</p>
      <div className="ae-tools"><button className="tg-secondary" onClick={close}>放弃修改</button>
        <button className="tg-primary" onClick={()=>confirm(false)}>继续编辑</button></div>
    </Dialog>}
  </fieldset>
}
