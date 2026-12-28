import {useState} from 'react'
import type {Signals} from '../org-reading'
import {useDepartmentWork} from '../WorkPriorities'
import {splitSkills,validatePlan,type Direction,type Plan} from '../work-priorities'

function Skills({values,onChange,options,label}:{values:string[];onChange:(v:string[])=>void;options:string[];label:string}){
  const [text,set]=useState(values.join('、'))
  const [expanded,toggle]=useState(false)
  const change=(value:string)=>{set(value);onChange(splitSkills(value))}
  // Keep the next action stationary between pointer-down and click.
  return <div className="we-skills">
    <div className="we-input">
      <input aria-label={label} value={text} maxLength={140}
        placeholder="选择或输入技能，用顿号分隔" onChange={e=>change(e.target.value)}/>
      {options.length>0&&<button type="button" aria-expanded={expanded} onClick={()=>toggle(!expanded)}>
        {expanded?'收起':'选技能'}
      </button>}
    </div>
    {expanded&&<div className="we-options">{options.map(x=><button type="button" key={x} aria-pressed={values.includes(x)}
      onClick={()=>change((values.includes(x)?values.filter(v=>v!==x):[...values,x]).join('、'))}>{x}</button>)}</div>}
  </div>
}

type SkillSourceProps={department:string;signals:Signals;roleSkills:string[];allSkills:string[]}
export function WorkSkillLinks({department,signals,roleSkills,allSkills}:SkillSourceProps){
  const {summary}=useDepartmentWork('飞创公司',department,signals)
  const matches=summary.skills.filter(x=>roleSkills.includes(x.name))
  const names=new Set(matches.flatMap(x=>x.tasks))
  const unknown=summary.skills.filter(x=>!allSkills.includes(x.name)).map(x=>x.name)
  if(!summary.skills.length)return <p>可在“重点工作”中配置事项所需技能。</p>
  return <details className="we-source">
    <summary>本岗技能关联的重点工作 · {names.size} 项</summary>
    {matches.map(x=><div key={x.name}><strong>{x.name}</strong><span>{x.tasks.join('、')}</span></div>)}
    {!matches.length&&<p>近期事项所需技能与本岗技能没有同名项。</p>}
    {unknown.length>0&&<p>部门岗位技能中未找到同名项：{unknown.join('、')}</p>}
  </details>
}

type Props={unit:string;department:string;signals:Signals;options:string[];close:()=>void}
export function WorkPlanEditor({unit,department,signals,options,close}:Props){
  const {base,summary,apply}=useDepartmentWork(unit,department,signals)
  const [draft,set]=useState<Plan>(summary.groups)
  const [index,pick]=useState(0)
  const [revision,bump]=useState(0)
  const [message,tell]=useState('')
  const g=draft[index]
  const skills=[...new Set([...options,...summary.skills.map(x=>x.name),...base.flatMap(x=>x.items.flatMap(y=>y.skills))])]
  const patch=(values:Partial<Direction>)=>{set(draft.map((x,i)=>i===index?{...x,...values}:x));tell('')}
  function add(){
    pick(draft.length)
    set([...draft,{name:'',goal:'',kind:'其他',skills:[],items:[]}])
    tell('')
  }
  function save(){
    const clean=draft.map(x=>({...x,name:x.name.trim(),goal:x.goal.trim(),
      items:x.items.map(t=>({...t,name:t.name.trim(),target:t.target.trim()}))}))
    const error=validatePlan(clean)
    if(error)return tell(error)
    apply(JSON.stringify(clean)===JSON.stringify(base)?undefined:clean)
    close()
  }
  return <div className="we-form">
    <div className="we-top"><strong>{department}</strong><span>{signals.work.period} · {draft.length} 个方向 · {draft.reduce((n,x)=>n+x.items.length,0)} 项工作</span></div>
    <div className="we-picker"><select aria-label="选择工作方向" value={index} disabled={!g} onChange={e=>pick(Number(e.target.value))}>
      {draft.map((d,i)=><option key={i} value={i}>{d.name||'新方向'} · {d.items.length} 项</option>)}</select>
      <button type="button" onClick={add}>＋ 新增方向</button></div>
    {g?<div key={index+'-'+revision}>
      <div className="we-label"><b>长期工作</b><button onClick={()=>{set(draft.filter(x=>x!==g));pick(0);bump(revision+1);tell('')}}>删除方向</button></div>
      <div className="we-line"><input aria-label="工作方向" placeholder="方向名称" maxLength={32} value={g.name} onChange={e=>patch({name:e.target.value})}/>
        <select aria-label="工作分类" value={g.kind} onChange={e=>patch({kind:e.target.value as Direction['kind']})}>
          <option value="应用">业务应用</option><option value="基础">基础建设</option><option value="其他">其他</option>
        </select></div>
      <input aria-label="长期目标" placeholder="长期目标" maxLength={108} value={g.goal} onChange={e=>patch({goal:e.target.value})}/>
      <label>方向共用技能</label><Skills label="方向共用技能" options={skills} values={g.skills} onChange={v=>patch({skills:v})}/>
      <div className="we-label"><b>近期工作</b><button onClick={()=>patch({items:[{name:'',target:'',skills:[]},...g.items]})}>＋ 新增事项</button></div>
      {g.items.map((item,i)=>{
        const edit=(values:Partial<typeof item>)=>patch({items:g.items.map((row,j)=>i===j?{...row,...values}:row)})
        return <div className="we-item" key={g.items.length+'-'+i}>
          <div className="we-line"><input aria-label="近期事项" maxLength={44} placeholder="事项名称" value={item.name} onChange={e=>edit({name:e.target.value})}/>
            <button aria-label={'删除事项 '+item.name} onClick={()=>patch({items:g.items.filter(t=>t!==item)})}>移除</button></div>
          <input aria-label="阶段目标" maxLength={120} placeholder="阶段目标" value={item.target} onChange={e=>edit({target:e.target.value})}/>
          <label>事项所需技能</label><Skills label="事项所需技能" options={skills} values={item.skills} onChange={v=>edit({skills:v})}/>
        </div>
      })}
    </div>:<p>新增方向后，可以关联近期事项和技能。</p>}
    <div className="we-actions">
      {message&&<p role="alert">{message}</p>}
      <span>仅本次工作台有效，关闭工作台后恢复。</span>
      <button type="button" onClick={()=>{set(base);pick(0);bump(revision+1);tell('')}}>恢复原方案</button>
      <button type="button" onClick={save}>应用到组织画像</button>
    </div>
  </div>
}
