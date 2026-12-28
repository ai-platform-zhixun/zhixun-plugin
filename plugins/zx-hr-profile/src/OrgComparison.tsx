import { ShareRing, shareText, TopicNav, useInsightTopic } from './OrgTopics'
import { I } from './Charts'
import { Card } from './ui'
import { GroupTitle } from './GroupTitle'
import { Summary, Trend, delta, num, type Period } from './OrgInsights'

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
const point=(n:number|null)=>n==null?'—':Math.abs(n)<.05?'持平':delta(Number(n.toFixed(1)),' 个百分点')
const signed=(n:number)=>!n?'持平':delta(n,' 人')
const ratio=(n:number|null)=>n==null?'—':n.toFixed(1)+'%'
const missed=(c:Child)=>c.due-c.met
const people=(x:number|null)=>x==null?'—':x+' 人'

function Movement({hires,exits}:{hires:number;exits:number}){
  return <div className="oi-flow">
    <span>入职<b>{hires}</b></span>
    <span>离职<b>{exits}</b></span>
  </div>
}

function Changes({r,view,fields}:{r:Child;view:number;fields:string[]}){
  if(view===1)return <><span data-field={fields[0]}>{num(r.count)} 人</span><span data-field={fields[1]}>{people(r.hires)}</span><span data-field={fields[2]}>{people(r.exits)}</span>
    <span data-field={fields[3]}>{r.hires==null?'—':signed(r.transfers)}</span><b data-field={fields[4]}>{signed(r.change)}</b></>
  if(view===2)return <><span data-field={fields[0]}>{r.due} 项</span><span data-field={fields[1]}>{r.met} 项</span>
    <b data-field={fields[2]} data-warn={!!missed(r)}>{missed(r)} 项</b><span data-field={fields[3]}>{shareText(r.met,r.due)}</span><span data-field={fields[4]}>{r.upcoming} 项</span></>
  if(view===3)return <><span data-field={fields[0]}>{ratio(r.rate===null||r.delta===null?null:r.rate-r.delta)}</span>
    <b data-field={fields[1]}>{ratio(r.rate)}</b><span data-field={fields[2]}>{point(r.delta)}</span><span data-field={fields[3]}>{point(r.yoy)}</span></>
  return <><span data-field={fields[0]}>{num(r.count)} 人</span><b data-field={fields[1]} data-shift={r.change!==0}>{signed(r.change)}</b>
    <span data-field={fields[2]}>{r.due?r.met+' / '+r.due+' 项':'—'}</span>
    <span data-field={fields[3]} data-warn={!!missed(r)}>{missed(r)?missed(r)+' 项':'—'}</span>
    <span data-field={fields[4]}>{ratio(r.rate)}</span></>
}

