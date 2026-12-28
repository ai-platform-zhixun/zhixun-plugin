import { useState } from 'react'
import { Trend } from './OrgInsights'
import { employeeLevels, type EmployeeReading } from './employee-reading'
type Props={x:EmployeeReading}

export function RegistrationRing({x}:Props){
  const n=x.skills.length
  if(!n)return null
  const label=x.counts.map((v,i)=>employeeLevels[i]+' '+v+' 项').join('，')
  return <div className="ep-ring" aria-label={'本人自评，'+label} role="img" title={label}>
    <svg viewBox="0 0 100 100" fill="none" aria-hidden="true"><g strokeWidth="11" transform="rotate(-90 50 50)">
      <circle cx="50" cy="50" r="42" stroke="var(--oi-track)"/>
      {x.counts.map((v,i)=>v>0&&<circle key={i} cx="50" cy="50" r="42" stroke={'var(--ring'+i+')'}
        pathLength="100" strokeDasharray={Math.max(.1,v*100/n-1.2)+' 100'} strokeDashoffset={-x.counts.slice(0,i).reduce((a,b)=>a+b,0)*100/n}/>)}
    </g></svg><span><b>{x.counts[0]+x.counts[1]}</b>熟练及以上</span>
  </div>
}

export function YearTrack({x,mini=false}:Props&{mini?:boolean}){
  const list=x.annual.slice(0,mini?3:6).reverse()
  if(!list.length)return <small>暂无年度考核</small>
  return <div className="ep-years" data-mini={mini} aria-label="年度绩效">
    {list.map(r=><span key={r.year} title={r.year+' 年 · '+r.period+' · '+r.result}>
      <b>{r.result}</b><i/>{r.year}{!mini&&<small>{r.period}</small>}
    </span>)}
  </div>
}

export function EmployeeSkills({x}:Props){
  const [level,select]=useState('')
  const [expanded,setExpanded]=useState(false)
  const list=x.skills.filter(s=>!level||s.level===level)
  if(!list.length)return <p>尚无本人登记的能力。</p>
  return <div className="ep-skills">
    <div>
      <div className="ep-choices" role="group" aria-label="按本人自评筛选">
        {['',...employeeLevels].map((k,i)=>{
          const n=i?x.counts[i-1]:x.skills.length
          return <button key={k} disabled={!n} aria-pressed={k===level} onClick={()=>{select(k);setExpanded(false)}}>{k||'全部'} {n}</button>
        })}
      </div>
      <div className="ep-list">
        {list.slice(0,expanded?list.length:5).map((s,i)=><div key={i}><span><b>{s.name}</b>
          <small>{[s.kind,s.active?'现岗使用':'',s.last&&'最近使用 '+s.last].filter(Boolean).join(' · ')}</small></span>
          <span>{s.level}{s.months!=null&&<small>{s.months} 个月</small>}</span></div>)}
      </div>
      {list.length>5&&<button className="ep-link" onClick={()=>setExpanded(!expanded)}>{expanded?'收起登记':'查看全部 '+list.length+' 项登记'}</button>}
    </div>
    <div className="ep-field">
      {x.coverage?<><h4>本部门同岗使用登记</h4><small>同岗 {x.coverage.total} 人，含本人 · 岗位必需及优先能力</small>
        {x.coverage.entries.map(e=><div className="ep-bar" key={e.name}><span>{e.name}</span>
          <i><i style={{width:100*e.number/x.coverage!.total+'%'}}/></i><b>{e.number} 人</b></div>)}</>:
        <><h4>本人登记分布</h4>{x.counts.map((v,i)=><div key={i} className="ep-bar"><span>{employeeLevels[i]}</span><i><i style={{width:100*v/x.skills.length+'%'}}/></i><b>{v} 项</b></div>)}</>}
    </div>
  </div>
}

