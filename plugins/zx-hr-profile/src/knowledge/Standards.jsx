import {strategySkills} from '../capability-panels'
import {StaffSettings,staffLabels} from './StaffSettings.jsx'
import {useDepartmentWork,usePolicy} from '../WorkPriorities'
import {departmentReport,tabs} from '../department-report'
function criteria(f,c){
 return {...c,role:f.main.name,requiredJobs:c.required,quotas:Object.fromEntries(f.jobs.map(j=>[j.name,j.quota]))}
}
function ReviewIndex({model,tab}){
 const panels=model.items.filter(p=>p.tab===tab)
 return <details className="dm-rules" style={{marginBlock:10,padding:12,borderRadius:12,background:"var(--tint)"}}><summary style={{cursor:"pointer",fontWeight:600}}>{tabs[tab]} · {panels.length} 项分析 · {model.counts[tab]} 项关注</summary>
 {panels.map(p=><div className="plainline" key={p.id}><span>{p.name}</span><b>{p.keys.length?'关注 · ':''}{p.title}</b></div>)}
 </details>
}
import {WorkPlanEditor,WorkSkillLinks} from './WorkPlanEditor'
import {OrgSettings,GradeSource,StandardMatrix,SettingsSummary,BandChart} from './StructureSettings.jsx'
import {AgeRule,AbilityRule,OperationsRule,TrialResults,value} from './TrialResults.jsx'
import {JD} from './JD.jsx'
import {useState,useEffect,useRef} from 'react'
import {targetFor,levels} from './notices.mjs'
import {proposed,labelGroups,labelFocus,proficiencyTemplates} from './rules.mjs'
import {preset,withOrg,facts,templates} from './config.mjs'
import {shortRole} from '../structure-review.ts'
import {GradeChart,Stacks} from '../StructureReview.tsx'

const paths={
 book:'M2 5q5-3 10 0 5-3 10 0v15q-5-3-10 0-5-3-10 0zM12 5v15M5 9l4 0M15 9h4',
 plus:'M12 5v14M5 12h14', back:'M15 5l-7 7 7 7',check:'M4 12l5 5L20 6',
 db:'M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0v12a9 3.5 0 1 0 18 0V6M3 12c0 5 18 5 18 0',
 refresh:'M3 11a9 9 0 0 1 16-4l2 3M21 4v6h-6M21 13a9 9 0 0 1-16 4l-2-3M3 20v-6h6',
 tag:'M3 3h9l10 10-9 9L3 12z M8 8h.1',
 code:'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
 brain:'M9 7a3 3 0 1 1 6 0V18a3 3 0 0 1-6 0M9 6a4 4 0 0 0-5 5 4 4 0 0 0 5 6m6-11a4 4 0 0 1 5 5 4 4 0 0 1-5 6M6 12h3m6 0h3',
 shield:'M12 2l9 4v5q-1 8-9 11-8-3-9-11V6zM8 12l3 3 5-6',
 down:'M12 3v17m7-7-7 7-7-7',history:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
 home:'M5 21V4l10-2v19M15 8l5 2v11M2 21h20M9 8h2M9 12h2M9 16h2',
 file:'M5 2h10l5 5v15H5zM14 2v6h6M9 12h7m-7 4h5',save:'M4 3h13l4 4v14H3V3zM8 3v6h8V3M8 21v-7h8v7',
 search:'M17.5 10A7.5 7.5 0 1 1 2.5 10a7.5 7.5 0 1 1 15 0M16 16l5 5',

 tune:'M3 6h4m4 0h10M3 18h10m4 0h4M7 4h4v4H7zM13 16h4v4h-4z',
 spark:'M11 3C10 9 8 11 2 12c6 1 8 3 9 9 1-6 3-8 9-9-6-1-8-3-9-9ZM19 2v6M16 5h6',
 tree:'M9 3h6v5H9zM12 8v4M4 15v-3h16v3M12 12v3M1.5 15h5v5h-5zM9.5 15h5v5h-5zM17.5 15h5v5h-5z',
 people:'M15 20v-1a6 5 0 0 0-6-5H8a6 5 0 0 0-6 5v1M12.5 7.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a4 4 0 0 1 0 7.5M17 14c3 .4 5 2.4 5 5v1',
 medal:'M7 3l4 7m6-7-4 7M2 3l6 9M22 3l-6 9M18 16a6 6 0 1 1-12 0 6 6 0 0 1 12 0M12 14v4m-2-2h4',
 clock:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM12 6v6l4 2.6',
 arrow:'M9 5l7 7-7 7',close:'M6 6l12 12M6 18 18 6',
 screen:'M3 4h18v12H3zM8 21l4-5 4 5M12 16v4M7 12l3-3 3 2 4-4',
 moon:'M20.8 14.5a9 9 0 0 1-11.3-11.3 9.2 9.2 0 1 0 11.3 11.3Z',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 case:'M3 7h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1ZM8 7V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3M2 11q10 5 20 0M12 12v3',
 chart:'M3 3v17h18M7 14l4-5 4 3 6-8',
 bot:'M3 10a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v5a4 4 0 0 1-4 4H9l-4 3v-3a4 4 0 0 1-2-4ZM12 2v3M8.5 10v2m7-2v2m-6 3h5',
 calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18',
 bulb:'M9 21h6M9 17c0-3-4-4-4-8a7 7 0 0 1 14 0c0 4-4 5-4 8zM12 17v-5',
 up:'M12 21V4M5 11l7-7 7 7'
}
function I({name,size=20}){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>}
const groups=['初级','中级','高级及以上'],sum=a=>a.reduce((x,y)=>x+y,0)
function Modal({title,children,close}){
 const ref=useRef()
 useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
 return <dialog className="da-sheet" aria-label={title} ref={ref} onClick={e=>e.target===ref.current&&close()} onCancel={close}><div className="drawer"><header><h2>{title}</h2><button aria-label="关闭" onClick={close}><I name="close"/></button></header><div className="cbody">{children}</div></div></dialog>
}
function NumberField({text,k,c,set,min=0,max=35,unit='人'}){
 return <label className="fieldrow"><span>{text}</span><span className="stepper"><button aria-label={'减少'+text} disabled={c[k]<=min} onClick={()=>set({[k]:c[k]-1})}>−</button><b>{c[k]} {unit}</b><button aria-label={'增加'+text} disabled={c[k]>=max} onClick={()=>set({[k]:c[k]+1})}>＋</button></span></label>
}
function Switch({label,k,c,set}){return <button className="fieldrow" role="switch" aria-checked={c[k]} onClick={()=>set({[k]:!c[k]})}>{label}<i/></button>}
function JobSelect({text,k,c,set,f}){return <label className="fieldrow">{text}<select value={c[k]} onChange={e=>set({[k]:+e.target.value})}>{f.jobs.map((j,i)=><option key={i} value={i}>{j.name}</option>)}</select></label>}
const steps=['部门定位','岗位与人员','试算确认']
const templateHints=['研发与人才培养','核心岗位专家引领','成熟业务与内部培养','专业把关与梯队建设','协同支持与内部培养']

