import { useState } from 'react'
import { I } from './Charts'
import { type leaderView, sign, type CompareRow } from './leader'
import type { Reading, Bars } from './executive-reading'
import { departments, units, monthly, type Series } from './reading-examples'

type View=NonNullable<ReturnType<typeof leaderView>>

export function Trace({view}:{view:View}){
  const points=view.series.slice().reverse()
  const lo=Math.min(...points.map(m=>m.daily))
  const hi=Math.max(...points.map(m=>m.daily))
  const xy=points.map((m,i)=>[12+308*i/(points.length-1||1),hi===lo?49:73-48*(m.daily-lo)/(hi-lo)])
  if (points.length<2) return null
  const path='M'+xy.map(p=>p.join(',')).join(' L')
  return <div className="lb-trace" aria-label="日均工时走势">
    <div><span>日均工时</span><b>{view.now.daily.toFixed(2)} <small>小时</small></b></div>
    <svg viewBox="0 0 332 102" role="img" aria-label={points.map(m=>m.key+' '+m.daily.toFixed(2)+' 小时').join('，')}>
      {[25,49,73].map(y=><path key={y} d={'M12 '+y+' H320'} stroke="var(--grid)" strokeDasharray="3 5"/>)}
      <path d={path+' L320 79 H12Z'} fill="var(--rd-wash)"/>
      <path d={path} fill="none" stroke="var(--lb-accent)" strokeWidth="2.6" strokeLinejoin="round"/>
      {xy.map(([a,b],i)=><g key={i}><circle cx={a} cy={b} r={i===xy.length-1?4.6:3.2} fill="var(--surface)" stroke="var(--lb-accent)" strokeWidth="1.5"/>
        <text x={a} y={b-10} fill="var(--ink)" fontSize="12" fontWeight="600" textAnchor="middle">{points[i].daily.toFixed(2)}</text>
        <text x={a} y="98" fontSize="12" fill="var(--lb-quiet)" textAnchor="middle">{+points[i].key.slice(-2)}月</text></g>)}
    </svg>
  </div>
}

export function Comparison({view,enter,show}:{view:View;enter:(path:number[])=>void;show:()=>void}){
  const [more,expand]=useState(false)
  const {rows,reference,refLabel,byScope}=view
  const difference=(row:CompareRow)=>{
    const ref=view.person?row.benchmark:reference
    return ref==null?null:+(row.rate-ref).toFixed(1)
  }
  const limit=Math.max(0.1,...rows.map(r=>Math.abs(difference(r)??0)))
  const shown=more?rows:rows.slice(0,7)
  return <section className="lb-compare">
    <div className="lb-cap"><strong>{byScope?'同月投入对比':'近期投入对比'}</strong>
      <button className="ix-metric-details" onClick={show}>计算依据 <I k="right" s={14}/></button></div>
    <div className="lb-legend">折算饱和度 · 每个有效工作日按 7 小时
      {reference!=null&&<span>{view.person?'本期部门中位数':refLabel} {reference.toFixed(1)}%</span>}</div>
    <div className="lb-table">
    {shown.map(row=>{
      const gap=difference(row)
      const scale=48/limit
      const target=row.path
      return <button key={row.detail+row.label} className="ix-benchmark-row" title={row.detail}
        onClick={()=>target?enter(target):show()} aria-label={row.detail+'，折算 '+row.rate.toFixed(1)+'%，'+(target?'进入洞察':'查看口径')}>
        <span>{row.label}</span>
        <span className="lb-track">{gap!=null?<><i className={gap>0?'positive':'negative'} style={{left:(50+Math.min(0,gap)*scale)+'%',width:Math.abs(gap)*scale+'%'}}/><u/></>:null}</span>
        <b>{row.rate.toFixed(1)}%</b>
        <em>{gap==null?'暂无参照':gap===0?'持平':sign(gap)+Math.abs(gap).toFixed(1)}</em>
        <I k={target?'right':'report'} s={14}/>
      </button>
    })}
    </div>
    <div className="lb-legend">{reference==null?'缺少可比记录':<span>与{refLabel}相差的百分点　·　左低右高</span>}
      {rows.length>7&&<button onClick={()=>expand(!more)}>{more?'收起':'全部 '+rows.length+' 项'}</button>}</div>
  </section>
}

