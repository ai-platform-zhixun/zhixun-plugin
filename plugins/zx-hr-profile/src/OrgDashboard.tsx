import {BriefCard,Extracts,useDepartmentReport} from './DepartmentReview'
import {PriorityCard,SkillSource,WorkEvidence,WorkTable,useDepartmentWork} from './WorkPriorities'
import { InsightLogo } from './InsightLogo'
import { deriveStructure } from './structure-review'
// Keep the three executive measures visible together. The short synthesis and evidence on the right
// are explicit requirements. Each statement is constructed from the currently loaded scope.
import { useState, type ReactNode } from 'react'
import { I } from './Charts'
import { Card } from './ui'
import { GroupTitle } from './GroupTitle'
import { skillRows,workloadRows } from './review-evidence'
import { Summary } from './OrgInsights'
import { ShareRing, useInsightTopic } from './OrgTopics'
import { OrgComparison } from './OrgComparison'
import { PeopleSection, Operations, Deliveries } from './OrgSections'
import { diagnose, num, shift, share, type OpenDetail, type Signals } from './org-reading'

export type DashboardProps={
  title:string;unit?:string;count:number;insights:Signals
  enter:(path:number[])=>void;to:OpenDetail;more:()=>void;inspect:(id:string)=>void;ask:()=>void
  onEvidence?:(topic?:'职级'|'年龄')=>void
  careNames?:string[];teamContent?: ReactNode; heading?:string; report?:boolean
  assignment?:string;skillRows?:(string|number|null)[][]
}

function Saturation({run,mean,month}:{run:Signals['run'];mean?:number|null;month:string}){
 const line=(label:string,value:number|null|undefined,reference:number|null|undefined)=>{
   const delta=value==null||reference==null?null:+(value-reference).toFixed(2)
   const hint=reference==null||delta==null?'无同期集团数据':'集团平均 '+reference.toFixed(2)+'%，'+(delta===0?'持平':(delta>0?'高于':'低于')+'平均 '+Math.abs(delta).toFixed(2)+' 个百分点')
   return <span className="ev-period" title={hint}>
    <span>{label}</span><strong>{value==null?'—':value.toFixed(2)+'%'}</strong>
    <b aria-label={hint}>{delta==null?'—':delta===0?'持平':(delta>0?'↑ ':'↓ ')+Math.abs(delta).toFixed(2)}</b>
   </span>
 }
 return <span className="ev-saturation" title={'年均按年内 '+run.yearMonths+' 个已核月的总工时与可用工时计算'}>
   <span className="ev-rate-head">饱和度<span>比集团均值 · 百分点</span></span>
   {line(month,run.trend.at(-1)?.[1],mean)}
   {line('年均',run.yearAverage,run.groupYear)}
 </span>
}

