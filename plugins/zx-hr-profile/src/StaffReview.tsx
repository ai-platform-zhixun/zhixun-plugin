import {useState,useRef} from 'react'
import {I} from './Charts'
import {InsightLogo} from './InsightLogo'
import type {Panel,Report,Row} from './department-report'
import {staffPanels} from './staff-panels'
import {add,percent} from './staff-rules'

const palette=['#2979ee','#00ae9d','#8dbdff','#6794c8']
export function Ring({rows,unit='人'}:{rows:Row[];unit?:string}){
 const total=add(rows.map(r=>r[1]))
 let start=0
 if(!total)return <p>按部门汇总，小样本分组已隐藏</p>
 return <div className="pf-ring">
   <svg viewBox="0 0 160 160" aria-hidden="true">
    {rows.map(([label,v],i)=>{
      const arc=360*v/total,angle=start
      start+=arc
      if(!v)return null
      const radius=63,unit=2*Math.PI*radius
      return <circle key={label} cx="80" cy="80" r={radius} fill="none" strokeWidth="20" stroke={palette[i]}
        strokeDasharray={Math.max(.5,unit*v/total-(v===total?0:3))+' '+unit} transform={'rotate('+(angle-90)+' 80 80)'}/>
    })}
    <text x="80" y="81" fontSize="23" fill="currentColor" textAnchor="middle" fontWeight="650">{total}</text>
    <text x="80" y="101" fontSize="12" fill="currentColor" textAnchor="middle">{unit==='人'?'合计人数':'所需技能'}</text>
   </svg>
   <div>{rows.map(([l,v],i)=><div key={l}><i style={{background:palette[i]}}/>{l}<b>{v} {unit}</b><span>{percent(v,total)}</span></div>)}</div>
 </div>
}
function Waterfall({rows}:{rows:Row[]}){
 let current=0
 const bars=rows.map(([name,v],i)=>{
   const edge=i===0||i===rows.length-1
   const base=edge?0:current
   current=base+v
   return {name,v,edge,base,end:current}
 })
 const max=Math.max(1,...bars.map(b=>b.end))
 return <div className="pf-water">{bars.map(({name,v,edge,base,end},i)=><div key={i}>
   <div style={{bottom:Math.min(base,end)*100/max+'%',height:Math.abs(v)*100/max+'%',background:edge?palette[0]:v<0?'#cc6522':palette[1]}}>
     <b>{!edge&&v>0?'+':''}{v}</b>
   </div>
   <span>{name}</span>
 </div>)}</div>
}
function Evidence({p,pick}:{p:Panel;pick?:(name:string)=>void}){
 const {kind,rows,labels}=p
 if(!rows.length&&p.id!=='mix')return <p>本期无适用记录</p>
 if(kind==='ring')return <Ring rows={rows}/>
 if(p.id==='flow')return <Waterfall rows={rows}/>
 if(kind==='heat'||kind==='table'){
   const max=Math.max(1,...rows.flatMap(([, ...v])=>v))
   return <table className="pf-matrix"><thead><tr><th>{kind==='heat'?'从业年限':'职责'}</th>{labels.map(l=><th key={l}>{l}</th>)}</tr></thead>
    <tbody>{rows.map(([l,...values])=><tr key={l}><th>{l}</th>{values.map((v,i)=><td key={i} style={kind==='heat'?{
      backgroundColor:'rgba(32,108,220,'+(v ? .14+.84*v/max : .04)+')',color:v/max>.48?'white':undefined}:undefined}>
      {p.id==='fit'&&i===1&&!v?'未设置':v}</td>)}</tr>)}</tbody></table>
 }
 const stacked=kind==='stack',colors=stacked?['#138f84','#286ac9',...(labels.length===4?['#365c9c']:[]),'#94c0ff']:palette
 const max=Math.max(1,...rows.map(([, ...v])=>add(v)))
 return <div className="pf-bars">{stacked&&<div className="pf-legend">{labels.map((l,i)=><span key={l}><i style={{background:colors[i]}}/>{l}</span>)}</div>}
   {rows.map(([l,...v])=>{
     const parts=<><span>{l}</span><div>{v.map((n,i)=>n>0&&<b key={i} style={{width:100*n/max+'%',background:colors[i],color:stacked&&i===colors.length-1?'#122844':'white'}} title={labels[i]+' '+n+' 人'}>{n}</b>)}</div></>
     return stacked&&pick?<button key={l} type="button" aria-label={'筛选'+l} onClick={()=>pick(l)}>{parts}</button>:<div key={l}>{parts}</div>
   })}
 </div>
}

