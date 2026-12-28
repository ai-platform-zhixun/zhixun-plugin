import { useId, useState } from 'react'
import type { Data } from './analysis'
import { I } from './Charts'
import { Button, Card } from './ui'
import { DirectoryMap } from './DirectoryMap'
import { dashboard, monthlySeries } from './dashboard'

type Props = { x:Data; enter:(path:number[])=>void }
const count=(n:number)=>n.toLocaleString('zh-CN')

function Trend() {
  const [metric, choose]=useState<'hours'|'people'>('hours')
  const values=monthlySeries[metric]
  const last=values.length-1
  const [cursor, move]=useState(last)
  const hours=metric==='hours'
  const unit=hours?'%':' 人'
  const delta=Number((values[cursor]-values[cursor-1]).toFixed(1))
  const min=Math.floor(Math.min(...values)), max=Math.ceil(Math.max(...values))
  const points=values.map((v,i)=>[i*440/last,87-74*(v-min)/Math.max(1,max-min)])
  const line=points.map(([x,y],i)=>i===0?'M0 '+y:
    `C${x-22} ${points[i-1][1]} ${x-18} ${y} ${x} ${y}`).join(' ')
  const id=useId()
  const month=(index:number)=>monthlySeries.months[index].replace('-',' 年 ')+' 月'
  return <Card className="hp-trend">
    <header><h2>集团趋势</h2>
      <div className="hp-segment">
        <button aria-pressed={hours} onClick={()=>{choose('hours');move(last)}}>工时饱和度</button>
        <button aria-pressed={!hours} onClick={()=>{choose('people');move(last)}}>在册人数</button>
      </div>
    </header>
    <div className="hp-figure">
      <strong>{count(values[cursor])}<small>{unit}</small></strong>
      {cursor!==last && <span>{month(cursor)}</span>}
      {cursor>0 && <span>较上月 <b>{delta>0?'+':''}{delta}{hours?' 个百分点':' 人'}</b></span>}
    </div>
    <div className="hp-history" role="slider" tabIndex={0} aria-label={hours?'月度工时饱和度':'月度在册人数'}
      aria-valuemin={0} aria-valuemax={last} aria-valuenow={cursor}
      aria-valuetext={month(cursor)+' '+values[cursor]+unit}
      onKeyDown={e=>{
        const steps:Record<string,number>={ArrowRight:cursor+1,ArrowUp:cursor+1,ArrowDown:cursor-1,ArrowLeft:cursor-1,Home:0,End:last}
        if (e.key in steps) {e.preventDefault();move(Math.max(0,Math.min(last,steps[e.key])))}
      }}
      onPointerMove={e=>{
        const r=e.currentTarget.getBoundingClientRect()
        move(Math.max(0,Math.min(last, Math.round(last*(e.clientX-r.left)/r.width))))
      }} onPointerLeave={()=>move(last)} onBlur={()=>move(last)}>
      <span className="hp-range">{count(max)}{hours?'%':''}</span>
      <span className="hp-range">{count(min)}{hours?'%':''}</span>
      <svg viewBox="0 0 440 97" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".24"/><stop offset="1" stopColor="currentColor" stopOpacity=".015"/>
        </linearGradient></defs>
        {[13,50,87].map(y=><path key={y} d={'M0 '+y+'h440'} stroke="var(--grid)" strokeDasharray="4 4"/>)}
        <path d={line+'V97H0Z'} fill={'url(#'+id+')'}/>
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2.7" vectorEffect="non-scaling-stroke"/>
        {cursor!==last && <path d={'M'+points[cursor][0]+' 0v97'} stroke="currentColor" strokeDasharray="4 4"/>}
      </svg>
      {points.map(([x,y],i)=><i key={i} data-active={i===cursor} style={{left:x/4.4+'%',top:y/.97+'%'}}/>)}
    </div>
    <div className="hp-months">{[0,3,6,9,last].map(i=>
      <span key={i} style={{left:i/last*100+'%'}}>{i===0?'去年':''}{Number(monthlySeries.months[i].slice(-2))}月</span>)}</div>
  </Card>
}

export function OrganizationDesk({x,enter}:Props) {
  const [term, search]=useState('')
  const [expanded, expand]=useState<number>()
  const [map, showMap]=useState(false)
  const {rows,showTrends,max,alerts}=dashboard(x,term)
  if (map) return <Card className="hp-directory">
    <DirectoryMap x={x} enter={enter} home close={()=>showMap(false)}/>
  </Card>
  return <div className="hp-desk" data-trends={showTrends} data-expanded={!!term.trim() || expanded!=null}>
    <Card className="hp-units">
      <header>
        <h2>组织名录</h2>
        <label><I k="search" s={18}/><input type="search" aria-label="查找单位或部门"
          placeholder="查找单位或部门" maxLength={80} value={term} onChange={e=>search(e.target.value)}/></label>
        <Button variant="outline" onClick={()=>showMap(true)}><I k="tree" s={18}/>组织全图</Button>
      </header>
      <div className="hp-columns">
        <span>单位名称</span><span>在册人数</span>
        {showTrends && <><span>重点工作验收</span><span>工时饱和度</span></>}
      </div>
      <div className="hp-list">
        {rows.map(({label,count:n,index,departments,plan})=>{
          const open=!!term.trim() || expanded===index
          return <div className="hp-row" key={index}>
            <div className="hp-line">
              <button className="hp-fold" aria-expanded={open} aria-label={(open?'收起':'展开')+label+'部门'}
                hidden={!!term.trim()} disabled={!departments.length} onClick={()=>expand(open?undefined:index)}><I k="right"/></button>
              <button className="hp-link" aria-label={'查看'+label+'画像'} onClick={()=>enter([index])}>
                <strong>{label}</strong>
                <span className="hp-count"><b>{count(n)}</b><i><i style={{width:n/max*100+'%'}}/></i></span>
                {plan && <>
                  <span className="hp-plan"><b>{plan.done}</b> / {plan.total} 项</span>
                  <span className="hp-rate">{plan.rate.toFixed(1)}%</span>
                </>}
                <I k="right" s={18}/>
              </button>
            </div>
            {open && <div className="hp-children">{departments.map(d=>
              <button key={d.index} onClick={()=>enter([index,d.index])}>{d.label}<b>{d.count} 人</b></button>)}</div>}
          </div>
        })}
        {!rows.length && <div className="hp-state" role="status">
          {term ? <>没有匹配的单位或部门<Button variant="ghost" onClick={()=>search('')}>清空搜索</Button></> : '暂无组织数据'}
        </div>}
      </div>
    </Card>
    {showTrends && <aside>
      <Trend/>
      <Card className="hp-alerts">
        <header><h2>本月关注</h2><span>{alerts.length} 项</span></header>
        {alerts.map(item=><button key={item.subject} onClick={()=>enter(item.path)}>
          <b data-risk={item.flag==='延期'}>{item.flag}</b><strong>{item.title}</strong>
          <span>{item.subject}</span><I k="right" s={18}/>
        </button>)}
        {!alerts.length && <p>本月暂无待关注事项</p>}
      </Card>
    </aside>}
  </div>
}
