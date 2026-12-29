import type {AskProfile} from './ProfileQuestions'
import { AbilityBrief } from './ProfessionalReview'
import { Reading, ReviewBriefs } from './StructureReview'
import { deriveStructure } from './structure-review'
import { type ReactNode } from 'react'
import { ManagementEvidence, ProfessionalGrades } from './StaffingEvidence'
import { Card } from './ui'
import { I } from './Charts'
import { BranchMap } from './OrgSections'
import { OrgDashboard } from './OrgDashboard'
import { Composition } from './OrgInsights'
import { num } from './org-reading'
import { assess, type Assessment, type FocusProfile } from './focus-reading'

type Props={
  p:FocusProfile&{subtitle?:string};name:string;tab:number;report:boolean;year?:number;plan:(y:number)=>void;topic:string;select:Pick;role:string;highlight:Pick
  enter:(path:number[])=>void;to:(tab:number,table?:string)=>void;more:()=>void
  ask:AskProfile;inspect:(id:string)=>void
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
  return <div className="pf-grades" role="list" aria-label="在册职级分布">
    {items.map(([title,n])=><div key={title} role="listitem">
      <span>{title}</span><i aria-hidden><b style={{width:100*n/total+'%'}}/></i>
      <strong>{n} 人</strong><span>{Number((100*n/total).toFixed(1))}%</span>
    </div>)}
  </div>
}

