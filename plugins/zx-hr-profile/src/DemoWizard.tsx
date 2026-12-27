import {useRef,useState} from 'react'
import {Mark} from './DemoArt'
import {degreeOptions, isOrg, scenario, topics, type Degree, type Topic} from './demo-catalog'
import {displayRule,flow,fork,newPlan,promptFor,recipeOf,refreshModes,scopeRows,type Plan} from './demo-rules'

export type Draft={plan:Plan; fresh:boolean}
type Props={draft:Draft; plans:Plan[]; cancel:()=>void; save:(d:Draft)=>void; publish:(p:Plan)=>void}
const steps=['标签定义','规则配置','验证与复核','发布与运行']

const descriptions=['业务场景与取值','引用字段与提示词','样本验证与人工复核','刷新方式与生成任务']

export function DemoWizard({draft,plans,cancel,save,publish}:Props){
  const [p,set]=useState(draft.plan)
  const [step,go]=useState(0)
  const [tested,test]=useState(false)
  const [reviewed,approve]=useState<string[]>([])
  const [error,fail]=useState('')
  const wizard=useRef<HTMLDivElement>(null)
  const recipe=recipeOf(p),stage=flow(p)[p.focus],name=p.names[p.focus]
  const samples=scopeRows(p)
  const [selected,select]=useState(samples.map(r=>r.subject))
  const subset=samples.filter(row=>selected.includes(row.subject))
  const change=(patch:Partial<Plan>)=>{
    const next={...p,...patch}
    if(p.scope!==next.scope||p.topic!==next.topic||p.focus!==next.focus)select(scopeRows(next).map(r=>r.subject))
    set(next);test(false);approve([]);fail('')
  }
  const rename=(name:string)=>change({names:p.names.map((s,i)=>p.focus===i?name:s),prompt:''})
  function pick(topic:Topic,i:number){
    const base=newPlan(topic,i)
    change(fork(base,i,p.id))
  }
  const verified=tested&&subset.length>0&&reviewed.length===subset.length
  function validate(){
    if(!name.trim())return '请填写标签名称。'
    if(plans.some(other=>other.id!==p.id&&other.names.includes(name.trim()))||
      p.names.some((v,i)=>i!==p.focus&&v===name.trim()))return '该名称已使用，请换一个标签名称。'
    return ''
  }
  const normalized=()=>({...p,names:p.names.map(n=>n.trim()),prompt:p.prompt.trim()||promptFor(p)})
  function next(){
    const issue=validate()
    if(issue){fail(issue);return}
    if(step===1&&stage.fields.some(f=>!p.inputs.includes(f))){
      fail('该规则还需要以下字段　'+stage.fields.filter(f=>!p.inputs.includes(f)).join('、'));return
    }
    if(step===2&&!verified){fail('请先运行验证并复核所有选中对象。');return}
    fail('')
    if(step===3)publish(normalized())
    else {go(step+1);wizard.current?.closest('main')?.scrollTo({top:0})}
  }
  return <div className="dm-wizard" ref={wizard}>
    <div className="dm-head da-breadcrumb"><button className="tg-secondary" aria-label="← 标签管理" onClick={cancel}><Mark name="back"/>标签管理</button><Mark name="right"/>
      <h2>{draft.fresh?'新建标签':'编辑标签'}</h2><span>v{p.version} · 草稿</span></div>
    <div className="dm-steps">{steps.map((s,i)=><button key={s} disabled={i>step} aria-current={i===step?'step':undefined}
      data-done={i<step} onClick={()=>{go(i);fail('')}}><b>{i<step?<Mark name="check" size={21}/>:i+1}</b><span>{s}<small>{descriptions[i]}</small></span></button>)}</div>
    <div className="dm-card dm-form" data-stage={step} key={step}>
      {step===0&&<>
        <h3>基本信息</h3>
        <div className="dm-cols">
          <label>业务主题<select value={p.topic} disabled={!draft.fresh} onChange={e=>pick(e.target.value as Topic,0)}>
            {topics.map(t=><option value={t} key={t}>{scenario(t).title}</option>)}</select></label>
          <label>规则模板<select value={p.focus} disabled={!draft.fresh} onChange={e=>pick(p.topic,Number(e.target.value))}>
            {recipe.stages.map((s,i)=><option key={i} value={i}>{s.name}</option>)}</select></label>
          <label>标签名称<input value={name} maxLength={36} onChange={e=>rename(e.target.value)}/></label>
          <label>运行范围<select value={p.scope} onChange={e=>change({scope:e.target.value})}>
            <option>全部对象</option>{recipe.stories.filter(r=>stage.target==='员工'||isOrg(r.subject)).map(r=><option key={r.subject}>{r.subject}</option>)}</select></label>
        </div>
        <div className="dm-note da-template"><b><Mark name="tag"/>{stage.target}标签　·　{stage.method}</b><p>{recipe.question}</p>
          <p>关联洞察　{recipe.title}　／　{recipe.period}</p></div>
        <h3>生成顺序</h3>
        <div className="dm-path">{p.names.map((n,i)=><span data-hot={i===p.focus} data-parallel={i>0&&!recipe.stages[i].refs.length} key={i}>{n||'新标签'}</span>)}<span>洞察结论</span></div>
        {draft.fresh&&<p>新标签沿用本场景的其他规则，独立保存配置，原有标签保持不变。</p>}
      </>}
      {step===1&&<div className="dm-config">
        <div className="dm-card"><h3>引用字段</h3><p className="da-origin"><Mark name="source"/>{stage.source}</p>
          {stage.fields.map(f=><label className="dm-fact" key={f}><input type="checkbox" checked={p.inputs.includes(f)}
            onChange={()=>change({inputs:p.inputs.includes(f)?p.inputs.filter(v=>v!==f):[...p.inputs,f],prompt:''})}/>{f}</label>)}
          <h3 className="da-divider-top">引用标签</h3>
          {stage.refs.length?stage.refs.map(i=><div key={i} className="dm-fact"><b>↳</b>{p.names[i]}</div>):<p>由源字段直接生成</p>}
        </div>
        <div className="dm-card"><div className="dm-head"><h3>{name}</h3><span className="da-object">{stage.method}</span></div>
          <div className="da-fields"><span>已选字段</span>{p.inputs.map(f=><span key={f}>{f}</span>)}</div>
          {p.topic==='education'&&<label>学历范围<select value={p.degree} onChange={e=>change({degree:e.target.value as Degree,prompt:''})}>
            {degreeOptions.map(s=><option key={s}>{s}</option>)}</select></label>}
          <div className="dm-note">{displayRule(p,p.focus)}</div>
          <div className="dm-head da-divider-top"><h3>AI 洞察提示词</h3><button className="tg-secondary da-assist" disabled={!p.inputs.length} onClick={()=>change({prompt:promptFor(p)})}><Mark name="spark"/>按规则起草</button></div>
          <label>输出内容<select value={p.purpose} onChange={e=>change({purpose:e.target.value as Plan['purpose'],prompt:''})}>
            <option>情况与建议</option><option>只看事实</option></select></label>
          <textarea aria-label="洞察提示词" value={p.prompt} placeholder="点击「按规则起草」生成提示词，或自行填写。" rows={5} maxLength={1200} onChange={e=>change({prompt:e.target.value})}/>
          <p>演示版保存提示词，按所选口径展示预设结论，不调用模型。</p>
        </div>
      </div>}
      {step===2&&<>
        <div className="dm-head"><h3>选择验证对象</h3><span>已选 {subset.length} 项</span>
          <button className="tg-primary" disabled={!subset.length} onClick={()=>{test(true);approve([]);fail('')}}>{tested?'重新验证':'运行验证'}</button></div>
        <div className="dm-list">{samples.map(s=><label key={s.subject}><input type="checkbox" checked={selected.includes(s.subject)} onChange={()=>{
          select(selected.includes(s.subject)?selected.filter(v=>v!==s.subject):[...selected,s.subject]);approve([]);test(false);fail('')
        }}/><i><Mark name={isOrg(s.subject)?'org':'person'}/></i>{s.subject}</label>)}</div>
        <div className="dm-head da-divider-top"><h3>验证结果</h3>{tested&&<span>已复核 {reviewed.length} / {subset.length}</span>}</div>
        {!tested?<div className="da-pending"><Mark name="grid" size={32}/>{subset.length?'运行验证后，在这里核对标签取值和判定依据。':'请至少选择一个验证对象。'}</div>:<div className="dm-table">
          <table><thead><tr><th>验证对象</th><th>标签取值</th><th>判定依据</th><th>人工复核</th></tr></thead><tbody>
          {subset.map(row=><tr className="dm-review" key={row.subject}>
            <td><b>{row.subject}</b></td><td><strong>{row.values[p.focus]}</strong></td><td>{row.evidence[p.focus]}</td>
            <td><button className="tg-secondary" aria-pressed={reviewed.includes(row.subject)} onClick={()=>{
              approve(reviewed.includes(row.subject)?reviewed.filter(v=>v!==row.subject):[...reviewed,row.subject]);fail('')
            }}>{reviewed.includes(row.subject)?'已通过':'复核通过'}</button></td>
          </tr>)}</tbody></table></div>}
      </>}
      {step===3&&<>
        <h3>确认任务配置</h3>
        <div className="dm-note"><b>{name}　v{p.version}</b><p>{recipe.period}　·　{p.scope}　·　已复核 {reviewed.length} 项</p>
          <p>任务将按顺序读取字段、生成标签、组织洞察。发布后在任务中心启动。</p></div>
        <div className="dm-refresh" role="group" aria-label="刷新方式">
          <span>刷新方式</span>
          {refreshModes.map(mode=><label key={mode}>
            <input type="radio" name="refresh-mode" checked={p.frequency===mode} onChange={()=>set({...p,frequency:mode})}/>
            {mode}
          </label>)}
        </div>
        <h3>生成顺序</h3><div className="dm-path">{p.names.map((n,i)=><span key={i} data-hot={p.focus===i} data-parallel={i>0&&!recipe.stages[i].refs.length}>{n}</span>)}<span>{recipe.title}</span></div>
      </>}
    </div>
    <div className="dm-foot"><button className="tg-secondary" onClick={()=>save({plan:p,fresh:draft.fresh})}>保存草稿</button>
      {error&&<div className="dm-alert" role="alert">{error}</div>}
      {step>0&&<button className="tg-secondary" onClick={()=>{go(step-1);fail('')}}>上一步</button>}
      <button className="tg-primary" onClick={next}>{['保存并继续','选择验证对象','继续配置发布','发布并创建任务'][step]}</button></div>
  </div>
}