function Positioning({c,f,open,pickTemplate}){
 const m=proposed(c.tags)
 const recs=[
  ['职级占比 · 初 / 中 / 高',c.ratio.join('% / ')+'%',String(c.ratio)===String(m.ratio)?m.ratioFrom:'手动调整','grade'],
  [f.main.name+' · '+f.type,'至少 '+c.min+' 人',c.tags.includes('梯队建设')?'梯队建设':'通用岗位要求','grade'],
  ['专家配置',c.expert?f.jobs[c.expJob].name+' ≥ 1 人':'不设下限',c.expert?'专家引领或专业密集型':'按岗位需要','grade'],
  ['近三年新入职占比',c.fresh?'至少 '+c.fresh+'%':'关闭',c.tags.includes('内部培养为主')?'内部培养为主':'通用人员标准','staff']
 ]
 return <>
  <section className="tmpl">
    <div className="rowhead"><h2><I name="tag"/>快捷配置</h2>
     <button onClick={()=>open('tags')}>自定义标签 <I name="arrow" size={14}/></button></div>
    <div className="presets">{templates.map(([n],j)=><button key={j} aria-label={n} aria-pressed={c.t===j} onClick={()=>pickTemplate(j)}>
      <I name={['spark','medal','chart','shield','case'][j]} size={21}/><span>{n}<small>{templateHints[j]}</small></span>
      {c.t===j&&<I name="check" size={16}/>}</button>)}</div>
    <div className="tag-lines">{labelGroups.map(([title,...options],i)=><div key={title}><b>{title}</b>
      <div>{options.map(tag=><button key={tag} aria-pressed={c.tags.includes(tag)} onClick={()=>{
       const tags=i%2?(c.tags.includes(tag)?c.tags.filter(t=>t!==tag):[...c.tags,tag]):[...c.tags.filter(t=>!options.includes(t)),tag]
       pickTemplate(-1,tags)
      }}>{tag}</button>)}</div></div>)}</div>
  </section>
  <section className="kb-plan">
   <div className="rowhead"><h2><I name="spark"/>推荐方案</h2><span>按 {f.prof} 名专业人员计算</span></div>
   <div className="kbTiles">{recs.map(([label,value,why,key])=><button key={label} onClick={()=>open(key)}>
     <span>{label}</span><b>{value}</b><small>{why}</small></button>)}</div>
   <p>建议核对　{[...new Set(c.tags.map(t=>labelFocus[t]))].join('、')}</p>
   <p>切换模板会更新职级、专家和新入职标准，保留年龄标签、岗位编制、管理计划、技能要求与工时设置。</p>
  </section>
 </>
}