function Usage({slots,count}:{slots:number;count:number}){
  return <div className="oi-independent">
    {slots>0&&slots>=count?<ShareRing value={count} total={slots} label="编制使用率"/>:
      <b className="od-over">{share(count,slots)}</b>}
    编制使用率
  </div>
}
type TeamRowProps={label:'组织结构'|'人员配置'|'组织能力';text:string;alert:boolean;open:()=>void}
function TeamRow({label,text,alert,open}:TeamRowProps){
  const status=alert?'提醒':'正常'
  const short=text.length>18?text.replace(/岗?(缺|超)编 (\d+) 人/g,'$1$2人'):text
  return <button type="button" data-team-row={label} data-team-status={status}
    aria-label={label+'，'+status+'，'+text} title={label+' · '+status+' · '+text} onClick={open}>
    <i aria-hidden="true"/><b>{label}</b><span>{short}</span><I k="right" s={16}/>
  </button>
}
export function OrgDashboard(props:DashboardProps){
  const {title,unit,count,insights:s,enter,to,ask}=props
  const {facts:f,run:r,work:w,children}=s
  const focused=props.teamContent!=null
  const {review,choose}=useInsightTopic()
  const [mode,select]=useState(0)
  const root=r.level==='集团'
  const tier=root?'单位':'部门'
  const a=diagnose(s,count)
  const model=useDepartmentReport(s)
  const data=model?.d??(focused?deriveStructure(s):undefined)
  const skills=skillRows(s), tasks=model?.counts[3]??skills.filter(v=>v.below||v.missing||v.advancedGap).length
  const jobs=workloadRows(s)
  const pressure=model?.hours.lasting??jobs.filter(v=>v.decision.warn).length
  const leave=model?.hours.rest??jobs.filter(v=>(v.leave??0)>20).length
  const day=r.day,month=s.review?.months?.at(-1)?.[0]??r.trend.at(-1)?.[0]
  const changeMonth=month?Number(month.slice(-2))+' 月':'已核'
  const runDetail=()=>props.report?choose(1):to(4)
  const date=day?Number(day.date.slice(5,7))+' 月 '+Number(day.date.slice(-2))+' 日':'当日'
  const alertCount=(n:number)=>n?n+' 项需关注':'正常'
  const movement=a.flow?'入职 '+s.team.hires+' · 离职 '+s.team.exits+(s.team.transfers?' · 净调'+(s.team.transfers>0?'入 ':'出 ')+Math.abs(s.team.transfers):''):''
  function evidence(topic?:'职级'|'年龄'){
    if(model&&!model.counts[topic?2:1])return to(topic?2:1)
    props.onEvidence?.(topic)
    choose(0,topic?'staffing':'structure')
  }
  const location=props.heading??(root?title+'画像':children?title:unit+' - '+title)
  const compare=(i:number)=>{select(i);choose(3)}
  const ctx={...props,a,compare}
  const {summary,changed}=useDepartmentWork(unit??'',title,s)
  const hasPlan=!children&&(summary.groups.length>0||changed)
  const workProps={summary,changed,period:w.period??'近期',smart:unit==='飞创公司'&&title==='智能产品部'&&w.period==='2026年'}
  const annual=!changed&&w.initiatives?.length&&!props.report?()=>to(1,'建设与应用'):undefined
  const attendanceMissing=!day||day.present==null||day.leave==null||day.travel==null
  const workMode=()=>to(3,a.missed?'本月交付':w.upcoming?'下月交付':'交付与验收')
  return <section className={focused?'oi-board od-board pf-board':'oi-board od-board'} data-detail={focused?false:undefined}
    data-report={props.report} aria-label="组织近期洞察">
    <div className="v2-title oi-title"><GroupTitle title={location}/></div>
    {model&&<BriefCard model={model}/>}
    <div className="oi-grid">
      <Summary icon="people" label="人员队伍" caption="在册人数"
        metric={<>{num(count)}<small>人</small></>}
        comparison={<span className="od-quota">核定 {num(f.slots)} 人{f.slots!==count?' · '+(count<f.slots?'少 ':'多 ')+Math.abs(f.slots-count)+' 人':''}</span>}
        baseline={<div className="od-baselines">
          <span title={a.flow||undefined}>与上月比 <b>{shift(a.change)}{movement&&<small className="od-flow-detail" aria-label={a.flow}>{movement}</small>}</b></span>
          {s.team.formed?<span>{s.team.formed.slice(0,4)} 年新设部门</span>:<span>与去年同期比 <b>{shift(a.year)}</b></span>}
        </div>}
        visual={<Usage slots={f.slots} count={count}/>}
        go={()=>model&&!model.counts.slice(1,4).some(Boolean)?to(1):choose(0)}>
        <div className="oi-note oi-team-notes">
          <TeamRow label="组织结构" text={data?data.count?data.count+' 项需关注':'正常':a.teamNote} alert={data?!!data.count:a.roleConcern} open={()=>evidence()}/>
          <TeamRow label="人员配置" text={data?alertCount(data.staffCount):a.config.text} alert={data?!!data.staffCount:a.config.alert} open={()=>evidence(data?'年龄':a.config.topic)}/>
          {data&&<TeamRow label="组织能力" text={skills.length?alertCount(tasks):'暂无记录'} alert={!!tasks} open={()=>model&&!tasks?to(3):choose(0,'capability')}/>}

        </div>
      </Summary>
      <Card className="oi-summary">
        <h2><button onClick={()=>model&&!model.counts[4]?to(4):choose(1)}><i><I k="graph" s={22}/></i>运行情况<I k="right" s={20}/></button></h2>
        <button type="button" className="ev-grid" data-annual={r.yearAverage!=null} onClick={runDetail} aria-label={'运行情况详情 · '+date}>
        {([['当日实际到岗',day?.present,'人','people'],[changeMonth+'饱和度',model?r.trend.at(-1)?.[1]:a.now,'%','clock'],['当日休假',day?.leave,'人','calendar'],['当日出差',day?.travel,'人','work']] as const).map(([label,value,unit,icon],i)=>
          i===1&&r.yearAverage!=null?<Saturation key={label} run={r} month={changeMonth} mean={f.groupRate}/>:
          <span key={label} title={i===1?month+' 已核工时 ÷ 可用工时':date+(day?.demo?' · 演示考勤':'')+' · '+(value==null?'当日记录不完整':label)}>
            <span><I k={icon} s={16}/>{label}</span>
            {value==null?<b className="ev-missing" aria-label="暂无记录">—</b>:<strong>{i===1?value.toFixed(model?2:1):num(value)}<small>{unit}</small></strong>}
          </span>)}
        </button>
        <div className="ev-links">
          {r.rank!=null&&r.peers>0&&<button className="di-rank" data-alert={model?.hours.ranked} onClick={()=>model&&!model.counts[4]?to(4):choose(1)}>集团饱和度排名<b>第 {r.rank} / {r.peers} 名</b><I k="right" s={16}/></button>}
          <button onClick={runDetail} data-alert={model?!!model.counts[4]:jobs.length?!!pressure:!!(f.high||f.sustained)}>工作负荷<b>{model?model.hours.high+' 人高负荷 · '+model.hours.lasting+' 人持续':(f.sustained)?f.sustained+' 人持续高负荷':jobs.length?alertCount(pressure):f.high+' 人高负荷'}</b><I k="right" s={16}/></button>
          <button onClick={model&&!leave?runDetail:()=>choose(1)} data-alert={!!leave} data-missing={attendanceMissing&&!leave}>出勤休假<b>{leave?alertCount(leave):attendanceMissing?'当日记录不全':model?date+' · 演示':jobs.length?'正常':'查看月度记录'}</b><I k="right" s={16}/></button>
        </div>
      </Card>
      {hasPlan?<PriorityCard {...workProps} go={()=>choose(2)} annual={annual}/>:
      <Summary icon="work" label="重点工作" caption={s.review?.months?.length?changeMonth+'按期验收':'本月按期验收'}
        metric={w.due?<>{num(w.met)}<small> / {num(w.due)} 项</small></>:'—'}
        comparison={<span className="od-quota">下月交付 {num(w.upcoming)} 项</span>}
        baseline={<div className="od-baselines">
          <span>{w.conditions?.length?'有条件通过':'未按期'} <b>{w.conditions?.length||a.missed} 项</b></span>
          <span>下次交付 <b>{f.next?Number(f.next[1].slice(5,7))+' 月 '+Number(f.next[1].slice(-2))+' 日':'—'}</b></span>
        </div>}
        visual={<div className="oi-independent">{w.due>0&&<><ShareRing value={w.met} total={w.due} label="按期率"/>按期率</>}</div>}
        note={a.workNote} alert={a.workRisk} go={()=>choose(2)} open={()=>choose(2)}/>}
    </div>
    {(!model||model.insight)&&<Card className="od-summary">
      <header><InsightLogo size={30}/><h2>综合洞察</h2></header>
      {model?.insight?<p><b>{model.insight.title}</b>　{model.insight.analysis}<strong>建议　{model.insight.advice}</strong></p>:<p>{a.reading}{a.action&&<strong>建议　{a.action}</strong>}</p>}
      {!props.report&&<button onClick={ask}>追问智询<I k="right" s={17}/></button>}
    </Card>}
    <section ref={review} className="oi-review" aria-label="组织分析">
      <div className="od-stack">
        {model?<>{[0,1].map(topic=>{
          const list=topic?[4]:[1,2,3]
          if(!list.some(i=>model.counts[i]))return null
          return <section key={topic} data-topic={topic} className="sr-briefs dm-chapter" tabIndex={-1}>
            <div className="dm-chapter-title"><h2><I k={topic?'graph':'people'} s={23}/>{topic?'运行情况':'人员队伍'}</h2>
              {!topic&&!props.report&&<button aria-label={'成员 '+count} onClick={props.more}>成员名册</button>}</div>
            {list.map(tab=><Extracts key={tab} model={model} tab={tab} open={to} report={props.report} names={props.careNames}/>)}
          </section>
        })}</>:<><WorkEvidence.Provider value={hasPlan?summary:null}><PeopleSection {...ctx}/></WorkEvidence.Provider>
        <Operations {...ctx}/></>}
        {children&&<OrgComparison rows={children} enter={enter} tier={tier} mode={mode} select={select}/>}
        <Deliveries {...ctx} openWork={workMode} decision={hasPlan?summary:undefined} table={hasPlan?<WorkTable {...workProps}/>:null}/>
        {model&&hasPlan&&<WorkEvidence.Provider value={summary}><details className="dm-skillsource"><summary>查看重点工作技能依据</summary><SkillSource/></details></WorkEvidence.Provider>}
      </div>
    </section>
  </section>
}
