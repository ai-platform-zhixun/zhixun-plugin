import { useRef, useState } from 'react'
import { I } from './Charts'
import { Card } from './ui'
import { GroupTitle } from './GroupTitle'
import { Summary, Trend, delta, num, percent, type Period } from './OrgInsights'

type Child = {
  label:string; path:number[]; count:number; change:number; year:number
  hires:number|null; exits:number|null; transfers:number
  due:number; met:number; upcoming:number; rate:number|null; delta:number|null; yoy:number|null
}
export type Rollup = {
  children:Child[]
  team:{last:number;year:number;hires:number|null;exits:number|null;transfers:number}
  work:{due:number;met:number;upcoming:number}
  run:{level:string;trend:Period[];change:number|null;yearChange:number|null;travel:number;lastTravel:number;leave:number|null;lastLeave:number|null}
}
const units=['综合','人员流动','重点工作','运行情况']
const point=(n:number|null)=>n==null?'—':Math.abs(n)<.05?'持平':delta(Number(n.toFixed(1)),' 个百分点')
const signed=(n:number)=>!n?'持平':delta(n,' 人')
const ratio=(n:number|null)=>n==null?'—':n.toFixed(1)+'%'
const missed=(c:Child)=>c.due-c.met
const people=(x:number|null)=>x==null?'—':x+' 人'

function Movement({hires,exits}:{hires:number;exits:number}){
  const max=Math.max(1,hires,exits)
  return <div className="oi-flowbars">{[hires,exits].map((v,i)=>
    <div key={i}><span>{i?'离职':'入职'}</span><i><i style={{width:percent(v,max)}}/></i><b>{v}</b></div>)}</div>
}

function Changes({r,view,fields}:{r:Child;view:number;fields:string[]}){
  if(view===1)return <><span data-field={fields[0]}>{num(r.count)} 人</span><span data-field={fields[1]}>{people(r.hires)}</span><span data-field={fields[2]}>{people(r.exits)}</span>
    <span data-field={fields[3]}>{r.hires==null?'—':signed(r.transfers)}</span><b data-field={fields[4]}>{signed(r.change)}</b></>
  if(view===2)return <><span data-field={fields[0]}>{r.due} 项</span><span data-field={fields[1]}>{r.met} 项</span>
    <b data-field={fields[2]} data-warn={!!missed(r)}>{missed(r)} 项</b><span data-field={fields[3]}>{percent(r.met,r.due)}</span><span data-field={fields[4]}>{r.upcoming} 项</span></>
  if(view===3)return <><span data-field={fields[0]}>{ratio(r.rate===null||r.delta===null?null:r.rate-r.delta)}</span>
    <b data-field={fields[1]}>{ratio(r.rate)}</b><span data-field={fields[2]}>{point(r.delta)}</span><span data-field={fields[3]}>{point(r.yoy)}</span></>
  return <><span data-field={fields[0]}>{num(r.count)} 人</span><b data-field={fields[1]} data-shift={r.change!==0}>{signed(r.change)}</b>
    <span data-field={fields[2]} className="oi-accept"><i><i style={{width:r.due?percent(r.met,r.due):'0%'}}/></i>{r.met} / {r.due} 项</span>
    <span data-field={fields[3]} data-warn={!!missed(r)}>{missed(r)?missed(r)+' 项':'—'}</span>
    <span data-field={fields[4]}>{ratio(r.rate)}</span></>
}