function Jobs({f,c,open,editJob}){
 return <section className="kb-jobs">
  <div className="rowhead"><h2><I name="case"/>岗位标准</h2>
   <button onClick={()=>open('skills')}>岗位标准 · 导入 JD <I name="arrow" size={14}/></button></div>
  <div className="job-scroll"><table><thead><tr>{['岗位','编制','在册','在岗','必需技能','初 / 中 / 高要求','操作'].map(t=><th key={t}>{t}</th>)}</tr></thead>
  <tbody>{f.jobs.map((j,i)=><tr key={j.name}>
    <td><b>{j.name}</b>{c.standard[j.name]&&<small>已调整</small>}</td>
    <td>{j.quota}</td><td>{j.n}</td><td>{j.on}</td>
    <td>{j.skills.join('、')||'未登记'}</td>
    <td>{targetFor(c,j).map(v=>levels[v]).join(' / ')}</td>
    <td><button onClick={()=>editJob(i,'skills')}>导入 JD</button><button onClick={()=>editJob(i,'ability')}>调标准</button></td>
  </tr>)}</tbody></table></div>
 </section>
}

function Settings({model,c,f,open,pickTemplate,step,editJob}){
 const {jobs,d,a,b,orgWarn,issue,quota}=f
 const rows=[
 ['组织结构','tree',[['职级配置 · 初 / 中 / 高',c.ratio.join('% · ')+'%'],['专业人员目标',f.goal.join(' / ')+' 人'],['必设岗位',c.required.length+' 类'],['岗位编制',jobs.length+' 类 · '+quota+' 人'],['管理职数计划',c.chief+' 正 '+c.deputy+' 副'],['管理人员上限',c.firstBand+' 人内最多 '+c.baseManagers+' 人']],a,orgWarn,'org'],
 ['人员配置','people',[['年龄结构',f.profile.age],['近三年入集团',d.new+' / '+f.prof+' 人'],['新入职占比下限',c.fresh?c.fresh+'%':'未设置'],...(model?[['经办授权下限',c.authMin?c.authMin+' 人':'未设置'],['分析范围','四组 · 八项']]:[])],b,!!issue,'staff'],
 ['组织能力','medal',[['自评低于参考',value(f.profile.below,'条')],['未登记',value(f.profile.missing,'条')],['差异涉及人数',value(f.profile.skills?.[1])],['有对应专业评定',value(f.profile.skills?.[5],'条')]],f.topics[2].status,!!f.topics[2].alerts.length,'ability'],
 ['工作投入','clock',[['岗位饱和度关注线',c.load+'%'],['休假工时占比关注线',c.leave+'%'],['当日实际到岗',value(d.day?.present)],['当日休假 / 出差',value(d.day?.leave)+' / '+value(d.day?.travel)]],
 '负荷 '+f.topics[3].status+' · '+(f.profile.incomplete?'当日记录不全':'休假 '+f.topics[4].status),!!(f.topics[3].alerts.length||f.topics[4].alerts.length),'hours']]
 return step===0?<Positioning {...{c,f,open,pickTemplate}}/>:<>
 <div className="rulespair">{rows.map(([title,icon,values,msg,warning,key])=><section key={key} className="quickrule" data-section={key}><div className="rowhead"><h2><I name={icon}/>{title}</h2><button onClick={()=>open(key)} aria-label={'调整'+title}>调整标准 <I name="arrow" size={14}/></button></div>
 {values.map(([label,v])=><div className="plainline" key={label}>{label}<b>{v}</b></div>)}
 <div className={'signal '+(warning?'attn':'')}><i/>{msg}</div></section>)}</div>
 {model&&<section><h3>当前标准对应的专业分析</h3>{[2,3,4].map(i=><ReviewIndex key={i} model={model} tab={i}/>)}</section>}
 <Jobs {...{c,f,open,editJob}}/>
 <SettingsSummary f={f} c={c} open={open}/>
 <div className="links">{[['职级配置','chart','grade'],['组织能力','medal','ability'],['工作投入','clock','hours'],['重点工作','case','tasks']].map(([label,icon,k])=><button key={k} onClick={()=>open(k)}><I name={icon} size={20}/>{label}<I name="arrow" size={14}/></button>)}</div>
 </>
}
function Breakdown({topic:t}){
 return <div className="evidenceList"><h3>{t.name} · {t.status}</h3>
 {t.conclusion&&<p>{t.conclusion}</p>}
 {t.alerts.map(x=><div key={x.key} className="evidenceItem"><b>{x.title}</b><p>{x.proof}</p><p>建议　{x.advice}</p></div>)}
 {t.ok.length>0&&<><h3>符合标准</h3>{t.ok.map(x=><div key={x.key} className="evidenceItem"><b>{x.title}</b><p>{x.proof}</p></div>)}</>}</div>
}
function ReserveSettings({c,set,f}){
 const fields=(key,names)=>names.map(([label,name])=><NumberField key={name} k={name}
   c={{[name]:c[key]?.[name]??0}} set={patch=>set({[key]:{...c[key],...patch}})}
   text={label} max={f.prof}/>)
 const skills=[...new Set(f.jobs.flatMap(j=>j.skills))]
 return <>
  <details className="kb-limits"><summary>关键能力集中度 · 熟练及以上人数下限</summary>
   <p>按本岗统计。0 表示不设下限，登记不完整时不判短缺。</p>
   {fields('skillMin',skills.map(name=>[name,name]))}
  </details>
  <details className="kb-limits"><summary>战略能力储备 · 熟练及以上人数目标</summary>
   <p>0 表示仅展示。岗位技能按本岗核对，额外技能看全部门。</p>
   {fields('strategyMin',Object.entries(strategySkills).map(([dir,name])=>[dir+' · '+name,name]))}
  </details>
 </>
}
function DialogContent({modal,initialJob,c,set,close,f,departments,pick}){
 const {jobs,d,smart,main}=f
 const [tags,setTags]=useState(c.tags),[job,choose]=useState(initialJob)
 const [draft,update]=useState(c)
 const props={c:draft,set:o=>update(v=>({...v,...o,...(o.target!==undefined?{min:Math.min(v.min,jobs[o.target].quota)}:{})})),f}
 const test=facts(d,draft)
 const outcome=modal==='org'||modal==='grade'?test.topics[0]:modal==='staff'?test.topics[1]:null

 return <>{modal==='dept'?<Choose departments={departments} name={d.name} pick={pick}/>:modal==='tags'?<>
 {labelGroups.map(([g,...o],i)=><div key={g} className="picktags"><h3>{g} <small>{i%2?'多选':'单选'}</small></h3>{o.map(s=><button key={s} aria-pressed={tags.includes(s)} onClick={()=>setTags(i%2?tags.includes(s)?tags.filter(x=>x!==s):[...tags,s]:[...tags.filter(x=>!o.includes(x)),s])}>{s}</button>)}</div>)}
 <p>推荐初、中、高比例　{proposed(tags).ratio.join(' / ')}%</p><div className="desc">采用后更新推荐值，可继续单独调整。</div><button className="viewBtn saveIt" onClick={()=>{set(withOrg(preset(d,-1,tags),c));close()}}>采用这些标签</button>

 </>:modal==='skills'?<>
 <JD initialJob={initialJob} jobs={jobs} c={c} set={set} close={close}/>
 <p>已从岗位库带入本部门 {jobs.length} 类岗位的要求。</p>
 {jobs.map((j,i)=><details key={j.name} open={i===job}><summary onClick={()=>choose(i)}>{j.name} · 编制 {j.quota} 人</summary><p>必需能力　{j.skills.join('、')||'未列出'}</p>{['按方案完成基础工作','独立完成常规工作','处理复杂问题并指导同事'].map((txt,j)=><div className="plainline" key={j}>{groups[j]}<b>{txt}</b></div>)}</details>)}
 </>:modal==='tasks'?<WorkPlanEditor unit="飞创公司" department={d.name} signals={d.signals}
   options={jobs.flatMap(j=>j.skills)} close={close}/>:<>
 {modal==='org'&&<OrgSettings test={test} props={props} NumberField={NumberField}/>}
 {modal==='staff'&&<>
 <AgeRule f={test} c={draft}/>
 <NumberField {...props} text="年轻型组织占比界线" k="young" unit="%" min={0} max={100}/>
 <h3>新老人员搭配</h3><p>统计近三年首次入职集团的专业人员，不含部门级管理人员。</p>
 <NumberField {...props} text="近三年新入职占比下限" k="fresh" unit="%" min={0} max={100}/>
 <p>{[...test.topics[1].alerts,...test.topics[1].ok].find(a=>a.key==='fresh')?.proof||(draft.fresh?'暂无专业人员记录。':'已关闭占比判断。')}</p>
 {d.signals?.department?.staff&&<StaffSettings {...{props,NumberField,Switch}}/>}
 </>}
 {modal==='grade'&&<>
 <h3>职级比例 · 初级 / 中级 / 高级及以上</h3><GradeSource c={draft}/><StandardMatrix f={test} c={draft}/>
 <JobSelect {...props} text="重点关注岗位" k="target"/><Switch {...props} label="中级人数包含高级及以上" k="scope"/><NumberField {...props} text={'至少需要'+test.type} k="min" max={test.main.quota}/>
 <Switch {...props} label="要求岗位配备专家" k="expert"/>{draft.expert&&<><JobSelect {...props} text="至少 1 名专家的岗位" k="expJob"/><Switch {...props} label="中级人数提醒优先于专家" k="staffFirst"/></>}
 <h3>部门职级比例</h3><div className="plainline">初级、中级、高级<b>{draft.ratio.join('% / ')}%</b></div>
 {[0,2].map(i=><NumberField key={i} text={groups[i]+'目标占比'} unit="%" k="percent" c={{percent:draft.ratio[i]}} max={draft.ratio[i]+draft.ratio[1]}
   set={({percent})=>{const ratio=draft.ratio.slice();ratio[1]+=ratio[i]-percent;ratio[i]=percent;props.set({ratio})}}/>)}
 <p>中级占比按剩余比例计算，三档合计 100%。</p><NumberField {...props} text="允许上下浮动" k="tolerance" unit="个百分点" max={30}/><p>只计算 {f.prof} 名专业人员。岗位和部门差距不重复相加。</p>
 </>}
 {modal==='ability'&&<>
 {d.signals.department&&<><NumberField {...props} text="智能应用岗高级及以上开发精通人数下限" k="expertMin" min={0} max={10}/>
 <ReserveSettings {...props}/><p>核心能力从各岗位职级标准汇总。复合能力扣除全部岗位的必需、优先和发展技能后统计。</p></>}<h3>岗位必需技能 · 自评参考标准</h3>{d.name==='智能产品部'&&<p>智能应用开发的高级能力参考为高级及以上人员中至少 {draft.expertMin} 人登记为精通。此项用于画像研判，单独区别于个人职级达标。</p>}<p>按职级设置登记水平。未登记的技能单独标注。</p>
 <label className="fieldrow">选择岗位<select value={job} onChange={e=>choose(+e.target.value)}>{jobs.map((j,i)=><option key={j.name} value={i}>{j.name}</option>)}</select></label>
 <p>{jobs[job].skills.join('、')||'尚未配置必需技能'}</p>
 <WorkSkillLinks department={d.name} signals={d.signals} roleSkills={jobs[job].skills} allSkills={jobs.flatMap(j=>j.skills)}/>
 <h3>岗位快捷标签</h3><p>仅调整当前岗位。以下按初级、中级、高级及以上依次设置。</p>
 <div className="role-presets">{proficiencyTemplates.map(([name,values])=>
   <button key={name} aria-label={name} aria-pressed={String(targetFor(draft,jobs[job]))===String(values)}
     onClick={()=>update({...draft,standard:{...draft.standard,[jobs[job].name]:values}})}>
     <b>{name}</b><span>{values.map(i=>levels[i]).join(' / ')}</span>
   </button>)}</div>
 {groups.map((g,i)=><label className="fieldrow" key={g}>{g}<select value={targetFor(draft,jobs[job])[i]} onChange={e=>{const values=targetFor(draft,jobs[job]).slice();values[i]=+e.target.value;update({...draft,standard:{...draft.standard,[jobs[job].name]:values}})}}>{levels.map((v,l)=><option key={v} value={l}>{v}</option>)}</select></label>)}
 <AbilityRule f={test}/>
 <div className="signal">部门组织能力　{test.topics[2].status}</div></>}
 {modal==='hours'&&<><NumberField {...props} text="岗位平均工时饱和度关注线" k="load" unit="%" min={80} max={150}/><NumberField {...props} text="岗位休假工时占比关注线" k="leave" unit="%" min={0} max={100}/>{d.signals.department&&<>
 <h3>集团饱和度排名</h3>
 <NumberField {...props} text="饱和度最高的部门重点关注" k="rankPercent" unit="%" min={1} max={100}/>
 <NumberField {...props} text="持续高位" k="rankMonths" unit="个月" min={2} max={12}/>
 <p>各月按有效部门数计算，向上取整，临界并列一并纳入。{d.signals.run.peers>1&&<>本月共 {d.signals.run.peers} 个部门，重点关注前 {Math.ceil(d.signals.run.peers*draft.rankPercent/100)} 名。</>}超过部门饱和度关注线也会提醒，同月只计一次。</p>
 <h3>员工关怀</h3>
 <NumberField {...props} text="个人饱和度关注线" k="personal" unit="%" min={80} max={160}/>
 <NumberField {...props} text="持续高负荷" k="duration" unit="个月" min={2} max={draft.durationLong}/>
 <NumberField {...props} text="长期高负荷" k="durationLong" unit="个月" min={draft.duration} max={12}/>
 <NumberField {...props} text="单人月出差提醒" k="tripLimit" unit="次" min={1} max={20}/>
 <h3>投入方向</h3>
 <NumberField {...props} text="偏离计划关注线" k="planGap" unit="%" min={1} max={100}/>
 <NumberField {...props} text="专业人员协调占比关注线" k="coordination" unit="%" min={1} max={100}/>
 </>}<OperationsRule f={test} c={draft}/>
 <p>统计月份 {d.month||'暂无记录'} · 各岗位超过个人高负荷线的人数</p>
 {test.labor.map(j=><div className="plainline" key={j.name}>{j.name}<b>{j.hours[1]} 人</b></div>)}
 {test.topics.slice(3).map(t=><div key={t.name} className={'signal '+(t.alerts.length?'attn':'')}>{t.name}　{t.status}</div>)}</>}
 {outcome&&<div className={'signal '+(outcome.alerts.length?'attn':'')}>调整后　{outcome.name}　{outcome.status}</div>}
 <button className="viewBtn saveIt" onClick={()=>{set(draft);close()}}>应用到本次试算</button>
 </>}</>
}

