import {meaningOf} from './SourceBrowser'
import type {Directory} from './tag-mcp'
import {McpFields,McpSummary,stale} from './McpConfig'
import {themeOf,dimensions,dimensionOf} from './portrait-tags'
import {derive,sourceStage,sourceOptions,supportsCondition,conditionError,conditionText,type Condition} from './tag-condition'
import {useRef,useState} from 'react'
import {colorAdvice,pickSamples,preflight,reviewAdvice} from './demo-assistant'
import {Brand,Mark,MeaningBadge} from './DemoArt'
import {Dialog} from './TagViews'
import {degreeOptions, isOrg, meanings, scenario, topics, type Degree, type Topic, type Story} from './demo-catalog'
import {blockers,displayRule,flow,fork,newPlan,promptFor,recipeOf,refreshModes,sameTag,scopeRows,signalError,signalFor,signalRule,withSignal,weekDays,type Plan} from './demo-rules'

export type Draft={preferred?:string;plan:Plan; fresh:boolean}
type Props={directory:Directory;gallery:boolean;draft:Draft; plans:Plan[]; cancel:()=>void; save:(d:Draft)=>void; publish:(p:Plan,immediate?:boolean)=>void}
const steps=['标签定义','规则配置','验证与复核','发布与运行']

const descriptions=['业务场景与取值','选择字段与提示词','样本验证与人工复核','刷新方式与生成任务']