export function Radar({x}:Props){
  const [active,show]=useState(0)
  const {radar,feedback}=x
  if(!radar.length)return feedback.length?<div className="ep-list">{feedback.map((f,i)=><div key={i}>
    <span>{f.轮次} · {f.能力}</span><span>{f.来源} {Number(f.组均值).toFixed(1)} 分</span>
  </div>)}</div>:<p>暂无可展示的协作评价。</p>
  const point=(i:number,r:number)=>{
    const angle=i*Math.PI*2/radar.length
    return [192+r*Math.sin(angle),126-r*Math.cos(angle)]
  }
  const polygon=(value:(p:typeof radar[number])=>number)=>radar.map((p,i)=>point(i,value(p)*18).join(',')).join(' ')
  const series=['manager','peer'] as const
  return <div className="ep-radar">
    <svg role="img" aria-label={feedback[0].轮次+'上级与同事评价，满分 5 分'} viewBox="0 0 384 252">
      {[1,2,3,4,5].map(n=><polygon key={n} points={polygon(()=>n)} stroke="var(--od-line)" fill="none"/>)}
      {radar.map((p,i)=>{
        const [x,y]=point(i,90),[tx,ty]=point(i,111)
        return <g key={i} onMouseEnter={()=>show(i)}>
          <line x1={192} y1={126} x2={x} y2={y} stroke="var(--od-line)"/>
          <text x={tx} y={ty+5} fontSize="14" textAnchor={tx<185?'end':tx>199?'start':'middle'} fill={active===i?'var(--oi-blue)':'currentColor'}>{p.name}</text>
        </g>
      })}
      {series.map(key=><g key={key} style={{color:key==='manager'?'var(--oi-blue)':'var(--oi-green)'}}>
        <polygon points={polygon(p=>p[key])} stroke="currentColor" strokeWidth={2.2} fill="currentColor" fillOpacity=".12"/>
        {radar.map((p,i)=>{
          const [cx,cy]=point(i,p[key]*18)
          return <circle key={i} cx={cx} cy={cy} r={active===i?5:3.5} stroke="var(--surface)" fill="currentColor" onMouseEnter={()=>show(i)}>
            <title>{p.name} · {key==='manager'?'上级':'同事'} {p[key].toFixed(1)}</title>
          </circle>
        })}
      </g>)}
    </svg>
    <div className="ep-scores"><small><span>满分 5 分</span><b>上级</b><b>同事</b></small>
      {radar.map((p,i)=><button key={i} aria-pressed={active===i} onFocus={()=>show(i)} onMouseEnter={()=>show(i)} onClick={()=>show(i)}>
        <span>{p.name}</span><b>{p.manager.toFixed(1)}</b><b>{p.peer.toFixed(1)}</b>
      </button>)}
    </div>
  </div>
}

export function Effort({x,mini=false}:Props&{mini?:boolean}){
  const points=x.hours.slice(-6).map(({month,rate}):[string,number|null]=>[month,rate])
  if(mini)return <Trend points={points} mini/>
  const now=x.latest
  if(!now)return <p>暂无已核工时。</p>
  return <div className="ep-split"><div>
    <h4>近六个月投入率</h4><Trend points={points}/>
  </div><div className="ep-field">
    <h4>{now.month} 工时去向</h4><small>核实 {now.total??'—'} 小时 · 已含加班 {now.overtime??'—'} 小时</small>
    {!!x.uses.length&&<div className="ep-usage">{x.uses.map(([name,v],i)=><i key={name} title={name+' '+v+' 小时'}
      style={{flex:v,background:'var(--ring'+i%4+')'}}/>)}</div>}
    {x.uses.map(([name,v],i)=><div className="ep-pair" key={name}><span><i style={{background:'var(--ring'+i%4+')'}}/>{name}</span><b>{v} 小时</b></div>)}
    {!x.uses.length&&<p>分类工时尚未核平。</p>}
  </div></div>
}

export function Pulse({x}:Props){
  const percent=(value:number)=>(value-1)*25+'%'
  if(!x.pulse.length)return <p>暂无核准回访。</p>
  const compare=x.pulse.some(r=>r.before!==null)
  return <div className="ep-split"><div className="ep-pulse">
    <div><small>回访主题</small><span>{[1,2,3,4,5].map(n=><small key={n}>{n}</small>)}</span><small>{compare?'变化':'本期'}</small></div>
    {x.pulse.map(r=>{
      const diff=r.before===null?null:r.after!-r.before
      return <div key={r.name} aria-label={r.name+'，上期 '+(r.before??'无')+'，本期 '+r.after}>
        <span>{r.name}</span><i>{r.before!==null&&<>
          <span style={{left:percent(Math.min(r.before,r.after!)),width:25*Math.abs(diff!)+'%'}}/>
          <b title={'上期 '+r.before} style={{left:percent(r.before)}}/></>}
          <b title={'本期 '+r.after} style={{left:percent(r.after!)}}/></i>
        <span>{diff===null?(compare?'—':r.after):diff===0?'持平':(diff>0?'+':'')+diff}</span>
      </div>
    })}
  </div><div className="ep-field"><h4>具名管理回访</h4>
    <div className="ep-legend">{compare&&<span>上期 {x.before}</span>}<span>本期 {x.after}</span></div>
    {x.visit?.回访纪要&&<p>{x.visit.回访纪要}</p>}
    <small>每项 1 至 5 分，分数越高越认同</small></div></div>
}