const titles={dept:'选择部门 · 飞创公司',tags:'调整部门标签',org:'组织结构',grade:'组织结构 · 职级配置',staff:'人员配置',skills:'岗位标准',ability:'组织能力',hours:'运行情况 · 工作投入',tasks:'重点工作'}

function Choose({departments,name,pick}){
 const [query,search]=useState('')
 const options=departments.filter(d=>d.label.includes(query.trim()))
 return <><label className="finder"><I name="search"/><input aria-label="搜索飞创公司部门" placeholder="搜索飞创公司部门" value={query} onChange={e=>search(e.target.value)}/></label>
 <div className="choice">{options.map(d=><button key={d.index} aria-label={d.label} aria-pressed={name===d.label} onClick={()=>pick(d.label)}>
   <b>{d.label}</b><span>在册 {d.count} 人</span>{name===d.label&&<I name="check"/>}
 </button>)}</div>{!options.length&&<p>未找到匹配的部门。</p>}</>
}

function department(profile,catalog){
 const {team,facts,work,review,run}=profile.insights
 const p=team.staffing
 const jobs=facts.roles.map(r=>{
   const post=p.posts.find(a=>a.label===r.label)
   if(!post&&r.n)throw Error('岗位人数与部门范围不一致')
   const grades=post?.levels??[0,0,0]
   const register=post?.register??[]
   const skills=new Set(catalog.filter(a=>a[1]===r.label&&a[3]==='必需').map(a=>a[2]))
   for(const [name] of register)skills.add(name)
   return {name:shortRole(r.label),fullName:r.label,label:r.label,on:post?.on??0,levels:grades,recent:post?.recent??0,n:r.n,quota:r.slots-r.frozen,critical:r.critical,
     grades,mg:r.n-sum(grades),experts:post?.experts??0,register,skills:[...skills],
     month:post?.month,hours:post?.hours??[0,0,null],absence:post?.absence??[0,0]}
 }).sort((a,b)=>b.quota-a.quota)
 if(sum(jobs.map(j=>j.n))!==p.count||sum(jobs.map(j=>j.mg))!==p.heads+p.deputies)
   throw Error('管理与专业人员汇总不一致')
 return {name:p.label,signals:profile.insights,jobs,n:p.count,on:p.onDuty,new:sum(p.posts.map(a=>a.recent)),
   ages:facts.ages,day:run?.day,review,
   month:review?.months?.at(-1)?.[0]??run?.trend?.at(-1)?.[0]??p.posts.find(a=>a.month)?.month,
   rate:run?.trend?.at(-1)?.[1],
   mgPlan:[p.expected,p.planned],incumbents:[p.heads,p.deputies],
   tasks:work.initiatives?.length?work.initiatives:work.annual?.length?work.annual:work.priorities??[]}
}