function Finding({value}:{value:Assessment}){
  return <Reading>{{analysis:value.evidence,advice:value.action}}</Reading>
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
    {action&&<button className="pf-link" aria-label={label+"维度详情"} onClick={action}>维度详情<I k="right" s={16}/></button>}
  </header>
}
const short=(label:string)=>label.replace(/^人工智能(?=产品经理|应用工程师|评测工程师)/,'')
function Comparison({a,go,role}:{a:Stats;role:string;go:Pick}){
  const shown=a.rows
  const max=Math.max(1,...shown.flatMap(r=>[r.slots,r.target??0]))
  if(!shown.length)return <div className="pf-empty">暂无岗位记录</div>
  return <div className="pf-compare" role="group" aria-label="岗位编制与年度规划">
    <div className="pf-key"><span>岗位</span><span>人数</span>
      <span><i/>核编</span><span><i/>规划</span></div>
    {shown.map(r=>{
      const value=r.target
      const name=short(r.label)
      return <button type="button" key={r.label} data-chosen={role===r.label} onClick={()=>go(r.label)}
        aria-label={r.label+'，核编 '+r.slots+' 人，规划 '+(value==null?'待核':value+' 人')}>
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
export const organizationDimensions=['组织结构','人员配置','组织能力','工作投入']
export function DimensionPending({tab,back}:{tab:number;back:()=>void}){
  const label=organizationDimensions[tab-1]
  return <section className="pf-pending" aria-label={label}>
    <I k={['tree','people','medal','clock'][tab-1]} s={42}/>
    <h2>{label}</h2><p>内容待更新</p>
    <button type="button" onClick={back}><I k="back" s={18}/>返回智询洞察</button>
  </section>
}

export function FocusBoard({p,tab,name,enter,to,more,ask,inspect,report,year,plan,topic,select,role,highlight}:Props){
  if(tab>0)return <DimensionPending tab={tab} back={()=>to(0)}/>
  const a=assess(p,year)
  const s=p.insights!,f=s.facts
  const {capacity,management,staffing:policy}=s.team
  const dutyCounts=policy??(capacity&&{leave:capacity.leave,onDuty:capacity.available})
  const n=p.count??0
  const g=a.groups.find(item=>item.label===topic)??a.groups.find(item=>item===a.people)??a.groups[0]
  const people=g??a.people
  const go=(label:string)=>highlight(role===label?'':label)
  const chosen=a.rows.find(row=>row.label===role)
  const duty=p.sections[0].tables.find(t=>t.title==='岗位职责')?.rows.find(r=>r.values[0]===role)
  const numbers=chosen?'核编 '+chosen.slots+' 人，在册 '+chosen.n+' 人'+(capacity?'，实际在岗 '+(capacity.roles.find(r=>r.label===chosen.label)?.available??chosen.n)+' 人':'')+(chosen.target!=null?'，'+a.year+' 年规划 '+chosen.target+' 人':'')+'。':''
  const open=(index:number)=>report?undefined:()=>to(index)
  const data=deriveStructure(s)
  const panels=data?<ReviewBriefs data={data} signals={s} open={to} report={report}/>:<div className="pf-columns di-runtime">
      <Card className="pf-pane pf-structure" tabIndex={-1} data-evidence="structure" aria-label="组织结构依据">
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
          {a.target==null?
            <BranchMap title={p.title} insights={s} onRole={go} {...{to,enter}}/>:
            <Comparison a={a} go={go} role={role}/>}
        </div>
        <div className="pf-conclusion">
          {policy&&<ManagementEvidence policy={policy} open={label=>{
            const row=s.children?.find(child=>child.label===label)
            if(row)enter(row.path)
          }}/>}
          {!!management?.length&&<p className="pf-leadership">{management.map(r=>r.title+' '+r.count+' 人').join('　·　')}　<span>计入产品经理序列</span></p>}
          {chosen?<><button className="pf-link" onClick={()=>highlight('')}>查看整体判断<I k="right" s={16}/></button>
            <h3>{chosen.label}</h3><p>{numbers}</p>{duty&&<div className="pf-context"><b>岗位职责</b><p>{duty.values[1]}</p><b>主要交付</b><p>{duty.values[2]}</p></div>}</>:
            <><h3>{a.structure.judgment}</h3><Finding value={a.structure}/>
</>}
        </div>
      </Card>
      <Card className="pf-pane pf-people" tabIndex={-1} data-evidence="staffing" aria-label="人员配置依据">
        <div className="pf-visual">
          <Heading icon="people" label="人员配置" action={open(2)}>
            <Options label="人员构成" value={g?.label??''} items={a.groups.map(i=>i.label)} onPick={select}/>
          </Heading>
          <div className="pf-metrics">
            <Metric label="在册" value={n} unit="人"/>
            {dutyCounts?<><Metric label="休产假" value={dutyCounts.leave} unit="人"/>
              <Metric label="实际在岗" value={dutyCounts.onDuty} unit="人"/></>:f.short||f.over?<><Metric label="岗位缺编" value={f.short} unit="人"/><Metric label="岗位超编" value={f.over} unit="人"/></>:
              <><Difference label="与上月比" current={n} previous={s.team.last}/>
              {!s.team.formed&&<Difference label="与去年同期比" current={n} previous={s.team.year}/>}</>}
          </div>
          {g?<div className="pf-chart">{g.label==='职级'?
            policy?<ProfessionalGrades policy={policy}/>:<GradeDistribution items={g.values} total={n}/>:
            <Composition label={g.label} items={g.values} total={n}/>}</div>:
            <div className="pf-empty">暂无人员构成记录</div>}
        </div>
        <div className="pf-conclusion">
          {policy?.leave?<p className="pf-leadership">休产假 {policy.leave} 人　<span>保留编制，不计入实际在岗</span></p>:null}
          {s.team.rotations?.map(row=><p className="pf-leadership" key={row.origin}>从{row.origin}轮入 {row.count} 人</p>)}
          {capacity&&<p className="pf-leadership">12 月入职 {capacity.hires} 人　<span>{capacity.roles.filter(r=>r.hires).map(r=>short(r.label)+' '+r.hires+' 人').join('、')}</span></p>}
          <h3>{people.judgment}</h3><Finding value={people}/>

        </div>
      </Card>
      {!!policy?.posts?.length&&<AbilityBrief signals={s} open={to} report={report}/>}
    </div>
  // The four professional pages have their own lifecycle. Keep every insight chapter on this page.
  return <OrgDashboard title={p.title} unit={p.subtitle} heading={name} count={n} insights={s}
    careNames={!report&&!s.children&&s.run.level==='部门'?p.sections[3]?.tables.find(t=>t.title==='持续高负荷')?.rows
      .filter(row=>row.values[1]===p.title&&typeof row.values[0]==='string').map(row=>String(row.values[0])):undefined}
    {...{enter,to,more,ask,inspect,report}} onEvidence={key=>{
      if(key)select(key)
      else highlight(a.roles.find(r=>!r.n&&r.slots>(r.frozen??0))?.label??'')
    }} teamContent={<>
      {panels}
      {!report&&a.years.length>0&&<div className="pf-footer"><span>规划依据　《人工智能行动计划》 · 队伍建设</span></div>}
    </>}/>
}