export function OrgComparison({title,count,insights,enter,to}:{title:string;count:number;insights:Rollup;
  enter:(p:number[])=>void;to:(i:number)=>void}){
  const {children,team:t,work:w,run:r}=insights
  const comparison=useRef<HTMLElement>(null)
  const [view,select]=useState(0)
  const [deep,expand]=useState(false)
  const root=r.level==='集团'
  const tier=root?'单位':'部门'
  const now=r.trend.at(-1)?.[1]??null
  const most=(fn:(c:Child)=>number)=>[...children].sort((a,b)=>fn(b)-fn(a))
  const gain=most(c=>c.change)[0],loss=most(c=>-c.change)[0]
  const pressure=most(c=>c.delta??-Infinity)[0]
  const late=most(missed).filter(c=>missed(c)>0)
  const leaders=children.filter(c=>c.change===gain.change)
  const flowNote=gain.change>0?(leaders.length===2?leaders[0].label+'、'+leaders[1].label+'各净增 '+gain.change+' 人':
    gain.label+'净增 '+gain.change+' 人'):
    loss?.change<0?loss.label+'净减 '+(-loss.change)+' 人':'各'+tier+'在岗人数与上月持平'
  const other=late[1]&&missed(late[1])===missed(late[0])?'、'+late[1].label+'各':''
  const workNote=!w.due?'本月没有到期工作':late.length?late[0].label+other+' '+missed(late[0])+' 项未按期':'各'+tier+'本月均按期验收'
  const rising=children.filter(c=>(c.delta??0)>.05).length
  const runNote=pressure?.delta!=null&&pressure.delta>.05?pressure.label+'上升 '+pressure.delta.toFixed(1)+' 个百分点':
    rising+' 个'+tier+'的投入率上升'
  const changeFocus=gain.change>0?gain:loss
  const switchView=(id:number)=>{
    select(id)
    const el=comparison.current
    const parent=el?.closest('.v2-main')
    if(parent&&el)parent.scrollTop+=el.getBoundingClientRect().top-parent.getBoundingClientRect().top-12
  }
  const fields=[
    ['月末在岗','环比净增','本月按期验收','未按期','投入率'],
    ['月末在岗','入职','离职','净调入','环比净增'],
    ['本月到期','按期验收','未按期','按期率','下月交付'],
    ['上月投入率','本月投入率','环比','同比'],
  ][view]
  const rows=view===1?most(c=>c.change):view===2?most(missed):view===3?most(c=>c.delta??-Infinity):children
  return <section className="oi-board" aria-label="组织近期洞察">
    <div className="v2-title oi-title"><GroupTitle title={title+(root?'画像':'')}/></div>
    <div className="oi-grid">
      <Summary icon="people" label="人员流动" caption="月末在岗"
        metric={<>{num(count)}<small>人</small></>}
        comparison={<div className="oi-deltas"><span>环比 <b>{signed(count-t.last)}</b></span><span>同比 <b>{signed(count-t.year)}</b></span></div>}
        visual={t.hires!=null&&t.exits!=null?<Movement hires={t.hires} exits={t.exits}/>:<div className="oi-flowmissing">暂无入离职月报</div>}
        note={flowNote} go={()=>switchView(1)} open={()=>leaders.length===1&&changeFocus.change?enter(changeFocus.path):switchView(1)}/>
      <Summary icon="work" label="重点工作" caption="本月按期验收"
        metric={<>{w.met}<small> / {w.due} 项</small></>} comparison={<b>下月计划交付 {w.upcoming} 项</b>}
        visual={<div className="oi-progress"><b>{percent(w.met,w.due)}</b>
          <div><i style={{width:w.due?percent(w.met,w.due):'0%'}}/></div></div>}
        note={workNote} alert={late.length>0} go={()=>switchView(2)} open={()=>switchView(2)}/>
      <Summary icon="graph" label="运行情况" caption="11 月工时投入率"
        metric={now==null?'—':<>{now.toFixed(1)}<small>%</small></>} comparison={<b>环比 {point(r.change)}</b>}
        visual={<Trend points={r.trend} mini/>} note={runNote} alert={(pressure?.delta??0)>2} go={()=>switchView(3)}
        open={()=>pressure?.delta&&pressure.delta>0?enter(pressure.path):switchView(3)}/>
    </div>
    <section ref={comparison} className="oi-review oi-comparison">
      <Card className="oi-list">
        <header><h2>{root?'直属单位':'所属部门'}对比</h2>
          <div className="oi-controls"><div role="group" aria-label="对比指标">
            {units.map((v,i)=><button key={v} aria-pressed={i===view} onClick={()=>select(i)}>{v}</button>)}
          </div></div>
          <button className="oi-link" onClick={()=>to(1)}>结构图<I k="right" s={17}/></button>
        </header>
        <div className="oi-rows" data-view={view}>
          <div className="oi-columns"><span>{tier}</span>{fields.map(label=><span key={label}>{label}</span>)}</div>
          {rows.map(c=><button type="button" className="oi-child" key={c.path.join('.')} onClick={()=>enter(c.path)}>
             <strong>{c.label}</strong><Changes r={c} view={view} fields={fields}/><I k="right" s={18}/>
          </button>)}
        </div>
      </Card>
      <header><h2><I k="sparkle"/>智询研判</h2>
        <div className="oi-controls"><div role="group" aria-label="洞察深度">
          {['初步洞察','深度洞察'].map((label,i)=><button key={label} aria-pressed={deep===!!i} onClick={()=>expand(!!i)}>{label}</button>)}
        </div></div>
      </header>
      <div className="oi-blocks">
        <Card className="oi-panel"><h2>人员去向</h2>
          <h3>{gain.change>0&&leaders.length===1?gain.label+'增员最多，本月净增 '+gain.change+' 人':flowNote}</h3>
          {t.hires!=null&&<p>入职 {t.hires} 人，离职 {t.exits} 人。{root?'集团内部调动相互抵消。':t.transfers?'跨单位净调'+(t.transfers>0?'入 ':'出 ')+Math.abs(t.transfers)+' 人。':'跨单位调入调出相抵。'}</p>}
          {deep&&children.filter(c=>c.transfers!==0).map(c=><button className="oi-link" key={c.label} onClick={()=>enter(c.path)}>
             {c.label}净调{c.transfers>0?'入':'出'} {Math.abs(c.transfers)} 人<I k="right" s={17}/></button>)}
          {deep&&!children.some(c=>c.transfers)&&<p>上年同期在岗 {num(t.year)} 人，本月同比{signed(count-t.year)}。</p>}
        </Card>
        <Card className="oi-panel"><h2>交付与投入</h2>
          <h3>{late.length?late.length+' 个'+tier+'有 '+(w.due-w.met)+' 项工作未按期验收':'本月到期工作全部按期验收'}</h3>
          <p>{rising} 个{tier}投入率上升，整体同比{point(r.yearChange)}。</p>
          {deep&&<><p>出差由 {r.lastTravel} 次变为 {r.travel} 次，休假由 {num(r.lastLeave)} 小时变为 {num(r.leave)} 小时。</p>
            {late.slice(0,3).map(c=><button className="oi-link" key={c.label} onClick={()=>enter(c.path)}>
              {c.label} · 下月计划交付 {c.upcoming} 项，投入率 {ratio(c.rate)}<I k="right" s={17}/></button>)}</>}
        </Card>
      </div>
    </section>
  </section>
}