export function StaffCard({p,pick}:{p:Panel;pick?:(name:string)=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const warn=!!p.keys.length
 const icons:Record<string,string>={ages:'columns',tenure:'people',pipeline:'trend',education:'degree',origins:'link',fit:'table',flow:'compare',mix:'grid'}
 return <article className="pf-card" data-item={p.id} data-problem={warn}>
  <header><I k={icons[p.id]}/><h3>{p.name}</h3><span>{p.detail?.[1]}</span></header>
  <h4>{p.title}</h4>
  <figure aria-label={p.name+'依据'}><Evidence p={p} pick={pick}/>{p.comparison&&<div className="pf-check">{p.comparison.map(([label,n])=><span key={label}>{label}<b>{n} 人</b></span>)}</div>}</figure>
  {warn&&<div className="pf-alert"><strong><InsightLogo size={23}/>智询洞察</strong><p>{p.analysis}</p><p><b>建议　</b>{p.advice}</p></div>}
  <footer><span>{p.fact}</span><button onClick={()=>dialog.current?.showModal()}>分析与标准 <I k="right" s={15}/></button></footer>
  <dialog ref={dialog} aria-label={p.name+'分析与标准'} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
    <section><header><h3>{p.name}</h3><button aria-label="关闭" onClick={()=>dialog.current?.close()}><I k="x"/></button></header>
      <h4>人力知识库标准</h4><p>{p.detail?.[0]}</p>
      <h4><InsightLogo size={24}/>智询分析</h4><p>{p.analysis}</p>
      <h4>管理建议</h4><p>{p.advice}</p>
    </section>
  </dialog>
 </article>
}

export function StaffReview({model}:{model:Report}){
 const [filter,select]=useState('')
 const {s,d,c}=model
 const items=model.items.filter(p=>p.tab===2)
 const visible=filter?staffPanels(s,d,c,filter):items
 const staff=s.department!.staff
 const decade=add(staff.tenure.map(t=>t[5]))
 const issue=items.filter(p=>p.keys.length)
 const groups=Array.from(new Set(items.map(p=>p.area)))
 const pick=(name:string)=>select(filter===name?'':name)
 return <div className="pf-review">
   <section className="pf-summary" aria-label="人员配置摘要">
     <div><strong>{issue.length?'人员配置有 '+issue.length+' 项需关注':'近三年入集团的 '+d.fresh+' 人中，'+decade+' 人已从业满十年'}</strong>
      <p>{issue.length?issue.map(p=>p.title).join('，'):items[2].title+'。结合岗位经历判断专业接续情况。'}</p>
     </div>
     <div>{[['在册人员',d.policy.count],['专业人员',d.prof],['近三年加入',percent(d.fresh,d.prof)]].map(([label,value])=><span key={label}>{label}<b>{value}</b></span>)}</div>
   </section>
   {groups.map((area,i)=><section className="pf-section" key={area}>
    <div><h2>{area}</h2>
     {!i&&<div className="pf-filter" aria-label="按岗位筛选前四项">{['',...d.jobs.map(j=>j.name)].map(j=><button key={j} aria-pressed={filter===j} onClick={()=>pick(j)}>{j||'全部门'}</button>)}</div>}
     {i===1&&<span>{filter||'全部门'} · 专业人员</span>}
    </div>
    <div className="pf-grid">{visible.filter(p=>p.area===area).map(p=><StaffCard p={p} key={p.id} pick={pick}/> )}</div>
   </section>)}
 </div>
}
