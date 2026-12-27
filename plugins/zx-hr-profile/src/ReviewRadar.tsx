import {useState} from 'react'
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
  const [role,select]=useState('')
  const group=v.groups.find(g=>g.label===role)
  const scores=group?.scores??v.scores
  const toggle=(label:string)=><button type="button" key={label} aria-pressed={(group?.label??'')===label}
    onClick={()=>select(label)}>{label||'综合'}</button>
  return <section className="review360" aria-label="360评价雷达图">
    <div className="rv-box">
      <div className="rv-top">
        <strong>{v.period.endsWith('跟岗反馈')?'跟岗反馈':'六项表现'} · {v.count} 人评价</strong>
        <div role="group" aria-label="对比评价来源">{toggle('')}{v.groups.map(g=>toggle(g.label))}</div>
      </div>
      <div className="rv-main">
        <svg viewBox="0 0 320 218" role="img" aria-label={(group?.label??'综合')+'评分，'+axes.map((a,i)=>a+scores[i]+' 分').join('，')}>
          {[100,80,60,40,20].map(n=><polygon key={n} points={polygon(axes.map(()=>n))} className="rv-grid"/>)}
          {axes.map((name,i)=>{
            const p=point(i,100),s=point(i,116)
            return <g key={name}>
              <line x1="160" y1="109" x2={p.x} y2={p.y} className="rv-grid"/>
              <text x={s.x} y={s.y+4} textAnchor={i%3===0?'middle':i<3?'start':'end'}>{name}</text>
            </g>
          })}
          <polygon points={polygon(v.scores)} className="rv-total" />
          {group&&<polygon points={polygon(scores)} className="rv-peer"/>}
          {scores.map((s,i)=>{const p=point(i,s)
            return <circle key={i} cx={p.x} cy={p.y} r="3.5" className={group?'rv-dot peer':'rv-dot'}/>})}
        </svg>
        <div className="rv-values" aria-live="polite">
          <div className="rv-legend"><span>满分 100</span><b>综合</b>{group?<b>{group.label} {group.count} 人</b>:<span>单项得分</span>}</div>
          {axes.map((label,i)=><div key={label} className="rv-line" data-alert={i===v.diff&&v.gap>=8||v.scores[i]<80}>
            <span>{label}</span><strong>{v.scores[i]}</strong>
            {group?<b>{scores[i]}</b>:<span className="rv-meter"><i style={{width:scores[i]+'%'}}/></span>}
          </div>)}
        </div>
      </div>
      {group&&<div className="rv-opinion">{group.praise?group.label+'认可的表现是'+group.praise+'。建议'+group.suggestion+'。':
        group.label+'评分最高的是'+axes[group.scores.indexOf(Math.max(...group.scores))]+'，最低的是'+axes[group.scores.indexOf(Math.min(...group.scores))]+'。'}</div>}
    </div>
  </section>
}
