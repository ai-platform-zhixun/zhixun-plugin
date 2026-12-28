import {management,bandRange} from './notices.mjs'
import {useState} from 'react'
const gradeLabels=['初级及以下','中级','高级及以上']
const proposal={'产品经理':[1,1,0],'应用工程师':[6,2,2],'算法工程师':[3,2,1],'评测工程师':[0,1,1]}
function checkSet(f,c){
 const alerts=f.topics.slice(0,2).flatMap(t=>t.alerts),ok=f.topics.slice(0,2).flatMap(t=>t.ok)
 return [['岗位设置',['role/']],['岗位编制',['seat/']],['职级配置',['mix','level/','expert/']],['管理人员配比',['management']]].map(([name,keys],index)=>{
  const match=x=>keys.some(key=>x.key.startsWith(key)),issues=alerts.filter(match)
  return {index,name,alerts:issues,state:issues.length?'attention':ok.some(match)?'pass':'off',label:issues.length?issues.length+' 项需关注':ok.some(match)?'达标':index===0?'未配置':'暂无记录'}
 })
}
export function GradeSource({c}){
 return <div className="gradeSource"><b>部门目标　{c.ratio.join('% / ')}%</b></div>
}
export function StandardMatrix({f,c}){
 const {jobs,d,smart,grade,goal,prof}=f
 const planned=smart&&String(c.ratio)==='50,30,20'&&jobs.length===4&&jobs.every(j=>proposal[j.name]?.reduce((n,x)=>n+x,0)===j.quota-j.mg)&&prof===20
 const gap=c.min>goal[1]+(c.scope?goal[2]:0)
 return <section className="standardMatrix">
 <div className="matrixCaption"><h3>{planned?'分岗位职级建议':'各岗位实际配置'}</h3><span>{planned?'目标 / 实际 · 人':'实际人数'}</span></div>
 <div className="matrixRow"><span>岗位</span><span>编制</span><span>管理</span><span>初级</span><span>中级</span><span>高级+</span></div>
 {jobs.map(j=><div className="matrixRow" key={j.name}><span>{j.name}</span><span>{j.quota}</span><span>{j.mg}</span>{j.grades.map((n,i)=><b key={i} className={planned&&proposal[j.name][i]!==n?'variance':''}>{planned?proposal[j.name][i]+' / ':''}{n}</b>)}</div>)}
 <div className="matrixRow"><span>合计</span><span>{f.quota}</span><span>{d.n-prof}</span>{grade.map((n,i)=><b key={i}>{planned?goal[i]+' / ':''}{n}</b>)}</div>
 <p>专业人员 {prof} 人，职级目标 {goal.join(' / ')} 人。{planned?'分岗建议仅用于安排人员。':''}{c.min>0?f.main.name+'要求'+f.type+'至少 '+c.min+' 人。':''}</p>
 {gap&&<p className="variance">单岗下限超过部门对应职级目标 {c.min-goal[1]-(c.scope?goal[2]:0)} 人。</p>}
 </section>
}
function Status({r}){
 return <span className={'flag '+r.state}><i/>{r.label}</span>
}
export function Bars({data,cols}){
 const max=Math.max(1,...data.flatMap(x=>x.slice(1,3)))
 return <div className="orgBars">
 <div className="measureRow heading"><span>{cols[0]}</span><span></span><span className="targetHead">{cols[1]}</span><span className="actualHead">{cols[2]}</span><span>{cols[3]}</span></div>
 {data.map(([name,plan,actual,warn,other],i)=>{
  const diff=actual-plan
  return <div key={name+i} className={'measureRow'+(warn?' variance':'')}><span>{name}</span>
  <span className="pairBars"><i style={{width:100*plan/max+'%'}}/><b style={{width:100*actual/max+'%'}}/></span>
  <span>{plan}</span><b>{actual}</b><strong>{other??(diff>0?'+'+diff:diff===0?'持平':'−'+Math.abs(diff))}</strong></div>
 })}
 </div>
}
export function SettingsSummary({f,c,open}){
 const checks=checkSet(f,c),m=management(f.d,c)
 return <section className="kbChecks"><div className="rowhead"><h2>岗位、编制与职级核对</h2><button onClick={()=>open('org')}>调整组织标准 ›</button></div>
 <div className="kbTiles">{checks.map(r=><button key={r.name} onClick={()=>open(r.index===2?'grade':'org')}>
 <b>{r.name}</b><span>{[c.required.length+' 类必设岗位',f.jobs.length+' 类岗位 · '+f.quota+' 人',f.goal.join(' / ')+' 人',m.known?'上限 '+m.limit+' 人 · 实配 '+m.n+' 人':'暂无数据'][r.index]}</span><Status r={r}/></button>)}</div>
 </section>
}
export function BandChart({d,c}){
 const m=management(d,c)
 if(!m.known)return <p>暂无有效在册人数或管理任职记录。</p>
 const first=Math.max(0,m.tier-2)
 return <div className="bandChart">
 <div className="bandSteps">{[first,first+1,first+2].map(k=><div key={k} className={m.tier===k+1?'presentBand':''}>
   <span>{bandRange(c,k)}</span><b>最多 {c.baseManagers+k*c.increment} 名</b>
 </div>)}</div>
 <div className="bandStats"><span>本期计划 <b>{m.planned} 人</b></span><span>实配 <b>{m.n} 人</b></span><span>管理人员占比 <b>{m.display}</b></span></div>
 <Bars data={m.plan.map((v,i)=>[i?'副职':'正职',v,d.incumbents[i],v!==d.incumbents[i]])} cols={['职务','计划','实配','差额']}/>
 </div>
}
export function OrgSettings({test,props,NumberField}){
 const {d,jobs,topics}=test,{c,set}=props
 const [entry,type]=useState(''),m=management(d,c)
 const extra=c.required.filter(n=>!jobs.some(j=>j.name===n))
 const toggle=name=>set({required:c.required.includes(name)?c.required.filter(x=>x!==name):[...c.required,name]})
 const valid=entry.trim()&&![...c.required,...jobs.flatMap(j=>[j.name,j.fullName])].includes(entry.trim())
 return <div className="rulesEdit">
 <h3>管理人员配比</h3>
 <p>按部门在册人数分档，管理人员只计部门正副职。</p>
 <div className="scaleFields">
 <NumberField {...props} text="首档在册人数上限" k="firstBand" min={1} max={500}/>
 <NumberField {...props} text="后续每档增加人数" k="band" min={1} max={500}/>
 <NumberField {...props} text="首档管理人员上限" k="baseManagers" min={1} max={30}/>
 <NumberField {...props} text="每升一档增加" k="increment" max={10}/>
 </div>
 <BandChart d={d} c={c}/>
 <p className={m.warn?'variance':''}>{m.label}{m.known&&!m.warn&&m.limit>m.n?'。余下 '+(m.limit-m.n)+' 个可用名额不计为缺职。':''}</p>
 <details><summary>调整本期正副职计划</summary>
 <NumberField {...props} text="正职计划" k="chief" max={20}/>
 <NumberField {...props} text="副职计划" k="deputy" max={20}/>
 <p>数据库计划为正职 {d.mgPlan[0]} 人、副职 {d.mgPlan[1]} 人。</p></details>
 <h3>岗位设置</h3>
 <p>选中本部门必须设置的岗位，缺少任何一类时提醒。</p>
 <div className="roleChoices">{[...jobs.map(j=>j.name),...extra].map(n=><button key={n} aria-pressed={c.required.includes(n)} onClick={()=>toggle(n)}>{c.required.includes(n)?'✓ ':''}{n}</button>)}</div>
 <div className="addRole"><input aria-label="补充必设岗位" placeholder="补充必设岗位" maxLength={32} value={entry} onChange={e=>type(e.target.value)}/><button disabled={!valid} onClick={()=>{toggle(entry.trim());type('')}}>加入标准</button></div>
 {extra.length>0&&<p className="variance">尚未设置　{extra.join('、')}</p>}
 <h3>岗位编制 · 试算 {test.quota} 人</h3>
 <p>原核编 {d.jobs.reduce((t,j)=>t+j.quota,0)} 人。逐岗对照在册人数，临时离岗仍占编。</p>
 {jobs.map((j,i)=><NumberField key={j.name} text={j.name} c={{value:c.seats[i]}} k="value" min={1} max={500} set={({value})=>set({seats:c.seats.map((v,k)=>k===i?value:v)})}/>)}
 {topics[0].alerts.filter(a=>a.key.startsWith('seat/')).map(a=><p className="variance" key={a.key}>{a.title}</p>)}
 </div>
}
