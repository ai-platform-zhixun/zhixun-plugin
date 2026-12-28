import { useId, useState, type ReactNode } from 'react'
import { GroupTitle } from './GroupTitle'
import { I } from './Charts'
import { Card, Button } from './ui'

export type Period = [string, number | null]
type Team = {
  last: number | null; year: number | null; series: [string,number][]; independent: number
  outside: number; younger: number; ages: number[]; ageUnknown: number; vacant: number; slots:number; frozen:number; families:number; openings:[string,string,number][]
}
type Work = {
  due: number; met: number; upcoming: number; nextDue: string | null; items: [string,string,string,string][]
  gap: number; overlap: string | null; until: string | null; required: number; specialty: string[]
  direction?: string; goal?: string; period?: string; backup?: string; owner?: string; conflicts?:number; checks?: string[]; coverage?: [string,number][]
}
type Run = {
  level: string; sustained:number; trend: Period[]; change: number | null; yearChange: number | null; peers: number; rank: number | null
  hours: number | null; net: number | null; extra: number | null; follow: [string,string,number,number][]
  travel: number; lastTravel: number; leave: number | null; lastLeave: number | null
}
export type OrgSignals = {team: Team; work: Work; run: Run}
type Open = (id: string)=>void
type Subject = {title:string; subtitle:string; count:number; newcomers:number; insights:OrgSignals}
export const num = (n:number|null) => n==null?'—':n.toLocaleString('zh-CN',{maximumFractionDigits:2})
export const percent = (n:number,d:number) => d?Math.round(100*n/d)+'%':'—'
const day = (value:string|null) => value ? Number(value.slice(5,7))+'月'+Number(value.slice(-2))+'日' : '待定'
export const delta = (v:number|null, unit:string) => v==null?'—':!v?'持平':(v>0?'+':'−')+num(Math.abs(v))+unit
const ratio = (v:number|null) => v==null?'—':num(v)+'%'
const difference = (n:number,b:number|null) => b==null?null:n-b
const dateRange = (w:Work) => day(w.overlap)+(w.until && w.until!==w.overlap?'至'+day(w.until):'')
export function Trend({points,mini=false}:{points:Period[];mini?:boolean}) {
  const id='run'+useId().replace(/:/g,'')
  const [hover,show]=useState<number|null>(null)
  const values=points.flatMap(([,n])=>n==null?[]:[n])
  if(!values.length)return <div className="oi-empty">暂无已核工时</div>
  const min=Math.min(...values),max=Math.max(...values)
  const mid=Math.round((max+min)/2)
  const gap=Math.max(2,Math.ceil(max-mid),Math.ceil(mid-min))
  const x=(i:number)=>10+i*318/Math.max(points.length-1,1)
  const y=(n:number)=>58+(mid-n)*46/gap
  const coords=points.map(([,n],i)=>n===null?null:[x(i),y(n)])
  const path=coords.map((point,i)=>{
    if(!point) return ''
    const last=coords[i-1]
    if(!last)return 'M'+point.join(' ')
    const dx=(point[0]-last[0])*.38
    return 'C'+(last[0]+dx)+' '+last[1]+' '+(point[0]-dx)+' '+point[1]+' '+point.join(' ')
  }).join(' ')
  const summary=points.map(([m,n])=>Number(m.slice(-2))+'月 '+ratio(n))
  return <div className="oi-trend" role="group" aria-label="近六个月投入比例" onMouseLeave={()=>show(null)}>
    <div className="oi-scale">{[mid+gap,mid,mid-gap].map(t=><span key={t}>{t}%</span>)}</div>
    <div className="oi-plot">
      <svg viewBox="0 0 338 116" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".20"/><stop offset="1" stopColor="currentColor" stopOpacity=".015"/>
        </linearGradient></defs>
        {[12,58,104].map(p=><path key={p} d={'M0 '+p+'H338'} stroke="var(--grid)" strokeDasharray="4 4"/>)}
        {values.length===points.length&&<path fill={'url(#'+id+')'} d={path+' L'+x(points.length-1)+' 110 L10 110Z'}/>}
        <path d={path} stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" fill="none"/>
      </svg>
      {points.map(([m,n],i)=><button type="button" key={m} aria-label={summary[i]} style={{left:x(i)/338*100+'%'}}
        onFocus={()=>show(i)} onBlur={()=>show(null)} onMouseEnter={()=>show(i)} onClick={()=>show(i)} onKeyDown={e=>{if(e.key==='Escape')show(null)}}>
        {n!=null&&<i data-active={i===hover||i===points.length-1} style={{top:y(n)/116*100+'%'}}/>}
        <span>{Number(m.slice(-2))}月</span>
        {hover===i&&<b>{mini?summary[i]:ratio(n)}</b>}
      </button>)}
    </div>
  </div>
}

