import {useState} from 'react'
import type {Data} from './analysis'
import geo from './china-map.json'
import {destinations,cityPoint} from './destinations'

const p=geo.projection
const base=geo.provinces.map((a,i)=><path key={i} d={a.paths.join(' ')} fillRule="evenodd"/>)
export function TravelMap({x}:{x:Data}){
  const [annual,update]=useState(false)
  const [choice,select]=useState('')
  const items=destinations(x,annual)
  const active=items.find(a=>a.city===choice)??items[0]
  const unit=x.person?' 次':' 人次',days=x.person?' 天':' 人天'
  if(!x.facts?.destinations)return null
  return <section className="hr-travel" aria-label="出差目的地">
    <header><strong>出差目的地</strong>
      <span>{items.length} 个城市 · {items.reduce((n,a)=>n+a.visits,0)}{unit} · {items.reduce((n,a)=>n+a.days,0)}{days}</span>
      <div>{['11 月','1—11 月'].map((period,i)=><button key={period} type="button"
        aria-pressed={annual===!!i} onClick={()=>{update(!!i);select('')}}>{period}</button>)}</div>
    </header>
    {!active?<p>本期无出差记录。{!annual&&destinations(x,true).length>0&&<button onClick={()=>update(true)}>查看年内行程</button>}</p>:
      <div className="travel-body">
        <svg viewBox={geo.viewBox.join(' ')} aria-label="出差城市分布" role="group">
          <g className="travel-land">{base}</g>
          {items.map(item=>{
            const pt=cityPoint[item.city]
            if(!pt)return null
            const x0=(pt[0]-p.minLng)*p.kx*p.scale+p.offsetX,y=(p.maxLat-pt[1])*p.scale+p.offsetY
            const radius=6+Math.sqrt(item.visits/items[0].visits)*11
            return <g key={item.city} transform={'translate('+x0+' '+y+')'} role="button" tabIndex={0}
              aria-label={item.city+' '+item.visits+unit} aria-pressed={active===item} className="travel-dot"
              onClick={()=>select(item.city)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(item.city)}}}>
              <title>{item.city} · {item.visits}{unit}</title>
              <circle r={radius+6} opacity=".2"/><circle r={radius} stroke="white" strokeWidth="2.5"/>
            </g>
          })}
          {cityPoint[active.city]&&<text x="125" y="640">{active.city} · {active.visits}{unit}</text>}
        </svg>
        <div className="travel-data">
          <div className="travel-details" aria-live="polite"><strong>{active.city}　{active.visits}{unit}</strong> · {active.days}{days}
            <div>{[...active.purposes].sort((a,b)=>b[1]-a[1]).map(([k,n])=>k+' '+n+unit).join('、')}</div>
          </div>
          <div className="travel-list">{items.map(a=>
            <button type="button" key={a.city} aria-pressed={a===active} onClick={()=>select(a.city)}>
              {a.city}<i><b style={{width:(100*a.visits/items[0].visits)+'%'}}/></i><span>{a.visits}</span>
            </button>)}</div>
        </div>
      </div>}
  </section>
}