export function OrgComparison({title,count,insights,enter,to}:{title:string;count:number;insights:Rollup;
  enter:(p:number[])=>void;to:(i:number)=>void}){
  const {children,team:t,work:w,run:r}=insights
  const {review,view,choose}=useInsightTopic()
  const root=r.level==='集团'
  const tier=root?'单位':'部门'
  const now=r.trend.at(-1)?.[1]??null
  const most=(fn:(c:Child)=>number)=>[...children].sort((a,b)=>fn(b)-fn(a))
  const gain=most(c=>c.change)[0],loss=most(c=>-c.change)[0]
  const pressure=most(c=>c.delta??-Infinity)[0]
  const late=most(missed).filter(c=>missed(c)>0)
  const leaders=children.filter(c=>c.change===gain.change)
  const flowNote=!gain?'暂无下级组织明细':gain.change>0?(leaders.length===2?leaders[0].label+'、'+leaders[1].label+'各净增 '+gain.change+' 人':
    gain.label+'净增 '+gain.change+' 人'):
    loss?.change<0?loss.label+'净减 '+(-loss.change)+' 人':'各'+tier+'在岗人数与上月持平'
  const other=late[1]&&missed(late[1])===missed(late[0])?'、'+late[1].label+'各':''
  const workNote=!w.due?'本月没有到期工作':late.length?late[0].label+other+' '+missed(late[0])+' 项未按期':'各'+tier+'本月均按期验收'
  const rising=children.filter(c=>(c.delta??0)>.05).length
  const runNote=pressure?.delta!=null&&pressure.delta>.05?pressure.label+'上升 '+pressure.delta.toFixed(1)+' 个百分点':
    rising+' 个'+tier+'的投入率上升'
  const changeFocus=gain?.change>0?gain:loss
  const topics=[[tier+'对比','table'],['人员流动','people'],['重点工作','work'],['运行情况','graph']] as const
  const headings=[(root?'直属单位':'所属部门')+'对比','人员流动','重点工作','运行情况']
  const observations=[
    '',
    '上月在岗 '+num(t.last)+' 人，去年同期 '+num(t.year)+' 人',
    !w.due?'本月无到期任务':late.length?late.length+' 个'+tier+'共 '+(w.due-w.met)+' 项未按期验收':'本月到期工作全部按期验收',
    rising+' 个'+tier+'投入率上升，整体同比 '+point(r.yearChange)
  ]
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
        note={flowNote} go={()=>choose(1)} open={()=>leaders.length===1&&changeFocus?.change?enter(changeFocus.path):choose(1)}/>
      <Summary icon="work" label="重点工作" caption="本月按期验收"
        metric={w.due?<>{w.met}<small> / {w.due} 项</small></>:'—'} comparison={<b>下月计划交付 {w.upcoming} 项</b>}
        visual={<ShareRing value={w.met} total={w.due} label="按期率"/>}
        note={workNote} alert={late.length>0} go={()=>choose(2)} open={()=>choose(2)}/>
      <Summary icon="graph" label="运行情况" caption="11 月工时投入率"
        metric={now==null?'—':<>{now.toFixed(1)}<small>%</small></>} comparison={<b>环比 {point(r.change)}</b>}
        visual={<Trend points={r.trend} mini/>} note={runNote} alert={(pressure?.delta??0)>2} go={()=>choose(3)}
        open={()=>pressure?.delta&&pressure.delta>0?enter(pressure.path):choose(3)}/>
    </div>
    <section ref={review} className="oi-review" aria-label="下级组织分析">
      <TopicNav items={topics} view={view} choose={choose}/>
      <Card className="oi-list">
        <header>
          <h2>{headings[view]}</h2>
          {observations[view]&&<span className="oi-observation">{observations[view]}</span>}
          <button className="oi-link" onClick={()=>to(1)}>结构图<I k="right" s={17}/></button>
        </header>
        <div className="oi-rows" data-view={view}>
          <div className="oi-columns"><span>{tier}</span>{fields.map(label=><span key={label}>{label}</span>)}</div>
          {rows.map(c=><button type="button" className="oi-child" key={c.path.join('.')} onClick={()=>enter(c.path)}>
             <strong>{c.label}</strong><Changes r={c} view={view} fields={fields}/><I k="right" s={18}/>
          </button>)}
        </div>
        {view===1&&t.hires!=null&&<div className="oi-context">
          <span>入职 {t.hires} 人，离职 {t.exits} 人。{root?'集团内部调动相互抵消。':t.transfers?'跨单位净调'+(t.transfers>0?'入 ':'出 ')+Math.abs(t.transfers)+' 人。':'跨单位调入调出相抵。'}</span>
          {children.filter(c=>c.transfers!==0).map(c=><button className="oi-link" key={c.label} onClick={()=>enter(c.path)}>
            {c.label}净调{c.transfers>0?'入':'出'} {Math.abs(c.transfers)} 人<I k="right" s={17}/></button>)}
        </div>}
        {view===2&&late.length>0&&<div className="oi-context">
          {late.slice(0,3).map(c=><button className="oi-link" key={c.label} onClick={()=>enter(c.path)}>
            {c.label} · 下月交付 {c.upcoming} 项，投入率 {ratio(c.rate)}<I k="right" s={17}/></button>)}
        </div>}
        {view===3&&<div className="oi-context">
          <span>出差 {num(r.lastTravel)} → {num(r.travel)} 次</span>
          <span>休假 {num(r.lastLeave)} → {num(r.leave)} 小时</span>
        </div>}
      </Card>
    </section>
  </section>
}