export function BarsChart({values,unit='人',open,mark,baseline}:{values:Bars;unit?:string;mark?:string;baseline?:number;open?:(index:number)=>void}){
  const top=Math.max(1,...values.map(([,n])=>n))
  const range=baseline?Math.max(.1,...values.map(([,n])=>Math.abs(n-baseline))):0
  return <div className="rd-bars">
    {values.map(([key,n],index)=>{
      const delta=baseline==null?null:+(n-baseline).toFixed(1)
      const bar=delta==null?{width:n/top*100+'%'}:
        {left:(50+Math.min(delta,0)*48/range)+'%',width:Math.abs(delta)*48/range+'%'}
      const row=<><span>{key}</span>
        <span className="lb-track"><i className={delta!=null&&delta<0?'negative':''} style={bar}/>{baseline!=null&&<u/>}</span>
        <strong>{unit==='%'?n.toFixed(1):n}{unit}</strong>
        {delta!=null&&<small>{delta?sign(delta)+Math.abs(delta).toFixed(1):'持平'}</small>}</>
      return open?<button key={key} data-mark={key===mark} onClick={()=>open(index)}>{row}</button>:<div key={key} data-mark={key===mark}>{row}</div>
    })}
  </div>
}

function Radar({skills}:{skills:Bars}) {
  const point=(i:number,n:number)=>{
    const a=i*Math.PI*2/skills.length
    return [155+Math.sin(a)*n,94-Math.cos(a)*n]
  }
  const polygon=(n?:number)=>skills.map(([,v],i)=>point(i,(n??v)*22).join(',')).join(' ')
  return <figure className="rd-radar">
    <svg viewBox="0 0 310 182" role="img" aria-label={skills.map(([t,v])=>t+' '+v+' 级').join('，')}>
      {[1,2,3].map(n=><polygon key={n} fill="none" stroke="var(--lb-edge)" points={polygon(n)}/>)}
      {skills.map(([t],i)=>{
        const [x,y]=point(i,66),[tx,ty]=point(i,83)
        return <g key={t}><path d={'M155 94 L'+x+' '+y} stroke="var(--lb-edge)"/>
          <text x={tx} y={ty+4} fill="var(--ink)" textAnchor={i===1?'start':i===4?'end':'middle'} fontSize="12">{t}</text></g>
      })}
      <polygon points={polygon()} fill="var(--lb-accent)" fillOpacity="0.14" stroke="var(--lb-accent)" strokeWidth="2"/>
      {skills.map(([t,v],i)=><circle key={t} cx={point(i,v*22)[0]} cy={point(i,v*22)[1]} r="3" fill="var(--lb-accent)"/>)}
    </svg>
    <figcaption>0 未经历　1 跟岗　2 协助完成　3 独立完成</figcaption>
  </figure>
}

