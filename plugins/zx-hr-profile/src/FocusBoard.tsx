import { type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Card } from './ui'
import { I } from './Charts'
import { GroupTitle } from './GroupTitle'
import { Composition } from './OrgInsights'
import { num, type Signals } from './org-reading'
import { assess, type Assessment, type FocusProfile } from './focus-reading'

type Props={
  p:FocusProfile;name:string;tab:number;report:boolean;year?:number;plan:(y:number)=>void;topic:string;select:Pick;role:string;highlight:Pick
  enter:(path:number[])=>void;to:(tab:number,table?:string)=>void;more:()=>void
  children?:ReactNode
}
type Stats=ReturnType<typeof assess>
type Pick=(label:string)=>void
function Options({label,items,value,onPick}:{label:string;items:string[];value:string;onPick:Pick}){
  if(items.length<2)return null
  return <div className="pf-options" role="group" aria-label={label}>
    {items.map(item=><button type="button" aria-pressed={item===value} key={item} onClick={()=>onPick(item)}>{item}</button>)}
  </div>
}
function GradeDistribution({items,total}:{items:[string,number][];total:number}){
  return <div className="pf-grades" role="list" aria-label="在岗职级分布">
    {items.map(([title,n])=><div key={title} role="listitem">
      <span>{title}</span><i aria-hidden><b style={{width:100*n/total+'%'}}/></i>
      <strong>{n} 人</strong><span>{Number((100*n/total).toFixed(1))}%</span>
    </div>)}
  </div>
}

function Finding({value}:{value:Assessment}){
  return <div className="pf-finding">
    <p>{value.evidence}</p>
    <p><I k="sparkle" s={18}/><b>建议</b>{value.action}</p>
  </div>
}
function Metric({label,value,unit}:{label:string;value:number;unit:string}){
  return <div><span>{label}</span><strong>{num(value)}<small>{unit}</small></strong></div>
}
function Difference({label,current,previous}:{label:string;current:number;previous:number|null}){
  const delta=previous==null?null:current-previous
  return <div><span>{label}</span>
    {delta?<strong><em>{delta>0?'↑':'↓'}</em>{Math.abs(delta)}<small>人</small></strong>:
      <strong className="pf-steady">{delta===0?'持平':'—'}</strong>}
  </div>
}
function Heading({label,icon,action,children}:{label:string;icon:string;action?:()=>void;children?:ReactNode}){
  return <header className="pf-heading">
    <h2><i><I k={icon} s={22}/></i>{label}</h2>{children}
    {action&&<button className="pf-link" onClick={action}>查看详情<I k="right" s={16}/></button>}
  </header>
}
const short=(label:string)=>label.replace(/^人工智能(?=产品经理|应用工程师|评测工程师)/,'')
function Comparison({a,insights,go,enter,full,role}:{a:Stats;insights:Signals;role:string;go:Pick;enter:Props['enter'];full:boolean}){
  const planned=a.target!=null
  const orgs=insights.children
  const source=orgs?.map(c=>({label:c.label,n:c.count,slots:c.facts.slots,target:null,path:c.path}))??
    a.rows.map(r=>({...r,path:null}))
  const rows=planned?source:[...source].sort((x,y)=>Math.abs(y.n-y.slots)-Math.abs(x.n-x.slots)||y.n-x.n)
  const shown=planned||full?rows:rows.slice(0,4)
  const max=Math.max(1,...shown.flatMap(r=>[r.slots,planned?r.target??0:r.n]))
  if(!shown.length)return <div className="pf-empty">暂无岗位记录</div>
  return <div className="pf-compare" role="group" aria-label={planned?'岗位编制与年度规划':'编制与在岗对比'}>
    <div className="pf-key"><span>{orgs?'直属组织':'岗位'}</span><span>人数</span>
      <span><i/>核编</span><span><i/>{planned?'规划':'在岗'}</span></div>
    {shown.map(r=>{
      const value=planned?r.target:r.n
      const name=planned?short(r.label):r.label
      return <button type="button" key={r.label} data-chosen={role===r.label} onClick={()=>r.path?enter(r.path):go(r.label)}
        aria-label={r.label+'，核编 '+r.slots+' 人，'+(planned?'规划 ':'在岗 ')+(value==null?'待核':value+' 人')}>
        <span>{name}</span>
        <span className="pf-tracks" aria-hidden="true">
          <i style={{width:r.slots/max*100+'%'}}/>
          {value!=null&&<i style={{width:value/max*100+'%'}}/>}
        </span>
        <b>{r.slots}</b><b>{value??'—'}</b>
      </button>
    })}
  </div>
}
function RoleMap({p,a,to,enter,go}:{p:FocusProfile;go:Pick;a:Stats;to:Props['to'];enter:Props['enter']}){
  const orgs=p.insights!.children
  const records=p.sections[0]?.tables.find(t=>t.title==='岗位职责')?.rows??[]
  const jobs=a.rows
  const root=p.insights?.run.level==='集团'
  if(!orgs?.length&&!jobs.length)return null
  return <Card className="pf-map">
    <header><h2>{orgs?root?'直属单位':'下设部门':'岗位设置'}</h2>
      <button className="pf-link" onClick={()=>to(1)}>{orgs?'查看组织结构':'查看岗位职责'}<I k="right" s={16}/></button>
    </header>
    <div className="pf-nodes" data-org={!!orgs} data-short={!orgs&&jobs.length<=4}>
      {orgs?orgs.map(o=><button key={o.label} onClick={()=>enter(o.path)}>
        <strong>{o.label}</strong><I k="right" s={18}/>
      </button>):jobs.map(r=>{
        const row=records.find(t=>t.values[0]===r.label)
        return <button key={r.label} onClick={()=>go(r.label)}>
          <strong>{r.label}</strong><I k="right" s={17}/>
          <span>核编 {r.slots} 人　 在岗 {r.n} 人</span>
          {row&&<span>{row.values[1]}</span>}
        </button>
      })}
    </div>
  </Card>
}