function Preview({model,f,c,previous,back}){
 const before=facts(f.d,previous)
 const changes=[
  ['定位标签',previous.tags.join('、'),c.tags.join('、')],
  ['职级占比',[...previous.ratio].join('% / ')+'%',c.ratio.join('% / ')+'%'],
  ['职级目标',before.goal.join(' / '),f.goal.join(' / ')],
  ['重点岗位',before.main.name+' '+before.type+' ≥ '+previous.min,f.main.name+' '+f.type+' ≥ '+c.min],
  ['专家配置',previous.expert?before.jobs[previous.expJob].name:'未限定',c.expert?f.jobs[c.expJob].name:'未限定'],
  ['年轻型组织', '超过 '+previous.young+'%','超过 '+c.young+'%'],
  ['首次入职下限',previous.fresh+'%',c.fresh+'%'],
  ...Object.entries(staffLabels).map(([k,label])=>[label,...[previous,c].map(o=>o[k]===undefined?'未确认':typeof o[k]==='boolean'?o[k]?'是':'否':o[k])]),
  ['管理计划',previous.chief+' 正 '+previous.deputy+' 副',c.chief+' 正 '+c.deputy+' 副'],
  ['管理分档',[previous.firstBand,previous.baseManagers,previous.band,previous.increment].join(' / '),[c.firstBand,c.baseManagers,c.band,c.increment].join(' / ')],
  ['必设岗位',previous.required.join('、'),c.required.join('、')],
  ['职级容差',previous.tolerance+' 个百分点',c.tolerance+' 个百分点'],
  ['工时饱和度',previous.load+'%',c.load+'%'],['休假占比',previous.leave+'%',c.leave+'%'],
  ...['skillMin','strategyMin'].flatMap(k=>[...new Set([...Object.keys(previous[k]??{}),...Object.keys(c[k]??{})])].map(name=>[(k==='skillMin'?'集中度 · ':'战略储备 · ')+name,previous[k]?.[name]??0,c[k]?.[name]??0])),
  ...f.jobs.flatMap(j=>[0,1,2].map(i=>[j.name+' · '+groups[i],levels[targetFor(previous,j)[i]],levels[targetFor(c,j)[i]]])),
  ...(model?Object.entries({rankPercent:'集团负荷重点关注比例 %',rankMonths:'持续高位月数',expertMin:'高级精通人数下限',personal:'个人饱和度 %',duration:'持续月数',durationLong:'长期月数',tripLimit:'每月出差次数',planGap:'计划偏差 %',coordination:'专业协调占比 %'}).map(([k,label])=>[label,previous[k],c[k]]):[]),
  ...f.jobs.flatMap((j,i)=>[[j.name+'编制',previous.seats[i],c.seats[i]],[j.name+'能力',... [previous,c].map(a=>targetFor(a,j).map(v=>levels[v]).join(' / '))]])
 ].filter(([,a,b])=>a!==b)
 return <div className="quick">
  <section><div className="rowhead"><h2>组织画像试算</h2><button onClick={back}>返回设置</button></div>
   <div className="kb-comparison">{f.topics.map((t,i)=><span key={t.name}>{t.name}<b>{t.status==='暂无记录'||(i===4&&f.profile.incomplete&&!t.alerts.length)?t.status:before.topics[i].alerts.length+' → '+t.alerts.length+' 项需关注'}</b></span>)}</div>
   {changes.length>0?<details open><summary>调整明细 · {changes.length} 项</summary>{changes.map(([label,a,b])=><div className="plainline" key={label}><span>{label}</span><span>{a} → <b>{b}</b></span></div>)}</details>:<p>与当前方案一致。</p>}
  </section>
  <TrialResults f={f} model={model}>{index=><>
   {model&&index>0&&<ReviewIndex model={model} tab={index+1}/>}
   {index<2&&<div className="hr-container v2-shell" data-wk="v2"><div className="sr-review">
    {index===0?<><GradeChart data={{goal:f.goal,actual:f.grade}}/><Stacks data={f}/></>:<Stacks data={f} tenure/>}
   </div></div>}
   {index===0&&<><BandChart d={f.d} c={c}/><StandardMatrix f={f} c={c}/></>}
   {index===1&&<div className="plainline">近三年首次入职集团<b>{f.d.new} / {f.prof} 名专业人员</b></div>}
   {index===1&&<AgeRule f={f} c={c}/>}
   {index===2&&<AbilityRule f={f}/>}
   {index===3?<><OperationsRule f={f} c={c}/><Breakdown topic={f.topics[3]}/><Breakdown topic={f.topics[4]}/></>:<Breakdown topic={f.topics[index]}/>}
  </>}</TrialResults>
 </div>
}