export function History({series,children,title}:{series:Series[];children?:React.ReactNode;title:string}){
  const [period,months]=useState(12)
  const [key,choose]=useState(children?'比较':series[0].label)
  const [cursor,read]=useState(11)
  const metric=series.find(s=>s.label===key)
  const values=metric?.values.slice(-period)??[]
  const unit=metric?.unit??(key==='饱和度'?'%':'人')
  const min=Math.min(...values),range=Math.max(1,Math.max(...values)-min)
  const points=values.map((v,i)=>[5+i*90/(period-1),75-(v-min)*55/range])
  return <div className="rd-time">
    <div className="rd-links">
      <b>{title}</b><select aria-label={title+'指标'} value={key} onChange={e=>choose(e.target.value)}>
        {children&&<option value="比较">{title}比较</option>}
        {series.map(t=><option key={t.label}>{t.label}</option>)}
      </select>
      {metric&&[6,12].map(m=><button key={m} aria-pressed={period===m}
        onClick={()=>{months(m);read(i=>Math.max(12-m,i))}}>{m} 个月</button>)}
    </div>
    {metric?<><div className="rd-trend-current"><b>{metric.values[cursor].toLocaleString('zh-CN')} <small>{unit}</small></b>
      <span>{period===12?'截至 11 月，年内':'截至 11 月，近半年'}{metric.values[11]<values[0]?'减少':'增加'} {Math.abs(+(metric.values[11]-values[0]).toFixed(2))} {unit==='%'?'个百分点':unit}</span></div><div className="rd-trend" role="group" aria-label={key+'月度趋势'}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={points.map(p=>p.join(',')).join(' ')} stroke="var(--lb-accent)" vectorEffect="non-scaling-stroke" strokeWidth="2" fill="none"/>
      </svg>
      {points.map(([left,top],i)=>{
        const idx=i+12-period
        const label=(idx?'2026 年 '+idx:'2025 年 12')+' 月'
        return <button key={idx} style={{left:left+'%',width:90/(period-1)+'%'}} aria-pressed={idx===cursor}
          aria-label={label+' '+values[i]+unit} onClick={()=>read(idx)} onFocus={()=>read(idx)}>
          <i style={{top:top+'%'}}/><span>{idx||12}</span></button>
      })}
      {points.map(([left,top],i)=>{
        const distance=Math.abs(i+12-period-cursor)
        if(distance&&(distance===1||i!==0&&i!==Math.floor(period/2)))return null
        return <b aria-hidden="true" key={i} style={{top:top+'%',left:left+'%'}}>{values[i].toLocaleString('zh-CN')}</b>
      })}
    </div><p role="status">{cursor?'2026 年 '+cursor:'2025 年 12'} 月　<strong>{metric.values[cursor]} {unit}</strong>
      {metric.added&&metric.left?'　转入或入职 '+metric.added[cursor]+' 人，离开 '+metric.left[cursor]+' 人':''}</p></>:children}
  </div>
}

export function SupportingChart({reading:r,index,id,unit}:{reading:Reading;index:number;id?:string;unit:(i:number)=>void}) {
  const d=r.dimensions[index]
  const group=id==='group'
  if(!id)return d.bars?.length?<BarsChart values={d.bars} unit={d.scale}/>:null
  if(r.skills){
    if(index===2)return <Radar skills={r.skills}/>
    if(index===4&&r.trend&&r.effort){
      const points:Bars=r.trend.flatMap((n,i)=>n==null?[]:[[i+9+' 月',n]])
      return <div><h5>折算饱和度</h5><BarsChart values={points} unit="%"/>
        {points.length===1&&<small>仅有首月记录，暂不判断趋势。</small>}
        <h5>本月工时去向</h5><BarsChart values={r.effort} unit="%"/></div>
    }
    return null
  }
  if(index===0)return group?<div><h5>在册人数 · 点击单位查看构成</h5>
    <BarsChart values={units.map(u=>[u.name,u.staff])} open={unit}/></div>:
    <div><h5>在册员工年龄构成</h5><BarsChart values={[[ '30 岁以下',14],['30—39 岁',21],['40 岁及以上',17]]}/></div>
  if(index===1)return group?<History series={monthly.group.slice(0,1)} title="人员变化">
      <h5>24 个空编的分布</h5><BarsChart values={[[ '集团本部',9],['飞创公司',6],['其他单位',9]]} unit="个"/>
    </History>:<History series={monthly.dept.slice(0,3)} title="人员变化"/>
  if(index===2)return group?<div><h5>调研成果 · 8 项获奖，5 项已被业务采用</h5>
      <BarsChart values={[[ '完成调研',42],['获奖',8],['业务采用',16]]} unit="项"/>
      <p>品种研究采用 7 项，交割规则评估 5 项，产业服务 4 项。</p></div>:
    <div><h5>能独立完成常规变更的人数</h5><BarsChart values={[[ '跟岗前',9],['跟岗后',11]]}/></div>
  return <History series={group?monthly.group.slice(1):monthly.dept.slice(3)} title="工时投入">
    <h5>{group?'各单位':'同类部门'} · 与集团 118.5% 相差的百分点</h5>
    <BarsChart values={group?units.map(u=>[u.name,u.rate]):departments} unit="%" baseline={118.5}
      open={group?unit:undefined} mark={group?'商务运营公司':r.name}/>
  </History>
}