function Roles({t,total}:{t:Team;total:number}){
  const shown=t.series.slice(0,3)
  if(t.series.length>3)shown.push(['其他',t.series.slice(3).reduce((s,[,v])=>s+v,0)])
  const arcs=shown.map(([,v],i)=>{
    const offset=shown.slice(0,i).reduce((s,[,n])=>s+n,0)*100/total
    const length=100*v/total
    return <circle key={i} r="50" cx="60" cy="60" pathLength="100" stroke={'var(--ring'+i+')'}
      strokeDasharray={Math.max(length*.8,length-(shown.length>1?1.1:0))+' 100'} strokeDashoffset={-offset}/>
  })
  return <div className="oi-roles">
    <div className="oi-wheel"><svg viewBox="0 0 120 120" aria-hidden="true">
      <g transform="rotate(-90 60 60)" fill="none" strokeWidth={15}>{arcs}</g></svg>
      <div><strong>{percent(shown[0]?.[1]||0,total)}</strong><span>{shown[0]?.[0]}</span></div>
    </div>
    <div>{shown.map(([name,n],i)=><div key={name}><i style={{background:'var(--ring'+i+')'}}/>
      <span>{name}</span><b>{num(n)} 人</b></div>)}</div>
  </div>
}

function Heading({icon,label,action,click}:{icon:string;label:string;action:string;click:()=>void}){
  return <header><h2><I k={icon} s={25}/>{label}</h2>
    <button onClick={click}>{action}<I k="right" s={17}/></button></header>
}
function Deltas({month,year}:{month:string;year:string}){
  return <div className="oi-deltas"><span>环比 <b>{month}</b></span>
    <span>同比 <b title={year==='—'?'缺少上年同期可比记录':undefined}>{year}</b></span></div>
}

export function Summary({icon,label,caption,metric,comparison,visual,note,go,open,alert=false}:{
  icon:string;label:string;caption:string;metric:ReactNode;comparison:ReactNode;visual:ReactNode;note:string;go:()=>void;open?:()=>void;alert?:boolean
}){
  return <Card className="oi-summary">
    <h2><button onClick={go}><i><I k={icon} s={22}/></i>{label}<I k="right" s={20}/></button></h2>
    <div className="oi-key">
      <div><span>{caption}</span><strong>{metric}</strong>{comparison}</div>
      <div>{visual}</div>
    </div>
    <button className="oi-note" data-alert={alert} onClick={open??go} title={note}><i/>{note}</button>
  </Card>
}

function Gauge({count,total}:{count:number;total:number}){
  return <div className="oi-gauge" title={num(count)+' 人有独立完成并通过验收的记录'}>
    <svg viewBox="0 0 120 70" aria-hidden="true">
      <path pathLength="100" d="M9 62a51 51 0 0 1 102 0" stroke="var(--oi-track)"/>
      <path pathLength="100" d="M9 62a51 51 0 0 1 102 0" strokeDasharray={(total?100*count/total:0)+' 100'}/>
    </svg><b>{percent(count,total)}</b><span>独立履职</span>
  </div>
}

function Pair({name,value}:{name:string;value:ReactNode}){
  return <div className="oi-pair"><span>{name}</span><b>{value}</b></div>
}

