import { useMemo, useState } from 'react'
import type { Data } from './analysis'
import type { CrossInsight } from './cross-dimension-insight'
import type { Indicator, Insight } from './insight-page'
import { I } from './Charts'
import { leaderView,amount,sign,type CompareRow } from './leader'
import { tabs } from './studio'

type Props = {
  x:Data; report:Insight; cross?:CrossInsight
  evidence:(item:Indicator)=>void; enter:(path:number[])=>void
  navigate:(tab:number)=>void; discuss:()=>void
}
type View=NonNullable<ReturnType<typeof leaderView>>

function Trace({view}:{view:View}){
  const points=view.series.slice().reverse()
  const lo=Math.min(...points.map(m=>m.daily))
  const hi=Math.max(...points.map(m=>m.daily))
  const xy=points.map((m,i)=>[12+308*i/(points.length-1||1),hi===lo?49:73-48*(m.daily-lo)/(hi-lo)])
  if (points.length<2) return null
  const path='M'+xy.map(p=>p.join(',')).join(' L')
  return <div className="lb-trace" aria-label="日均工时走势">
    <div><span>日均工时</span><b>{view.now.daily.toFixed(2)} <small>小时</small></b></div>
    <svg viewBox="0 0 332 102" role="img" aria-label={points.map(m=>m.key+' '+m.daily.toFixed(2)+' 小时').join('，')}>
      {[25,49,73].map(y=><path key={y} d={'M12 '+y+' H320'} stroke="#ffffff38" strokeDasharray="3 5"/>)}
      <path d={path+' L320 79 H12Z'} fill="#62e6da1a"/>
      <path d={path} fill="none" stroke="#80f2dc" strokeWidth="2.6" strokeLinejoin="round"/>
      {xy.map(([a,b],i)=><g key={i}><circle cx={a} cy={b} r={i===xy.length-1?4.6:3.2} fill="#a5ffec" stroke="#116479" strokeWidth="1.5"/>
        <text x={a} y={b-10} fill="white" fontSize="12" fontWeight="600" textAnchor="middle">{points[i].daily.toFixed(2)}</text>
        <text x={a} y="98" fontSize="12" fill="#c2d9ec" textAnchor="middle">{+points[i].key.slice(-2)}月</text></g>)}
    </svg>
  </div>
}

function Comparison({view,enter,show}:{view:View;enter:Props['enter'];show:()=>void}){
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

function Overview({x,report,cross,enter,navigate,evidence,discuss,view}:Props&{view:View}){
  const {person,now,series,baseline,headline,hint}=view
  const workTab=person?5:4
  const figures:[string,string,string,number][]=[]
  const put=(title:string,value:unknown,unit:string,tab:number)=>{
    if(typeof value==='number'&&Number.isFinite(value))figures.push([title,amount(value),unit,tab])
  }
  if(person){
    put('有效工时',now.hours,'小时',5)
    put('有效工作日',now.days,'天',5)
    put('项目投入',now.data.项目,'小时',5)
    put('出差记录',now.data.出差次数,'次',5)
  }else{
    put('在册人数',x.count,'人',1)
    put('在岗人数',x.status?.在岗,'人',2)
    put('参与项目',now.data.项目人数,'人',3)
    put('出差记录',now.data.出差次数,'次',4)
  }
  const show=()=>evidence({
    title:'日均工时与折算饱和度',value:now.daily.toFixed(2),unit:'小时',caption:now.key,tab:workTab,
    details:[
      '日均工时 = 有效工时合计 ÷ 有效工作日合计。按各月记录分别汇总，跨月人员范围可能变化。',
      '折算饱和度 = 日均工时 ÷ 7 小时。仅作投入对照，不能据此认定制度超时、缺编或绩效。',
      ...series.map(m=>m.key+'　'+amount(m.hours)+' 小时 / '+amount(m.days)+' 人日 · 日均 '+m.daily.toFixed(2)+' 小时 · 折算 '+m.rate.toFixed(1)+'%'),
      ...(baseline?['部门参照为当月其他员工中位数，参照 '+baseline.n+' 人。']:[]),
      ...(person?view.rows.map(r=>r.label+' · 部门其他员工中位数 '+(r.benchmark==null?'资料不足':r.benchmark.toFixed(1)+'%')):[]),
      ...(view.byScope?view.rows.map(r=>r.detail+' · '+r.rate.toFixed(1)+'%'):[]),
    ]
  })
  const list=cross?cross.groups.flatMap(g=>g.findings.slice(0,1).map(f=>({
    label:g.name,title:f.title,body:f.text,show:()=>navigate(f.dimensions[0]),priority:g.attention
  }))):[report.watch[0],report.pros[0],report.changes.find(f=>!/工时|组织运行/.test(f.title))??report.changes[0]].flatMap((f,i)=>f?[{
    label:['需关注','优势','变化'][i],title:f.title,body:f.text,show:()=>evidence(f.basis),priority:i===0
  }]:[])
  const highlights=list.sort((a,b)=>Number(!!b.priority)-Number(!!a.priority)).slice(0,3)
  return <div className="ix-leader" aria-label="管理速览">
    <div className="lb-mast">
      <svg className="lb-thread" viewBox="0 0 1200 180" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({length:20},(_,i)=><path key={i} fill="none" stroke="currentColor" d={'M120 '+(213+i*4)+' C510 '+(215-i*6)+' 580 '+(48+i*7)+' 845 '+(79+i*5)+' S1145 '+(0-i*3)+' 1200 '+(40-i*7)}/>)}
      </svg>
      <div className="lb-primary">
        <div className="lb-date"><i/>{now.key.replace('-',' 年 ')} 月　·　{person?'个人工作回顾':'组织运行简报'}</div>
        <div className="lb-headline">{headline}</div>
        <p>{hint}</p>
        <div className="lb-actions">
          <button onClick={show}>核对工时 <I k="right" s={14}/></button>
          <button onClick={discuss}><I k="spark" s={15}/> 追问智询</button>
        </div>
      </div>
      <Trace view={view}/>
    </div>
    {!!figures.length&&<div className="lb-figures">{figures.map(([title,value,unit,d])=>
      <button key={title} onClick={()=>navigate(d)} title={'打开'+tabs[person?'person':'org'][d]}>
        <span>{title}<I k="right" s={14}/></span><b>{value}<small>{unit}</small></b>
      </button>)}</div>}
    <div className="lb-body">
      <Comparison view={view} enter={enter} show={show}/>
      <section className="lb-highlights">
        <div className="lb-cap"><strong>{person?'面谈要点':'管理关注'}</strong><button onClick={()=>navigate(workTab)}>{person?'查看工作投入':'查看工时投入'} <I k="right" s={14}/></button></div>
        {highlights.map((f,i)=><button className="lb-highlight" title={f.body} key={f.title} onClick={f.show}>
          <span data-warn={!!f.priority}>{f.label}</span><div><b>{f.title}</b><p>{f.body.split(/(?<=。)/)[0]}</p></div><I k="right" s={16}/>
        </button>)}
        {!highlights.length&&<p>当前记录不足以形成补充判断，可进入维度核实。</p>}
      </section>
    </div>
  </div>
}

export function LeaderBrief(props:Props){
  const view=useMemo(()=>leaderView(props.x),[props.x])
  if(!view)return <div className="lb-empty">缺少可比较的完整月工时，暂不显示投入对比。其他已核实信息见下方。</div>
  return <Overview {...props} view={view}/>
}
