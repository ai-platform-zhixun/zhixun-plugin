import { useState } from 'react'
import type { Personality } from './employee-personality'
import type { EmployeeReading } from './employee-reading'

export function PreferenceLabels({result}:{result:Personality}){
  return <span className="ep-labels"><small>性格测评</small>
    {result.tags.length?result.tags.map(tag=><b key={tag}>{tag}</b>):<small>未呈现明显偏好</small>}
  </span>
}

function Workplace({result}:{result:Personality}){
  const [current,select]=useState(result.primary)
  const axis=result.axes[current]
  return <div className="ep-field ex-measure">
    <h4>性格测评<small>{result.day} · 演示数据</small></h4>
    <div className="ex-scale"><span>个性特质</span><span>1 — 9 分</span><span>报告等级</span></div>
    {result.axes.map((a,i)=><button type="button" key={a.name} className="ex-scale" data-grade={a.tag}
      aria-pressed={i===current} onFocus={()=>select(i)} onClick={()=>select(i)} title={a.description}>
      <span>{a.name}</span><span><i><i style={{width:a.value*100/9+'%'}}/></i><b>{a.value}</b></span><span>{a.tag}</span>
    </button>)}
    <div className="ep-explain" aria-live="polite"><b>{axis.name}</b>{axis.description}</div>
  </div>
}

function Factors({result}:{result:Personality}){
  const [index,select]=useState(result.primary)
  const {axes}=result
  const focus=axes[index]
  const point=(i:number,r:number)=>{
    const angle=i*2*Math.PI/5
    return [145+Math.sin(angle)*r,124-Math.cos(angle)*r]
  }
  const shape=(level?:number)=>axes.map((a,i)=>point(i,17*(level??a.value)).join(',')).join(' ')
  return <div className="ep-field ep-five">
    <h4>五因素性格测评<small>{result.day}</small></h4>
    <div className="ep-axes">
      <svg role="img" aria-label={'性格测评，满分 5 分。'+axes.map(a=>a.name+' '+a.value.toFixed(1)).join('，')} viewBox="0 0 290 240">
        {[1,2,3,4,5].map(n=><polygon key={n} points={shape(n)} stroke={n===3?'var(--oi-muted)':'var(--od-line)'} strokeDasharray={n===3?'3 3':undefined} fill="none"/>)}
        {axes.map((a,i)=>{
          const [x,y]=point(i,85),[tx,ty]=point(i,109)
          return <g key={a.name}>
            <line x1="145" y1="124" x2={x} y2={y} stroke="var(--od-line)"/>
            <text x={tx} y={ty+5} textAnchor="middle" fill={index===i?'var(--oi-blue)':'currentColor'} fontSize="14">{a.name}</text>
          </g>
        })}
        <polygon points={shape()} fill="var(--oi-blue)" fillOpacity=".17" stroke="var(--oi-blue)" strokeWidth="2.4"/>
        {axes.map((a,i)=>{
          const [x,y]=point(i,a.value*17)
          return <circle key={i} cx={x} cy={y} r={index===i?5.5:4} fill="var(--oi-blue)" stroke="var(--surface)" strokeWidth="1.6"
            onMouseEnter={()=>select(i)}><title>{a.name} {a.value.toFixed(1)} 分</title></circle>
        })}
      </svg>
      <div className="ep-factor-list">{axes.map((a,i)=>
        <button key={a.name} aria-pressed={index===i} onClick={()=>select(i)} onFocus={()=>select(i)}>
          <span>{a.name}</span><b>{a.value.toFixed(1)}</b>
        </button>)}</div>
    </div>
    <div className="ep-explain" aria-live="polite"><b>{focus.tag||focus.name}</b>{focus.description}</div>
    <small>每项 1–5 分，虚线为中点 3。分数为合成示例，未经本人作答。</small>
  </div>
}

function Ratings({x}:{x:EmployeeReading}){
  const {feedback,gap}=x
  const groups=['上级','同事','下级'].filter(source=>feedback.some(r=>r.来源===source))
  const [selected,select]=useState(gap?.name??feedback[0]?.能力)
  const items=[...new Set(feedback.map(r=>r.能力))]
  const rounds=[...new Set(feedback.map(r=>r.轮次))]
  if(!items.length)return <div className="ep-ratings"><h4>360° 协作评价</h4>
    <p>暂无符合展示条件的分组反馈。本人偏好无法代替合作方的意见。</p></div>
  const unique=new Set(feedback.map(r=>JSON.stringify([r.能力,r.来源]))).size===feedback.length
  if(rounds.length!==1||!unique)return <div className="ep-ratings"><h4>360° 协作评价</h4>
    <div className="ep-list">{feedback.map((f,i)=><div key={i}><span>{f.轮次} · {f.能力}</span><b>{f.来源} {Number(f.组均值).toFixed(1)} 分</b></div>)}</div></div>
  return <div className="ep-ratings" data-count={groups.length}>
    <h4>360° 协作评价<small>{rounds[0]} · 满分 5 分</small></h4>
    <div className="ep-rate-head"><span>行为维度</span>{groups.map(g=><b key={g}>{g}</b>)}</div>
    {items.map(name=><button className="ep-rate" key={name} aria-pressed={name===selected} onClick={()=>select(name)} onFocus={()=>select(name)}>
      <span>{name}</span>
      {groups.map(g=>{
        const score=feedback.find(r=>r.能力===name&&r.来源===g)?.组均值
        return <span key={g} aria-label={g+(score?' '+score+' 分':'无可见值')}>
          {score?<><i aria-hidden="true"><i style={{width:Number(score)*20+'%'}}/></i><b>{Number(score).toFixed(1)}</b></>:'—'}
        </span>
      })}
    </button>)}
    <div className="ep-comments" aria-live="polite">{groups.map(g=>{
      const r=feedback.find(f=>f.能力===selected&&f.来源===g)
      return r&&<div key={g}><b>{g} · {r.人数} 人</b><span>{r.行为反馈||'仅有评分'}</span></div>
    })}</div>
  </div>
}

export function PersonalityPanel({x,result}:{x:EmployeeReading;result:Personality}){
  return <div className="ep-personality">
    <div className="ep-split">{result.report?<Workplace result={result}/>:<Factors result={result}/>}<Ratings x={x}/></div>
    {!result.report&&x.style.length>0&&<div className="ep-observation"><h4>主管工作观察<small>{x.example?.观察日}</small></h4>
      <div>{x.style.map(r=><span key={r.情境}><small>{r.情境}</small><b>{r.观察结果}</b></span>)}</div>
      {x.example?.具体行为&&<p>{x.example.具体行为}</p>}
    </div>}
  </div>
}