export function OrgInsights({p,to,more,inspect,deep,setDeep}:{p:Subject;to:(i:number,table?:string)=>void;more:()=>void;
 inspect:Open;deep:boolean;setDeep:(v:boolean)=>void}){
  const {team:t,work:w,run:r}=p.insights
  const size=p.count
  const recent=r.trend[r.trend.length-1]?.[1]??null
  const plan=w.items[0],first=r.follow[0]
  const missing=w.due-w.met
  const rateChange=(v:number|null)=>v!=null&&Math.abs(v)<.1?'基本持平':delta(v==null?null:Math.round(v*10)/10,' 个百分点')
  const headcount=(b:number|null)=>delta(difference(size,b),' 人')
  const opening=t.openings[0]
  const teamNote=opening?(t.openings.length===1?opening[1]+'可补 '+t.vacant+' 人':t.openings.length+' 个岗位待补，共 '+t.vacant+' 人'):
    p.newcomers?('新员工中 '+t.outside+' 人有过往工作经历'):'在岗人员覆盖 '+t.families+' 类岗位'
  const workNote=missing?missing+' 项未按期验收，需复核进度':w.gap?'同期任务还缺 '+w.gap+' 名经办人':
    w.upcoming?day(w.nextDue)+' 迎来下月首批交付':'查看本月交付记录'
  const hoursNote=r.sustained?r.sustained+' 人连续三个月投入率超过 110%':
    first?first[1]+' 近三月加班 '+num(first[2])+' 小时':'查看工时分配'
  const load=recent==null?'本期投入待核':r.trend.slice(-4).every((v,i,a)=>v[1]!==null&&(!i||Number(v[1])>Number(a[i-1][1])))?
    '投入连续三个月上升':r.change==null?'本月工时投入':Math.abs(r.change)<.1?'投入与上月基本持平':'本月投入'+(r.change>0?'上升':'下降')
  const effort=r.rank?'集团同班制'+r.level+'第 '+r.rank+' / '+r.peers+' 名':'11 月加班 '+num(r.extra)+' 小时'
  const idGroup=r.level==='集团'
  const title=p.title+(idGroup?'画像':'')
  const strategy=w.direction&&w.specialty.length===1
  const pending=w.gap?dateRange(w)+'，'+(w.owner?w.conflicts+' 项任务都拟由'+w.owner+'经办':w.required+' 个席位中仍有 '+w.gap+' 个待落实'):
    w.upcoming?'下月有 '+w.upcoming+' 项工作待交付':w.due?'本月有 '+w.due+' 项工作到期':'暂无后续交付计划'
  const nextWork=()=>to(3,w.gap?'同期任务与候选人':plan?'下月交付':'交付与验收')
  return <section className="oi-board" aria-label="组织近期洞察">
    <div className="v2-title oi-title"><GroupTitle title={title}/></div>
    <div className="oi-grid">
      <Summary icon="people" label="人员队伍" caption="月末在岗" metric={<>{num(size)}<small>人</small></>}
        comparison={<Deltas month={headcount(t.last)} year={headcount(t.year)}/>}
        visual={<Gauge count={t.independent} total={size}/>} note={teamNote} go={()=>to(opening?2:1)}/>
      <Summary icon="work" label="重点工作" caption="本月按期验收" metric={<>{w.due?num(w.met):'—'}<small>{w.due?' / '+num(w.due)+' 项':''}</small></>}
        comparison={<b>下月计划交付 {num(w.upcoming)} 项</b>}
        visual={w.due?<div className="oi-progress"><b>{percent(w.met,w.due)}</b>
          <div><i style={{width:Math.min(100,100*w.met/w.due)+'%'}}/></div></div>:null}
        note={workNote} alert={!!(w.gap||missing)} go={missing?()=>to(3,'本月交付'):nextWork}/>
      <Summary icon="graph" label="运行情况" caption="11 月工时投入率"
        metric={recent==null?'—':<>{recent.toFixed(1)}<small>%</small></>}
        comparison={<b>环比 {rateChange(r.change)}</b>}
        visual={<Trend points={r.trend} mini/>} note={hoursNote} alert={!!r.sustained} go={()=>to(4,r.sustained?'持续高负荷':'近期加班')}/>
    </div>
    <section className="oi-review" aria-label="智询研判">
      <header><h2><I k="sparkle" s={26}/>智询研判</h2>
        <div className="oi-controls">
          <div role="group" aria-label="洞察深度">{['初步洞察','深度洞察'].map((label,i)=>
            <button key={label} aria-pressed={deep===!!i} onClick={e=>{setDeep(!!i);const top=e.currentTarget.closest('.oi-review');const host=top?.closest('.v2-main');if(top&&host)host.scrollTop+=top.getBoundingClientRect().top-host.getBoundingClientRect().top-12}}>{label}</button>)}</div>
          <Button variant="outline" onClick={more} aria-label={'成员 '+size}><I k="people" s={19}/>成员名册</Button>
        </div>
      </header>
      <div className="oi-blocks">
        <Card className="oi-panel oi-delivery">
          <Heading icon="work" label={strategy?(w.period??'十五五')+' · '+w.direction:'近期交付'} action="交付明细" click={()=>to(3,plan?'下月交付':'交付与验收')}/>
          <h3>{pending}</h3>
          {w.gap>0&&<p>{w.backup?'备选人'+w.backup+'已独立完成同类任务，仍需核实'+w.checks?.join('、')+'。':
             '可同时到岗 '+(w.required-w.gap)+' 人。先核对人选和授权，再决定是否错峰。'}</p>}
          {!!plan&&<div className="oi-schedule">
            <span><b>{day(plan[1])}</b>{strategy?w.specialty[0]:plan[3]+'启动'}</span>
            <i/><span><b>{day(w.nextDue)}</b>首批交付 {w.items.filter(x=>x[2]===w.nextDue).length} 项</span>
          </div>}
          {deep&&<div className="oi-extra">
            {strategy&&w.goal&&<p>{w.goal}</p>}
            {w.items.slice(0,3).map(([name,,due,dept],index)=>
              <Pair key={index} name={name} value={dept+'　'+day(due)}/>)}
            {!plan&&<Pair name="本月未按期验收" value={missing+' 项'}/>}
          </div>}
          <button className="oi-link" onClick={nextWork}>{w.gap?'查看排期与备选人':'查看交付安排'}<I k="right" s={18}/></button>
        </Card>
        <Card className="oi-panel">
          <Heading icon="graph" label="负荷与出勤" action="工时明细" click={()=>to(4)}/>
          <h3>{load}</h3><p>{effort}</p>
          <div className="oi-two">
            <span>投入率同比<b>{rateChange(r.yearChange)}</b></span>
            <span>休假时长<b>{num(r.leave)} 小时</b></span>
            <span>出差次数<b>{r.travel} 次</b></span>
          </div>
          {deep&&<div className="oi-extra">
            <Trend points={r.trend}/>
            <Pair name="核实工作 / 净应出勤" value={num(r.hours)+' / '+num(r.net)+' 小时'}/>
            <Pair name="上月休假 / 出差" value={num(r.lastLeave)+' 小时 / '+r.lastTravel+' 次'}/>
            {r.follow.slice(1).map(([id,name,extra])=><button key={id} onClick={()=>inspect(id)}>{name}　近三月加班 {num(extra)} 小时</button>)}
          </div>}
          {first&&<button className="oi-link" onClick={()=>inspect(first[0])}>{first[1]}近三月加班 {num(first[2])} 小时<I k="right" s={18}/></button>}
        </Card>
        <Card className="oi-panel">
          <Heading icon="tree" label="队伍构成" action="结构图" click={()=>to(1)}/>
          <Roles t={t} total={size}/>
          <p>近三年加入集团的 {p.newcomers} 人中，{t.outside} 人有过往工作经历。</p>
          {deep&&<div className="oi-extra">{t.ages.map((count,i)=>
            <Pair key={i} name={['35 岁以下','35 至 44 岁','45 岁及以上'][i]} value={count+' 人'}/>)}
            {!!t.ageUnknown&&<Pair name="年龄待核" value={t.ageUnknown+' 人'}/>}</div>}
          <button className="oi-link" onClick={()=>to(2)}>核对岗位与接续<I k="right" s={18}/></button>
        </Card>
        <Card className="oi-panel">
          <Heading icon="medal" label="能力梯队" action="能力分布" click={()=>to(3,'能力分布')}/>
          <h3>{num(t.independent)} 人有独立履职记录</h3>
          {strategy&&w.coverage?.[0]?.[0]===w.specialty[0]&&
            <p>{w.specialty[0]}有 {w.coverage[0][1]} 人完成过。{w.gap?'当前排期仍缺 '+w.gap+' 人。':''}</p>}
          {w.coverage?.slice(0,deep?8:3).map(([name,count])=>
            <div key={name} className="oi-skill"><span>{name}</span><i><i style={{width:percent(count,Math.max(1,...(w.coverage||[]).map(x=>x[1])))}}/></i><b>{count} 人</b></div>)}
          <button className="oi-link" onClick={()=>to(3,'独立履职记录')}>查看履职证据<I k="right" s={18}/></button>
        </Card>
      </div>
    </section>
  </section>
}
