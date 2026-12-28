import { InsightLogo } from './InsightLogo'
import { deriveStructure } from './structure-review'
// Keep the three executive measures visible together. The short synthesis and evidence on the right
// are explicit requirements. Each statement is constructed from the currently loaded scope.
import { useState, type ReactNode } from 'react'
import { I } from './Charts'
import { Card } from './ui'
import { GroupTitle } from './GroupTitle'
import { Summary, Trend } from './OrgInsights'
import { ShareRing, TopicNav, useInsightTopic } from './OrgTopics'
import { OrgComparison } from './OrgComparison'
import { PeopleSection, Operations, Deliveries } from './OrgSections'
import { diagnose, num, point, shift, share, type OpenDetail, type Signals } from './org-reading'

export type DashboardProps={
  title:string;unit?:string;count:number;insights:Signals
  enter:(path:number[])=>void;to:OpenDetail;more:()=>void;inspect:(id:string)=>void;ask:()=>void
  onEvidence?:(topic?:'职级'|'年龄')=>void
  teamContent?: ReactNode; heading?:string; report?:boolean
  assignment?:string;skillRows?:(string|number|null)[][]
}

function Usage({slots,count}:{slots:number;count:number}){
  return <div className="oi-independent">
    {slots>0&&slots>=count?<ShareRing value={count} total={slots} label="编制使用率"/>:
      <b className="od-over">{share(count,slots)}</b>}
    编制使用率
  </div>
}
type TeamRowProps={label:'组织结构'|'人员配置';text:string;alert:boolean;open:()=>void}
function TeamRow({label,text,alert,open}:TeamRowProps){
  const status=alert?'提醒':'正常'
  const short=text.length>18?text.replace(/岗?(缺|超)编 (\d+) 人/g,'$1$2人'):text
  return <button type="button" data-team-row={label} data-team-status={status}
    aria-label={label+'，'+status+'，'+text} title={label+' · '+status+' · '+text} onClick={open}>
    <i aria-hidden="true"/><b>{label}</b><span>{short}</span>
  </button>
}
export function OrgDashboard(props:DashboardProps){
  const {title,unit,count,insights:s,enter,to,more,ask}=props
  const {facts:f,run:r,work:w,children}=s
  const focused=props.teamContent!=null
  const {review,view,choose}=useInsightTopic()
  const [mode,select]=useState(0)
  const root=r.level==='集团'
  const tier=root?'单位':'部门'
  const topics=[['人员队伍','people'],['运行情况','graph'],['重点工作','work']] as const
  const a=diagnose(s,count)
  const data=focused?deriveStructure(s):undefined
  const onDuty=s.team.staffing?.onDuty??s.team.capacity?.available
  const movement=a.flow?'入职 '+s.team.hires+' · 离职 '+s.team.exits+(s.team.transfers?' · 净调'+(s.team.transfers>0?'入 ':'出 ')+Math.abs(s.team.transfers):''):''
  function evidence(topic?:'职级'|'年龄'){
    props.onEvidence?.(topic)
    choose(0,topic?'staffing':'structure')
  }
  const location=props.heading??(root?title+'画像':children?title:unit+' - '+title)
  const compare=(i:number)=>{select(i);choose(3)}
  const ctx={...props,a,compare}
  const workMode=()=>to(3,a.missed?'本月交付':w.upcoming?'下月交付':'交付与验收')
  return <section className={focused?'oi-board od-board pf-board':'oi-board od-board'} data-detail={focused?false:undefined}
    data-report={props.report} aria-label="组织近期洞察">
    <div className="v2-title oi-title"><GroupTitle title={location}/></div>
    <div className="oi-grid">
      <Summary icon="people" label="人员队伍" caption="在册人数"
        metric={<>{num(count)}<small>人</small></>}
        comparison={<span className="od-quota">核定 {num(f.slots)} 人{onDuty!=null?' · 实际在岗 '+num(onDuty)+' 人':f.slots!==count?' · '+(count<f.slots?'少 ':'多 ')+Math.abs(f.slots-count)+' 人':''}</span>}
        baseline={<div className="od-baselines">
          <span title={a.flow||undefined}>与上月比 <b>{shift(a.change)}{movement&&<small className="od-flow-detail" aria-label={a.flow}>{movement}</small>}</b></span>
          {s.team.formed?<span>{s.team.formed.slice(0,4)} 年新设部门</span>:<span>与去年同期比 <b>{shift(a.year)}</b></span>}
        </div>}
        visual={<Usage slots={f.slots} count={count}/>}
        go={()=>choose(0)}>
        <div className="oi-note oi-team-notes">
          <TeamRow label="组织结构" text={data?data.count?data.count+' 项需关注':'正常':a.teamNote} alert={data?!!data.count:a.roleConcern} open={()=>evidence()}/>
          <TeamRow label="人员配置" text={data?data.staffAlert?'1 项需关注':data.smart&&data.prof?'正常':data.prof?'近三年新入职 '+data.fresh+' 人':'暂无记录':a.config.text} alert={data?data.staffAlert:a.config.alert} open={()=>evidence(data?'年龄':a.config.topic)}/>
        </div>
      </Summary>
      <Summary icon="graph" label="运行情况" caption="本月工时投入率"
        metric={a.now==null?'—':<>{a.now.toFixed(1)}<small>%</small></>}
        comparison={<span className="od-quota">高负荷 <b>{f.high}</b> 人</span>}
        baseline={<div className="od-baselines">
          <span>与上月比 <b>{point(r.change)}</b></span>
          {s.team.formed?<span>新设部门，暂无同期数据</span>:<span>与去年同期比 <b>{point(r.yearChange)}</b></span>}
        </div>}
        visual={<Trend points={r.trend} mini/>} note={a.highNote}
        alert={!!(f.sustained||f.frequent)} go={()=>choose(1)} open={()=>choose(1)}/>
      <Summary icon="work" label="重点工作" caption="本月按期验收"
        metric={w.due?<>{num(w.met)}<small> / {num(w.due)} 项</small></>:'—'}
        comparison={<span className="od-quota">下月交付 {num(w.upcoming)} 项</span>}
        baseline={<div className="od-baselines">
          <span>未按期 <b>{a.missed} 项</b></span>
          <span>下次交付 <b>{f.next?Number(f.next[1].slice(5,7))+' 月 '+Number(f.next[1].slice(-2))+' 日':'—'}</b></span>
        </div>}
        visual={<div className="oi-independent">{w.due>0&&<><ShareRing value={w.met} total={w.due} label="按期率"/>按期率</>}</div>}
        note={a.workNote} alert={a.workRisk} go={()=>choose(2)} open={()=>choose(2)}/>
    </div>
    <Card className="od-summary">
      <header><InsightLogo size={30}/><h2>综合洞察</h2></header>
      <p>{a.reading}{a.action&&<strong>建议　{a.action}</strong>}</p>
      {!props.report&&<button onClick={ask}>追问智询<I k="right" s={17}/></button>}
    </Card>
    <section ref={review} className="oi-review" aria-label="组织分析">
      <TopicNav items={children?[...topics,[tier+'对比','table']]:topics} view={view} choose={choose}>
        {!children&&!props.report&&<button type="button" className="oi-members" onClick={more} aria-label={'成员 '+count}><I k="people" s={20}/>成员名册<I k="right" s={17}/></button>}
      </TopicNav>
      <div className="od-stack">
        <PeopleSection {...ctx}/>
        <Operations {...ctx}/>
        <Deliveries {...ctx} openWork={workMode}/>
        {children&&<OrgComparison rows={children} enter={enter} tier={tier} mode={mode} select={select}/>}
      </div>
    </section>
  </section>
}
