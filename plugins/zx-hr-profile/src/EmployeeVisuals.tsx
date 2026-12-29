import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { comparison } from './employee-cards'
import { layoutSkills, levels, loadHistory, weight } from './employee-visuals'
import type { EmployeeReading } from './employee-reading'
type Detail={x:EmployeeReading}

function History({x,end}:Detail&{end:string}){
  const gradient=useId().replaceAll(':','')
  const {months,runs,min,max}=loadHistory(x.hours,end)
  const position=(v:number)=>100*(max-v)/(max-min)
  if(!runs.length)return <div className="ec-empty">暂无月度饱和度</div>
  const ticks=[max,(max+min)/2,min]
  return <div className="ec-history" role="img" aria-label={'月度饱和度，'+months.map(m=>m.month+' '+(m.value==null?'暂无记录':m.value+'%')).join('，')}>
    <div className="ec-graph">
      {ticks.map(v=><div className="ec-gridline" key={v} style={{top:position(v)+'%'}}><span>{v}%</span></div>)}
      <svg viewBox="0 0 500 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".26"/><stop offset="1" stopColor="currentColor" stopOpacity=".015"/>
        </linearGradient></defs>
        {runs.map(run=>{
          if(run.length<2)return null
          const line='M'+run.map(m=>(m.i*100)+' '+position(m.value)).join(' L')
          return <g key={run[0].i}>
            <path d={line+' L'+run.at(-1)!.i*100+' 100 L'+run[0].i*100+' 100 Z'} fill={'url(#'+gradient+')'}/>
            <path d={line} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
          </g>
        })}
      </svg>
      {months.map(({i,month,value})=><div key={month} className="ec-observation" style={{left:i*20+'%'}}
        data-alert={value!=null&&value>105&&x.loadSignal.high&&i>=3}>
        <time>{Number(month.slice(5))}月</time>
        {value!=null?<div style={{top:position(value)+'%'}}><i/><b>{value}%</b></div>:<span>—</span>}
      </div>)}
    </div>
  </div>
}

export function Work({x}:Detail){
  const {cards:c,loadSignal:s,overview:{work:w}}=x
  if(!w)return <div className="ec-empty ex-load">暂无完整考勤周期</div>
  const rank=comparison(c.load)
  const startMonth=Number(w.start.slice(5)),endMonth=Number(w.end.slice(5))
  const period=w.start.slice(0,4)+' 年 '+(w.start===w.end?endMonth:startMonth+'–'+endMonth)+' 月'
  const notes=[s.high?'连续三个月饱和度超过 105%':'',w.leave===0?'本年尚未休假':c.vacation===0?'本年尚未休年假':'',
    w.trips>=6&&w.trips>=(endMonth-startMonth+1)/2?'出差较频繁':''].filter(Boolean)
  return <div className="ec-work ex-load">
    <div className="ec-usage">
      <div><small>平均饱和度</small><strong>{w.rate==null?'—':w.rate+'%'}</strong></div>
      <div><small>{endMonth} 月环比</small><strong>{s.delta==null?'—':<>{s.delta>0?'+':''}{s.delta}<span> 个百分点</span></>}</strong></div>
      <div><small>部门排名</small><strong title={rank??undefined}>{rank&&c.load?<>{c.load.tied&&<span>并列 </span>}{c.load.position}<span> / {c.load.count}</span></>:'—'}</strong></div>
    </div>
    <History x={x} end={w.end}/>
    <div className="ec-work-facts">
      <div title={'现场 '+(c.days||0)+' 天'}><small>平均下班</small><strong>{c.checkout||'—'}</strong></div>
      <div><small>已休年假</small><strong>{c.vacation==null?'—':<>{c.vacation}<span> 天</span></>}</strong></div>
      <div><small>出差</small><strong>{w.trips}<span> 次 / </span>{w.days}<span> 天</span></strong></div>
    </div>
    <div className="ec-foot">
      <b data-tone={notes.length?'caution':'normal'}>{notes.length?notes.join(' · '):'累计休假 '+w.leave+' 天，含年假'}</b>
      <small>{period}</small>
    </div>
  </div>
}

function Cloud({x}:Detail){
  const zone=useRef<SVGSVGElement>(null)
  const [rect,resize]=useState({width:0,height:0,font:''})
  useLayoutEffect(()=>{
    const el=zone.current
    if(!el)return
    const measure=(contentRect:DOMRectReadOnly)=>{
      const width=Math.floor(contentRect.width),height=Math.floor(contentRect.height)
      const font=getComputedStyle(el).fontFamily
      resize(r=>r.width===width&&r.height===height&&r.font===font?r:{width,height,font})
    }
    measure(el.getBoundingClientRect())
    const observer=new ResizeObserver(([{contentRect}])=>measure(contentRect))
    observer.observe(el)
    return ()=>observer.disconnect()
  },[])
  const skills=useMemo(()=>x.overview.skills.map(s=>s.name==='缺陷复验'?{...s,name:'缺陷回归测试'}:s),[x.overview.skills])
  const words=useMemo(()=>{
    const canvas=document.createElement('canvas').getContext('2d')
    if(!canvas)return []
    return layoutSkills(skills,rect.width,rect.height,(name,size,w)=>{
      canvas.font=w+' '+size+'px '+rect.font
      return canvas.measureText(name).width
    })
  },[skills,rect])
  const groups=levels.map((level,i)=>({level,i,count:skills.filter(s=>s.level===level).length})).filter(g=>g.count>0)
  const [focus,setFocus]=useState('')
  return <>
    <div className="ec-cloud-key">{groups.map(g=><button key={g.level} type="button" data-level={g.i}
      onClick={()=>setFocus(v=>v===g.level?'':g.level)} aria-pressed={focus===g.level} title={'突出显示'+g.level+'的技能'}>
      <i/>{g.level} <b>{g.count}</b></button>)}</div>
    <svg className="ec-cloud" ref={zone} role="img" aria-label={'本人登记技能词云，'+skills.map(s=>s.name+' '+s.level).join('，')}>
      {words.map(w=>{
        const stacked=w.vertical&&/^[\u4e00-\u9fff]+$/.test(w.name)
        return <text key={w.name} x={w.x} y={w.y} dominantBaseline="central" textAnchor="middle"
          data-level={levels.indexOf(w.level)} opacity={!focus||focus===w.level?1:.2}
          style={{fontSize:w.size,fontWeight:weight(w.level),writingMode:stacked?'vertical-rl':'horizontal-tb'}}
          transform={w.vertical&&!stacked?'rotate(-90 '+w.x+' '+w.y+')':undefined}>
          {w.name}<title>{w.name} · {w.level}</title></text>
      })}
    </svg>
  </>
}

export function SkillCloud({x}:Detail){
  const fit=x.matchedSkills
  return <div className="ec-cloud-section">
    {x.overview.skills.length?<Cloud key={x.member.id} x={x}/>:<div className="ec-empty">暂无本人登记的技能</div>}
    <div className="ec-foot">
      <b data-tone={!fit.required?'normal':fit.missing.length?'caution':'positive'}
        title={fit.missing.join('、')||fit.more.join('、')}>
        {!fit.required?'暂无岗位必需项':fit.missing.length?'尚有 '+fit.missing.length+' 项必需技能未登记':'岗位必需技能已覆盖'}
      </b>
      {!!fit.required&&<small>必需 {fit.matched}/{fit.required} 项　优先 {fit.extra} 项</small>}
    </div>
  </div>
}