export function Standards({profile,departments,catalog,session,pick}){
 const {rules,setRules}=usePolicy()
 const {summary}=useDepartmentWork('飞创公司',profile.title,profile.insights)
 const [d]=useState(()=>{try{return department(profile,catalog)}catch{return null}})
 const [state,update]=useState(()=>{
   if(!d)return null
   if(session.has(d.name))return session.get(d.name)
   if(d.signals.department&&rules){
     const {role,requiredJobs,quotas,...applied}=rules
     return {draft:applied,applied,step:0}
   }
   return {draft:preset(d),step:0}
 })
 const [modal,select]=useState('')
 const [job,choose]=useState(0)
 const top=useRef(null)
 if(!d)return <p role="alert">部门岗位与人员汇总不一致，请重新进入人力知识库。</p>
 const {draft:c,applied,step}=state
 const f=facts(d,c)
 const model=profile.insights.department?departmentReport(profile.insights,summary,criteria(f,c)):null
 const change=values=>{
   const next={...state,...values}
   session.set(d.name,next)
   update(next)
 }
 const set=patch=>change({draft:{...c,...patch}})
 const next=i=>{
   change({step:i})
   top.current?.closest('main')?.scrollTo(0,0)
 }
 const open=key=>{choose(0);select(key)}
 const close=()=>select('')
 const pickTemplate=(t,tags)=>change({draft:withOrg(preset(d,t,tags),c)})
 const changed=JSON.stringify(c)!==JSON.stringify(applied??preset(d))
 return <div className="quick" ref={top}>
  <section className="scopeCard">
   <div><div className="crumb"><I name="home" size={17}/>飞创公司</div>
    <button className="chooseBtn" onClick={()=>open('dept')}>{d.name}<span>切换部门 <I name="arrow" size={14}/></span></button></div>
   <div className="factsLite">{[[f.trial?'试算编制':'核定编制',f.quota],['在册人数',d.n],['岗位在岗',d.on]].map(([label,v])=><div key={label}><span>{label}</span><b>{v} <small>人</small></b></div>)}</div>
   {step<2?<button className="viewBtn" onClick={()=>next(step+1)}>{step?'查看组织画像':'核对岗位与人员'} <I name="arrow" size={17}/></button>:
     <button className="viewBtn" disabled={!!applied&&!changed} onClick={()=>{if(model)setRules(criteria(f,c));change({applied:c})}}>{applied&&!changed?'本次已应用':'应用到本次会话'}</button>}
  </section>
  <div className="kb-progress">
   <div>{steps.map((label,i)=><button key={label} aria-label={label} aria-current={step===i?'step':undefined} onClick={()=>next(i)}>
     <b>{i+1}</b>{label}</button>)}</div>
   <span role="status">{changed?'待确认':applied?'本次已应用':'推荐设置'}</span>
   {applied&&changed&&<button onClick={()=>change({draft:applied})}>撤销调整</button>}
   <button onClick={()=>change({draft:preset(d)})}>恢复推荐设置</button>
  </div>
  {step===2?<Preview model={model} f={f} c={c} previous={applied??preset(d)} back={()=>next(1)}/>:
   <Settings {...{model,c,f,step,open,pickTemplate}} editJob={(i,key)=>{choose(i);select(key)}}/>}
  <div className="hint">{model?'应用后，本次工作台中的智能产品部画像同步更新。':'人员与岗位试算仅在本次知识库会话内按部门保留。'}重点工作可单独应用到本次工作台，不修改数据库。</div>
  {modal&&<Modal title={titles[modal]} close={close}>
    <DialogContent modal={modal} initialJob={job} c={c} f={f} set={set} close={close} departments={departments} pick={name=>{close();pick(name)}}/>
  </Modal>}
 </div>
}