export function FocusBoard({p,tab,name,enter,to,more,report,children,year,plan,topic,select,role,highlight}:Props){
  const reduced=useReducedMotion()
  const a=assess(p,year)
  const s=p.insights!,f=s.facts
  const {capacity,management}=s.team
  const n=p.count??0
  const g=a.groups.find(item=>item.label===topic)??a.groups[0]
  const detailed=tab===1||tab===2
  const people=g??a.people
  const go=(label:string)=>{
    if(!detailed)to(1,a.target==null?undefined:'岗位职责')
    highlight(role===label?'':label)
  }
  const chosen=a.rows.find(row=>row.label===role)
  const duty=p.sections[0].tables.find(t=>t.title==='岗位职责')?.rows.find(r=>r.values[0]===role)
  const reporting=(p.sections[0] as {hierarchy?:{branches:[string,number][]}}).hierarchy
  const spans=reporting?.branches.slice().sort((a,b)=>b[1]-a[1])??[]
  const outside=s.team.outside
  const numbers=chosen?'核编 '+chosen.slots+' 人，在岗 '+chosen.n+' 人'+(chosen.target!=null?'，'+a.year+' 年规划 '+chosen.target+' 人':'')+'。':''
  const open=(index:number)=>detailed||report?undefined:()=>to(index)
  return <motion.div className="pf-board" data-detail={detailed} data-report={report}
    initial={reduced?false:{opacity:0,y:4}} animate={{opacity:1,y:0}} transition={{duration:.18}}>
    <div className="v2-title oi-title"><GroupTitle title={name}/></div>
    <div className="pf-columns">
      {tab!==2&&<Card className="pf-pane pf-structure">
        <div className="pf-visual">
          <Heading icon="tree" label="组织结构" action={open(1)}>
            {a.years.length>0&&<Options label="岗位规划年度" items={a.years.map(y=>y+' 年')} value={a.year+' 年'}
              onPick={y=>plan(parseInt(y,10))}/>}
          </Heading>
          <div className="pf-metrics">
            <Metric label="核定编制" value={f.slots} unit="人"/>
            <Metric label="岗位类别" value={f.jobs} unit="类"/>
            {a.target==null?<Metric label="可用编制" value={f.slots-f.frozen} unit="人"/>:
              <Metric label={a.year+' 年规划'} value={a.target} unit="人"/>}
          </div>
          <Comparison {...{a,insights:s,enter}} full={detailed}
            go={go} role={role}/>
        </div>
        <div className="pf-conclusion">
          {!!management?.length&&<p className="pf-leadership">{management.map(r=>r.title+' '+r.count+' 人').join('　·　')}　<span>计入产品经理序列</span></p>}
          {chosen?<><button className="pf-link" onClick={()=>highlight('')}>查看整体判断<I k="right" s={16}/></button>
            <h3>{chosen.label}</h3><p>{numbers}</p>{duty&&<div className="pf-context"><b>岗位职责</b><p>{duty.values[1]}</p><b>主要交付</b><p>{duty.values[2]}</p></div>}</>:
            <><h3>{a.structure.judgment}</h3><Finding value={a.structure}/>
            {detailed&&a.matched&&<div className="pf-context">
              <b>岗位核对</b><p>{a.years[0]} 年规划的 {a.rows.length} 类岗位均已设置，核定人数逐项相符。</p>
              {spans.length>1&&spans[0][1]>spans[spans.length-1][1]&&<>
                <b>管理跨度</b><p>{spans[0][0]}直管 {spans[0][1]} 人，{spans[spans.length-1][0]}直管 {spans[spans.length-1][1]} 人。扩充前需核对带教和复核分工。</p></>}
            </div>}</>}
        </div>
      </Card>}
      {tab!==1&&<Card className="pf-pane pf-people">
        <div className="pf-visual">
          <Heading icon="people" label="人员配置" action={open(2)}>
            <Options label="人员构成" value={g?.label??''} items={a.groups.map(i=>i.label)} onPick={select}/>
          </Heading>
          <div className="pf-metrics">
            <Metric label="实际在岗" value={n} unit="人"/>
            {capacity?<><Metric label="休产假" value={capacity.leave} unit="人"/>
              <Metric label="当前可到岗" value={capacity.available} unit="人"/></>:f.short||f.over?<><Metric label="岗位缺编" value={f.short} unit="人"/><Metric label="岗位超编" value={f.over} unit="人"/></>:
              <><Difference label="与上月比" current={n} previous={s.team.last}/>
              <Difference label="与去年同期比" current={n} previous={s.team.year}/></>}
          </div>
          {g?<div className="pf-chart">{g.label==='职级'?<GradeDistribution items={g.values} total={n}/>:
            <Composition label={g.label} items={g.values} total={n}/>}</div>:
            <div className="pf-empty">暂无人员构成记录</div>}
        </div>
        <div className="pf-conclusion">
          {capacity&&<p className="pf-leadership">12 月入职 {capacity.hires} 人　<span>{capacity.roles.filter(r=>r.hires).map(r=>short(r.label)+' '+r.hires+' 人').join('、')}</span></p>}
          <h3>{people.judgment}</h3><Finding value={people}/>
          {detailed&&g?.label==='入职年限'&&outside!=null&&outside>0&&<div className="pf-context"><b>新人经历</b>
            <p>{f.fresh} 名集团新人中有 {outside} 人在入职前已有工作经历。带教可按已有经验和岗位任务分组。</p></div>}
        </div>
      </Card>}
    </div>
    {!report&&!detailed&&<RoleMap {...{p,a,to,enter,go}}/>}
    {!report&&detailed&&children}
    {!report&&!s.children&&!detailed&&<div className="pf-footer">
      {a.years.length>0&&<span>规划依据　《人工智能行动计划》 · 队伍建设</span>}
      <button className="pf-link" onClick={more} aria-label={'成员 '+n}>成员名册<I k="right" s={17}/></button>
    </div>}
  </motion.div>
}
