import {axes, type Review} from './review360'

const point=(i:number,score:number)=>{
  const angle=i*Math.PI/3
  const radius=score*.86
  return {x:160+Math.sin(angle)*radius,y:109-Math.cos(angle)*radius}
}
const polygon=(values:readonly number[])=>values.map((s,i)=>{
  const {x,y}=point(i,s)
  return x.toFixed(2)+','+y.toFixed(2)
}).join(' ')

export function ReviewRadar({review:v}:{review:Review}){
  return <section className="review360" aria-label="360评价雷达图">
    <div className="rv-top">
      <strong>360评价 · {v.overall} 分</strong>
      <span>{v.count} 人评价 · {v.period.split(' · ')[0]}{v.period.endsWith('跟岗反馈')?' · 跟岗反馈':''}</span>
      <span className="rv-guide">虚线为综合评分 · 满分 100</span>
    </div>
    <div className="rv-main">
      {['上级','同级','下级'].map(label=>{
        const g=v.groups.find(t=>t.label===label)
        if(!g)return <div className="rv-role" key={label}><strong>{label}评价</strong><p className="rv-empty">本轮无适用的{label}评价</p></div>
        return <div className="rv-role" key={label} data-role={label} data-count={g.count}>
          <div className="rv-heading"><strong>{label}评价</strong><span>{g.count} 人</span></div>
          <svg viewBox="0 -7 320 232" role="img" aria-label={label+'评分，'+axes.map((a,i)=>a+g.scores[i]+' 分').join('，')}>
            {[100,80,60,40,20].map(n=><polygon key={n} points={polygon(axes.map(()=>n))} className="rv-grid"/>)}
            {axes.map((name,i)=>{
              const p=point(i,100),s=point(i,114)
              return <g key={name}>
                <line x1="160" y1="109" x2={p.x} y2={p.y} className="rv-grid"/>
                <text x={s.x} y={s.y+(i%3===0?4:-2)} textAnchor={i%3===0?'middle':i<3?'start':'end'}>{name}
                  <tspan className="rv-score" dx={i%3===0?5:0} x={i%3===0?undefined:s.x} dy={i%3===0?0:15}>{g.scores[i]}</tspan>
                </text>
              </g>
            })}
            <polygon points={polygon(g.scores)} className="rv-peer"/>
            <polygon points={polygon(v.scores)} className="rv-total"/>
            {g.scores.map((s,i)=>{const p=point(i,s)
              return <circle key={i} cx={p.x} cy={p.y} r="3.5" className="rv-dot"><title>{axes[i]} {s} 分</title></circle>})}
          </svg>
          <div className="rv-opinion"><small>{g.original?'上级评语原文':label+'意见归纳'}</small>
            {g.original?<q>{g.original}</q>:g.summary}
          </div>
        </div>
      })}
    </div>
    <div className="rv-values">{axes.map((label,i)=><div key={label} className="rv-line" data-alert={i===v.diff&&v.gap>=8||v.scores[i]<80}>
      {label} <strong>{v.scores[i]}</strong>
    </div>)}</div>
  </section>
}