export function DemoWizard({directory,draft,plans,gallery,cancel,save,publish}:Props){
  const [p,set]=useState(draft.plan)
  const [external,switchFields]=useState(!!draft.preferred||!!draft.plan.mcp?.length)
  const [step,go]=useState(0)
  const [leaving,leave]=useState(false)
  const [sample,inspect]=useState<Story>()
  const [replacing,replace]=useState(false)
  const [suggesting,suggest]=useState(false)
  const [sampling,sampleWithAI]=useState(false)
  const [tested,test]=useState(false)
  const [reviewed,approve]=useState<string[]>([])
  const [error,fail]=useState('')
  const wizard=useRef<HTMLDivElement>(null)
  const recipe=recipeOf(p),stage=flow(p)[p.focus],name=p.names[p.focus]
  const signal=p.signals[p.focus]
  const condition=p.condition
  const sources=plans.filter(supportsCondition)
  const liveSource=condition&&sources.find(v=>sameTag(v,condition.base))
  const templates=plans.filter(v=>v.id===v.topic&&themeOf(v.topic)===themeOf(p.topic))
  const unit=condition&&sourceStage(condition.base).unit
  const sourceId=(v:Plan)=>v.id+'-'+v.focus
  const published=[p,...plans.filter(v=>!sameTag(p,v))]
  const issue=blockers(p,published)
  const samples=scopeRows(p)
  const [selected,select]=useState(samples.map(r=>r.subject))
  const subset=samples.filter(row=>selected.includes(row.subject))
  const recommendation=colorAdvice(p)
  const missing=stage.fields.filter(f=>!p.inputs.includes(f))
  const issues=preflight(p,reviewed.length,subset.length)
  const change=(patch:Partial<Plan>)=>{
    const next={...p,...patch}
    if(p.topic!==next.topic||p.focus!==next.focus||p.scope!==next.scope){
      next.mcp=undefined
      if(p.prompt===promptFor(p))next.prompt=''
    }
    // Preserve authored prompts when applying new filters to the same rule.
    if(p.prompt&&patch.prompt===''&&next.topic===p.topic&&p.focus===next.focus&&
      (patch.names||patch.inputs||patch.degree||patch.purpose||patch.condition||patch.mcp)){
      next.prompt=p.prompt===promptFor(p)?promptFor(next):p.prompt
    }
    if(p.scope!==next.scope||p.topic!==next.topic||p.focus!==next.focus||p.condition?.base!==next.condition?.base)select(scopeRows(next).map(r=>r.subject))
    set(next);test(false);approve([]);fail('')
  }
  function generate(){
    if(p.prompt.trim()&&p.prompt!==promptFor(p)){replace(true);return}
    change({prompt:promptFor(p)})
  }
  const rename=(name:string)=>change({names:p.names.map((s,i)=>p.focus===i?name:s),prompt:''})
  function pick(topic:Topic,i:number){
    const base=plans.find(v=>v.id===topic&&v.focus===i)??newPlan(topic,i)
    const next=fork(base,i,p.id)
    const original=plans.find(v=>v.id===p.topic&&v.focus===p.focus)
    if(name!==original?.names[p.focus]+'（新建）')next.names[i]=name
    change({...next,condition:undefined})
  }
  function chooseSource(source:Plan){
    const label=name.endsWith('（新建）')?'':name
    const next=derive(source,p.id,label)
    if(condition&&sameTag(source,condition.base)){
      next.condition={...condition,base:source}
      next.signals[next.focus]=signal
      if(p.scope==='全部对象'||scopeRows(next).some(row=>row.subject===p.scope))next.scope=p.scope
    }
    change({...next,version:p.version,frequency:p.frequency,cycle:p.cycle,day:p.day,time:p.time})
  }
  function setCondition(patch:Partial<Condition>){
    if(condition)change({condition:{...condition,...patch},prompt:''})
  }
  const verified=tested&&subset.length>0&&reviewed.length===subset.length
  function validate(){
    if(!name.trim())return '请填写标签名称。'
    if(plans.some(other=>!sameTag(p,other)&&other.names[other.focus]===name.trim())||
      p.names.some((v,i)=>i!==p.focus&&v===name.trim()))return '该名称已使用，请换一个标签名称。'
    return conditionError(p)||signalError(p)||issue||(!samples.length?'没有适用的验证对象，请更换引用标签。':'')
  }
  const normalized=()=>({...p,names:p.names.map(n=>n.trim()),prompt:p.prompt.trim()||promptFor(p)})
  function next(immediate=false){
    const issue=validate()
    if(issue){fail(issue);return}
    if(step>=1&&stale(p.mcp??[],directory.systems)){
      switchFields(true)
      fail('外部字段已更新，请移除旧版后重新选择。');return
    }
    if(step===1&&stage.fields.some(f=>!p.inputs.includes(f))){
      switchFields(false);fail('该规则还需要以下字段　'+stage.fields.filter(f=>!p.inputs.includes(f)).join('、'));return
    }
    if(step===2&&!verified){fail('请先运行验证并复核所有选中对象。');return}
    fail('')
    if(step===3&&p.frequency==='定时'&&!p.time){fail('请选择执行时间。');return}
    if(step===3&&!verified){fail('请返回验证并复核样本。');return}
    if(step===3)publish(normalized(),immediate)
    else {go(step+1);wizard.current?.closest('main')?.scrollTo({top:0})}
  }
  return <div className="dm-wizard" ref={wizard}>
    <div className="dm-head da-breadcrumb"><button className="tg-secondary" aria-label={gallery?'← 标签总览':'← 标签管理'} onClick={()=>p===draft.plan?cancel():leave(true)}><Mark name="back"/>{gallery?'标签总览':'标签管理'}</button><Mark name="right"/>
      <h2>{draft.fresh?'新建标签':'编辑标签'}</h2><span>v{p.version} · 草稿</span></div>
    <div className="dm-steps">{steps.map((s,i)=><button key={s} disabled={i>step} aria-current={i===step?'step':undefined}
      data-done={i<step} onClick={()=>{go(i);fail('')}}><b>{i<step?<Mark name="check" size={21}/>:i+1}</b><span>{s}<small>{descriptions[i]}</small></span></button>)}</div>
    <div className="dm-card dm-form" data-stage={step} key={step}>
      {step===0&&<>
        <div className="dm-head"><h3>基本信息</h3>
          <button className="tg-secondary da-ai" onClick={()=>suggest(true)}><Brand size={20}/>智询推荐标色</button>
        </div>
        {draft.fresh&&<div className="ga-modes" role="group" aria-label="制作方式">
          <button aria-pressed={!!condition} disabled={!sources.length} onClick={()=>{
            if(!condition)chooseSource(sources.find(v=>v.id===p.topic&&v.focus===p.focus)??sources[0])
          }}>引用标签判定</button>
          <button aria-pressed={!condition} onClick={()=>{if(condition)pick(p.topic,condition.base.focus)}}>使用规则模板</button>
        </div>}
        {liveSource&&issue.startsWith('引用标签已更新')&&<p className="ga-input">{issue} <button className="dm-link" onClick={()=>chooseSource(liveSource)}>更新引用版本</button></p>}
        <div className="dm-cols">
          {condition?<><label>引用标签<select aria-label="引用标签" disabled={!draft.fresh} value={liveSource?sourceId(condition.base):""}
            onChange={e=>{const base=sources.find(v=>sourceId(v)===e.target.value);if(base)chooseSource(base)}}>
            {!liveSource&&<option value="" disabled>{condition.base.names[condition.base.focus]} · 不可用</option>}
            {dimensions.map(t=><optgroup key={t} label={t}>
              {sources.filter(v=>dimensionOf(v)===t).map(v=><option key={sourceId(v)} value={sourceId(v)}>{v.names[v.focus]} · {sourceStage(v).target}</option>)}
            </optgroup>)}
          </select></label>
          <label>所属维度<input readOnly value={dimensionOf(p)+' · '+stage.target+'标签'}/></label></>:<>
          <label>业务主题<select value={themeOf(p.topic)} disabled={!draft.fresh} onChange={e=>pick(e.target.value as Topic,0)}>
            {topics.map(t=><option value={t} key={t}>{scenario(t).topic}</option>)}</select></label>
          <label>规则模板<select value={p.topic+'-'+p.focus} disabled={!draft.fresh} onChange={e=>{
            const next=templates.find(v=>sourceId(v)===e.target.value)
            if(next)pick(next.topic,next.focus)
          }}>
            {templates.map(v=><option key={sourceId(v)} value={sourceId(v)}>{v.names[v.focus]} · {sourceStage(v).target}</option>)} </select></label>
          </>}
          <label>标签名称<input placeholder="填写新标签名称" value={name} maxLength={36} onChange={e=>rename(e.target.value)}/></label>
          <label>运行范围<select value={p.scope} onChange={e=>change({scope:e.target.value})}>
            {(!condition||condition.base.scope==='全部对象')&&<option>全部对象</option>}{recipe.stories.filter(r=>stage.target==='员工'||isOrg(r.subject)).map(r=><option key={r.subject}>{r.subject}</option>)}</select></label>
        </div>
        {!!p.mcp?.length&&<p>切换规则或运行范围后，请在下一步重新选择外部字段。</p>}
        {condition&&<div className="ga-rule">
          <b>命中条件</b><span>{condition.base.names[condition.base.focus]}</span>
          {unit?<><select aria-label="判定方式" value={condition.op} onChange={e=>setCondition({op:e.target.value as Condition['op']})}>
            <option value="≥">大于等于</option><option value="≤">小于等于</option><option value="=">等于</option>
          </select>
          <input type="number" min="0" max={unit==='%'?100:undefined} step={unit==='%'?'any':1} aria-label="判定阈值"
            value={condition.value} onChange={e=>setCondition({value:e.target.value})}/><span>{unit}</span></>:
            <><span>等于</span><select aria-label="判定取值" value={condition.value} onChange={e=>setCondition({value:e.target.value})}>
              {sourceOptions(condition.base).map(value=><option key={value}>{value}</option>)}</select></>}
          {!conditionError(p)&&<span className="ga-estimate" aria-live="polite">预计命中 {samples.filter(s=>s.values[p.focus]==='命中').length} / {samples.length} 个对象</span>}
        </div>}
        <div className="da-signal-config">
          <div className="da-palette" role="radiogroup" aria-label="业务含义">
            <span>业务含义</span>
            {meanings.map(kind=><label key={kind} data-tone={kind}>
              <input type="radio" name="tag-meaning" checked={signal.kind===kind}
                onChange={()=>change(withSignal(p,{kind}))}/><MeaningBadge kind={kind}/>
            </label>)}
          </div>
          {signal.kind!=='事实'&&stage.unit?<div className="da-threshold">
            <span>触发条件</span>
            <select aria-label="比较方式" value={signal.op} onChange={e=>change(withSignal(p,{op:e.target.value==='≥'?'≥':'≤'}))}>
              <option value="≥">大于等于</option><option value="≤">小于等于</option>
            </select>
            <input aria-label="触发阈值" type="number" min="0" max={stage.unit==='%'?100:undefined}
              step={stage.unit==='%'?'any':1} value={signal.limit}
              onChange={e=>change(withSignal(p,{limit:e.target.value}))}/>
            <span>{stage.unit}</span>
          </div>:<span>{signalRule(p)}</span>}
        </div>
        <div className="dm-note da-template"><b><Mark name="tag"/>{stage.target}标签　·　{stage.method}</b><p>{recipe.question}</p>
          <p>{condition?'引用 '+condition.base.names[condition.base.focus]+' · v'+condition.base.version:'关联洞察　'+recipe.title}　／　{recipe.period}</p></div>
        <h3>生成顺序</h3>
        <div className="dm-path">{p.names.map((n,i)=><span data-hot={i===p.focus} data-parallel={i>0&&!recipe.stages[i].refs.length} key={i}>{n||'新标签'}</span>)}<span>洞察结论</span></div>

      </>}
      {step===1&&<div className="dm-config">
        <div className="dm-card">
          <div className="ds-switch" role="group" aria-label="字段来源">
            <button aria-pressed={!external} onClick={()=>switchFields(false)}>业务字段 · {p.inputs.length}</button>
            <button aria-pressed={external} onClick={()=>switchFields(true)} aria-label="外部系统">外部系统 · {p.mcp?.reduce((n,b)=>n+b.fields.length,0)??0}</button>
          </div>
          {!external&&<>
          {condition&&<><h3>引用标签</h3><p className="ga-input">{condition.base.names[condition.base.focus]} · v{condition.base.version}</p>
            <p>{displayRule(condition.base,condition.base.focus)}</p></>}
          <div className="dm-head"><h3>引用字段</h3>
          {missing.length>0&&<button className="tg-secondary da-ai" onClick={()=>change({inputs:stage.fields,prompt:''})}><Brand size={20}/>智询补齐字段</button>}</div><p className="da-origin"><Mark name="source"/>{stage.source}</p>
          {stage.fields.map(f=><label className="dm-fact" key={f}><input type="checkbox" aria-label={f} checked={p.inputs.includes(f)}
            onChange={()=>change({inputs:p.inputs.includes(f)?p.inputs.filter(v=>v!==f):[...p.inputs,f],prompt:''})}/><span>{f}<small>{meaningOf(directory,stage.source,f)}</small></span></label>)}
          </>}
          {external&&<McpFields systems={directory.systems} preferred={draft.preferred} target={stage.target} subjects={samples.filter(row=>isOrg(row.subject)===(stage.target==='组织')).map(r=>r.subject)}
            links={p.mcp??[]} update={mcp=>change({mcp,prompt:''})}/>}
          {!condition&&<><h3 className="da-divider-top">引用标签</h3>
          {stage.refs.length?stage.refs.map(i=><div key={i} className="dm-fact"><b>↳</b>{p.names[i]}</div>):<p>由源字段直接生成</p>}</>}
        </div>
        <div className="dm-card"><div className="dm-head"><h3>{name}</h3><span className="da-object">{stage.method}</span></div>
          <div className="da-fields"><span>已选字段</span>{p.inputs.map(f=><span key={f}>{f}</span>)}</div>
          {p.topic==='education'&&p.focus===0&&<label>学历范围<select value={p.degree} onChange={e=>change({degree:e.target.value as Degree,prompt:''})}>
            {degreeOptions.map(s=><option key={s}>{s}</option>)}</select></label>}
          <div className="dm-note">{displayRule(p,p.focus)}</div>
          <McpSummary links={p.mcp}/>
          {condition&&<div className="ga-preview">{samples.map(row=><div key={row.subject}>
            <span>{row.subject}</span><b>{row.values[p.focus-1]}</b><span>{row.values[p.focus]}</span>
          </div>)}</div>}
          <div className="dm-head da-divider-top"><h3>AI 洞察提示词</h3><button className="tg-secondary da-ai" aria-label="按规则起草" disabled={!!missing.length} onClick={generate}><Brand size={20}/>智询按规则起草</button></div>
          <label>输出内容<select value={p.purpose} onChange={e=>change({purpose:e.target.value as Plan['purpose'],prompt:''})}>
            <option>情况与建议</option><option>只看事实</option></select></label>
          <textarea aria-label="洞察提示词" value={p.prompt} placeholder="填写洞察提示词" rows={5} maxLength={1200} onChange={e=>change({prompt:e.target.value})}/>

        </div>
      </div>}
      {step===2&&<>
        <div className="dm-head"><h3>选择验证对象</h3><span>已选 {subset.length} 项</span>
          <div className="da-creation">
          <button className="tg-secondary da-ai" onClick={()=>sampleWithAI(true)}><Brand size={20}/>智询选样</button>
          <button className="tg-primary" disabled={!subset.length} onClick={()=>{test(true);approve([]);fail('')}}>{tested?'重新验证':'运行验证'}</button></div></div>
        <div className="dm-list">{samples.map(s=><label key={s.subject}><input type="checkbox" checked={selected.includes(s.subject)} onChange={()=>{
          select(selected.includes(s.subject)?selected.filter(v=>v!==s.subject):[...selected,s.subject]);approve([]);test(false);fail('')
        }}/><i><Mark name={isOrg(s.subject)?'org':'person'}/></i>{s.subject}</label>)}</div>
        <div className="dm-head da-divider-top"><h3>验证结果</h3>{tested&&<span>已复核 {reviewed.length} / {subset.length}</span>}</div>
        {tested&&<div className="da-tip"><Brand size={22}/><p><b>智询预审</b>{reviewAdvice(p,subset)}</p></div>}
        {!tested?<div className="da-pending"><Mark name="grid" size={32}/>{subset.length?'运行验证后，在这里核对标签取值和判定依据。':'请至少选择一个验证对象。'}</div>:<div className="dm-table">
          <table><thead><tr><th>验证对象</th><th>标签取值</th><th>判定依据</th><th>人工复核</th></tr></thead><tbody>
          {subset.map(row=><tr className="dm-review" key={row.subject}>
            <td><button className="dm-link" aria-label={'查看'+row.subject+'验证依据'} onClick={()=>inspect(row)}>{row.subject}<Mark name="right" size={13}/></button></td><td><strong>{row.values[p.focus]}</strong><MeaningBadge kind={signalFor(p,row,p.focus)}/></td><td>{row.evidence[p.focus]}</td>
            <td><button className="tg-secondary" aria-pressed={reviewed.includes(row.subject)} onClick={()=>{
              approve(reviewed.includes(row.subject)?reviewed.filter(v=>v!==row.subject):[...reviewed,row.subject]);fail('')
            }}>{reviewed.includes(row.subject)?'已通过':'复核通过'}</button></td>
          </tr>)}</tbody></table></div>}
      </>}
      {step===3&&<>
        <h3>确认任务配置</h3>
        {condition&&<div className="ga-input">{conditionText(condition)}　·　{recipe.topic}　·　{stage.target}标签</div>}
        <div className="dm-note"><b>{name}　v{p.version}</b><div className="da-tone-detail"><MeaningBadge kind={signal.kind}/>{signalRule(p)}</div><p>{recipe.period}　·　{p.scope}　·　已复核 {reviewed.length} 项</p>
          </div>
        <McpSummary links={p.mcp}/>
        <div className="dm-refresh" role="group" aria-label="刷新方式">
          <span>刷新方式</span>
          {refreshModes.map(mode=><label key={mode}>
            <input type="radio" name="refresh-mode" checked={p.frequency===mode} onChange={()=>{fail('');set({...p,frequency:mode})}}/>
            {mode}
          </label>)}
        </div>
        {p.frequency==='定时'&&<div className="dm-schedule">
          <label>执行周期<select value={p.cycle} onChange={e=>set({...p,cycle:e.target.value as Plan['cycle'],day:1})}>
            <option>每日</option><option>每周</option><option>每月</option></select></label>
          {p.cycle!=='每日'&&<label>执行日<select aria-label="执行日" value={p.day} onChange={e=>set({...p,day:Number(e.target.value)})}>
            {(p.cycle==='每周'?weekDays:Array.from({length:31},(_,i)=>(i+1)+' 日')).map((s,i)=><option key={s} value={i+1}>{s}</option>)}</select></label>}
          <label>执行时间<input type="time" required value={p.time} onChange={e=>{set({...p,time:e.target.value});fail('')}}/></label>
        </div>}
        <div className="da-tip"><Brand size={22}/><p><b>智询发布检查</b>
          {issues.length?issues.join('。'):stage.fields.length+' 个字段已齐备，'+reviewed.length+' 个样本已复核，'+(p.frequency==='手动'?'发布后手动启动。':'已配置'+p.cycle+'刷新。')}</p></div>
        <h3>生成顺序</h3><div className="dm-path">{p.names.map((n,i)=><span key={i} data-hot={p.focus===i} data-parallel={i>0&&!recipe.stages[i].refs.length}>{n}</span>)}<span>{recipe.title}</span></div>
      </>}
    </div>
    <div className="dm-foot"><button className="tg-secondary" onClick={()=>save({plan:p,fresh:draft.fresh})}>保存草稿</button>
      {error&&<div className="dm-alert" role="alert">{error}</div>}
      {step>0&&<button className="tg-secondary" onClick={()=>{go(step-1);fail('')}}>上一步</button>}
      {step===3&&<button className="tg-secondary" onClick={()=>next(false)}>发布并创建任务</button>}
      <button className="tg-primary" onClick={()=>next(step===3)}>{['保存并继续','选择验证对象','继续配置发布','发布并立即运行'][step]}</button></div>
    {suggesting&&<Dialog icon={<Brand size={22}/>} title="智询推荐标色" close={()=>suggest(false)}>
      <div className="da-tip"><p><b>{name}</b>{displayRule(p,p.focus)}</p></div>
      <div className="da-tone-detail"><MeaningBadge kind={recommendation.kind}/>{recommendation.text}</div>
      <div className="dm-row"><button className="tg-secondary" onClick={()=>suggest(false)}>保留当前设置</button>
        <button className="tg-primary" onClick={()=>{
          if(signal.kind!==recommendation.kind)change(withSignal(p,{kind:recommendation.kind}))
          suggest(false)
        }}>采用标色</button></div>
    </Dialog>}
    {sampling&&<Dialog icon={<Brand size={22}/>} title="智询选样" close={()=>sampleWithAI(false)}>
      <div className="da-tip"><p><b>推荐 {pickSamples(p).length} 个样本</b>
        {pickSamples(p).join('、')}</p></div>
      <p>保留范围内的组织汇总，每种员工取值选一人。更换样本后需重新验证。</p>
      <div className="dm-row"><button className="tg-secondary" onClick={()=>sampleWithAI(false)}>取消</button>
        <button className="tg-primary" onClick={()=>{
          const chosen=pickSamples(p)
          if(chosen.length!==subset.length||chosen.some(s=>!selected.includes(s))){
            select(chosen);approve([]);test(false);fail('')
          }
          sampleWithAI(false)
        }}>采用样本</button></div>
    </Dialog>}
    {sample&&<Dialog title={sample.subject+' · 验证依据'} close={()=>inspect(undefined)}>
      <div className="dm-verification">
        <div className="dm-conclusion"><b>{name}　{sample.values[p.focus]}<MeaningBadge kind={signalFor(p,sample,p.focus)}/></b><p>{sample.evidence[p.focus]}</p></div>
        <h4>判断口径</h4><p>{displayRule(p,p.focus)}</p>
        {signal.kind!=='事实'&&<p>{signalRule(p)}时标为{signal.kind}</p>}
        <h4>数据来源</h4><p>{stage.source}　·　{stage.fields.join('、')}</p>
        {stage.refs.length>0&&<><h4>引用标签</h4>{stage.refs.map(i=><p key={i}>{p.names[i]}　{sample.values[i]}<MeaningBadge kind={signalFor(p,sample,i)}/>　{sample.evidence[i]}</p>)}</>}
        <h4 className="da-ai-label"><Brand size={20}/>智询洞察预览</h4><p>{sample.finding}</p>
        {p.purpose==='情况与建议'&&<p>{sample.advice}</p>}
      </div>
    </Dialog>}
    {replacing&&<Dialog title="替换已编辑的提示词？" close={()=>replace(false)}>
      <div className="dm-row"><button className="tg-secondary" onClick={()=>replace(false)}>保留原文</button>
        <button className="tg-primary" onClick={()=>{replace(false);change({prompt:promptFor(p)})}}>确认替换</button></div>
    </Dialog>}
    {leaving&&<Dialog title="保留本次修改？" close={()=>leave(false)}>
      <div className="dm-row"><button className="tg-secondary" onClick={()=>leave(false)}>继续填写</button>
        <button className="tg-secondary" onClick={cancel}>放弃修改</button>
        <button className="tg-primary" onClick={()=>save({plan:p,fresh:draft.fresh})}>保存并返回</button></div>
    </Dialog>}
  </div>
}
