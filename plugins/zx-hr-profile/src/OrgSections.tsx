import { WorkJudgment,WorkProof } from './WorkPriorities'
import { workFinding,type WorkSummary } from './work-priorities'
import { DepartmentCard } from './StructureReview'
import { workloadRows } from './review-evidence'
import { useState, type ReactNode } from 'react'
import { Card } from './ui'
import { I } from './Charts'
import { Composition, Trend } from './OrgInsights'
import type { DashboardProps } from './OrgDashboard'
import { day, diagnose, num, point, ranked, rate, share, type Child } from './org-reading'

type Context=DashboardProps & {a:ReturnType<typeof diagnose>;compare:(mode:number)=>void}
type Action={label:string;run:()=>void}
function Link({label,run}:Action){
  return <button type="button" className="oi-link" onClick={run}>{label}<I k="right" s={17}/></button>
}
function Chapter({index,title,icon,action,extra,children}:{
  index:number;title:string;icon:string;action?:Action;extra?:ReactNode;children:ReactNode
}){
  return <section className="od-group" data-topic={index} tabIndex={-1} aria-label={title+'分析'}>
    <Card className="od-section">
      <header><h2><I k={icon} s={24}/>{title}</h2><div className="od-actions">{extra}{action&&<Link {...action}/>}</div></header>
      {children}
    </Card>
  </section>
}
function Panel({title,graph,action,children}:{title:string;graph:ReactNode;action?:Action;children:ReactNode}){
  return <article className="od-panel">
    <div className="od-figure">{graph}</div>
    <div className="od-text"><h3>{title}</h3>{children}{action&&<Link {...action}/>}</div>
  </article>
}
function Bars({rows}:{rows:[string,number][]}){
  const max=Math.max(1,...rows.map(r=>r[1]))
  return <div className="od-bars">{rows.map(([label,n])=>
    <div key={label} className="oi-skill"><span>{label}</span>
      <i><i style={{width:share(n,max)}}/></i><b>{n} 人</b></div>)}</div>
}
export function BranchMap({title,insights:s,enter,to,onRole}:Pick<DashboardProps,'title'|'insights'|'enter'|'to'>&{onRole?:(label:string)=>void}){
  const roles=s.facts.roles??[]
  const nodes=s.children?.map(c=>({label:c.label,show:()=>enter(c.path),marked:c.facts.short>0||c.facts.over>0}))??
    roles.map(r=>({label:r.label,show:()=>onRole?onRole(r.label):to(2,'岗位配置'),marked:r.over>0||r.short>0}))
  return <div className="od-tree">
    <button onClick={()=>to(1)}><I k="org" s={18}/>{title}</button>
    <div data-many={nodes.length>8} data-org={!!s.children}>{nodes.map(({label,show,marked},i)=>
      <div key={i}><button onClick={show} data-gap={marked} title={marked?'有岗位超缺，查看'+label:'查看'+label}>{label}<I k="right" s={15}/></button></div>)}</div>
  </div>
}
function Distribution({ctx}:{ctx:Context}){
  const {insights:s,count,a,to,compare}=ctx
  const {facts:f,children:rows}=s
  const [mode,set]=useState(0)
  const ages:[string,number][]=[['35 岁以下',f.ages[0]],['35 至 44 岁',f.ages[1]],['45 岁及以上',f.ages[2]]]
  const known=f.ages.reduce((prev,n)=>prev+n,0)
  if(known<count)ages.push(['年龄待核',count-known])
  const gender:[string,number][]=[['男',f.men],['女',f.women]]
  if(f.men+f.women<count)gender.push(['未填',count-f.women-f.men])
  const party:[string,number][]=f.party==null?[]:[['党员',f.party],['其他',count-f.party]]
  const names=['年龄','性别','党员分布']
  const peers=ranked((rows??[]).filter(c=>c.facts.party!=null),r=>Number(r.facts.party)/r.count)
  const first=peers[0],last=peers.at(-1)
  const comparable=first&&last&&first!==last
  const partyText=(x:Child)=>x.label+' '+share(Number(x.facts.party),x.count)
  const details=mode===0?<><h4>{known<count?'有 '+(count-known)+' 人年龄待核':'45 岁及以上占 '+share(f.ages[2],count)}</h4>
    <p>年龄分布不能说明岗位缺人。人员配置应对照岗位空缺、专业职级和任职要求判断。</p></>:
    mode===1?<><h4>男 {f.men} 人，女 {f.women} 人</h4>
      <p>男性占 {share(f.men,count)}，女性占 {share(f.women,count)}。{rows?'可按下一级组织查看人数和构成。':''}</p></>:
    <><h4>{f.party==null?'本范围未展示党员统计':'党员 '+f.party+' 人，占 '+share(f.party,count)}</h4>
      <p>{comparable?'可比组织中，'+partyText(first)+'，'+partyText(last)+'。':''}仅展示部门汇总，人数过少时不显示。</p></>
  return <Panel title="人员配置" graph={<div className="od-distribution">
    <div className="od-switch" role="group" aria-label="人员构成">
      {names.map((name,i)=><button key={name} aria-pressed={mode===i} onClick={()=>set(i)}>{name}</button>)}
    </div>
    {mode===2&&f.party==null?<p>暂无可展示的汇总</p>:<Composition label={names[mode]} total={count} items={[ages,gender,party][mode]}/>}
  </div>} action={rows?{label:'对比各组织构成',run:()=>compare(4)}:{label:'查看年龄与梯队',run:()=>to(2,'年龄与梯队')}}>
    {details}
    <div className="od-pairs"><span>男 / 女 <b>{f.men} / {f.women}</b></span>{f.party!=null&&<span>党员 <b>{f.party} 人</b></span>}</div>
  </Panel>
}
export function PeopleSection(ctx:Context){
  const {insights:s,to,enter,a,compare,count,skillRows}=ctx
  const {facts:f,children:rows,team:t}=s
  const tier=s.run.level==='集团'?'直属单位':'所属部门'
  const roles=f.roles??[]
  const {misaligned,vacancy}=a
  const narrow=roles.find(r=>r.critical&&r.n>=2&&r.verified<2)
  const unchecked=skillRows?.find(r=>Number(r[1])>=2&&r[2]===0)
  const bars:[string,number][]=ranked(a.units,r=>r.verified).slice(0,5).map(r=>[r.name,r.verified])
  const description=rows?rows.length+' 个'+tier+'，'+f.jobs+' 类岗位':f.jobs+' 类岗位，'+count+' 人在册'
  const positions=misaligned?misaligned.label+'按岗核对，缺 '+misaligned.facts.short+' 人、超 '+misaligned.facts.over+' 人。':
      a.mix&&roles.length?a.structure+'。':vacancy?.facts.short?vacancy.label+'有 '+vacancy.facts.short+' 个可补名额。':
      '各岗位在册人数与可用名额相符。'
  const match=misaligned??(vacancy?.facts.short?vacancy:undefined)
  const focus=rows&&match?{label:'查看'+match.label,run:()=>enter(match.path)}:
    {label:'核对岗位与编制',run:()=>rows?compare(0):to(2,'岗位配置')}
  return <Chapter index={0} title="人员队伍" icon="people"
    extra={!rows&&!ctx.report&&<button type="button" className="oi-link" onClick={ctx.more} aria-label={'成员 '+count}><I k="people" s={18}/>成员名册</button>}
    action={{label:'查看组织结构',run:()=>to(1)}}>
    {ctx.teamContent??<>
    <Panel title="组织结构" graph={<BranchMap {...ctx}/>} action={focus}>
      <h4>{description}</h4>
      <p>{positions}{f.critical>0?(rows?(s.run.level==='集团'?'集团':'公司'):'其中')+'关键岗缺 '+f.critical+' 人。':''}</p>
      <div className="od-pairs">
        {f.frozen>0&&<span>冻结 <b>{f.frozen} 人</b></span>}<span>可用编制 <b>{num(f.slots-f.frozen)} 人</b></span><span>在册 <b>{num(count)} 人</b></span>
        {a.gap!==0&&<span>净差 <b>{a.gap>0?'缺 ':'超 '}{Math.abs(a.gap)} 人</b></span>}
      </div>
    </Panel>
    <Distribution ctx={ctx}/>
    </>}
    {t.hires!=null&&t.exits!=null&&rows&&<button className="od-flow" onClick={()=>compare(3)}>本月入职 {t.hires} 人，离职 {t.exits} 人{t.transfers?'，净调'+(t.transfers>0?'入 ':'出 ')+Math.abs(t.transfers)+' 人':''}<I k="right" s={17}/></button>}
    {!rows&&ctx.teamContent&&!s.team.staffing?.posts?.length?<div className="di-runtime">
      <DepartmentCard name="组织能力" evidence="capability" open={()=>to(3)} report={ctx.report}
        reading={{analysis:unchecked?unchecked[0]+'有 '+unchecked[1]+' 人登记，尚无同项独立验收记录。':
          narrow?narrow.label+'仅 '+narrow.verified+' 人有独立记录，岗位替代能力有限。':
          '有 '+num(f.verified)+' 人具备独立履职记录，缺少记录不能据此认定能力不足。',
          advice:'结合岗位要求和同类工作的验收结果，确定可独立承担工作的人员。'}}>
        <div className="sr-panel"><h3>独立履职人数{a.units.length>5?' · 前五':''}</h3>
          {bars.length?<Bars rows={bars}/>:<p>暂无独立履职记录</p>}</div>
      </DepartmentCard>
    </div>:
    (!s.team.staffing?.posts?.length||!!rows)&&<Panel title="组织能力" graph={bars.length?<><div className="od-chartlabel">{a.units.length>5?'独立履职人数 · 前五':'独立履职人数'}</div><Bars rows={bars}/></>:<p>暂无独立履职记录</p>}
      action={{label:unchecked?'逐项核对技能':'查看履职证据',run:()=>to(3,rows?'履职与交付':unchecked?'技能核对':'独立履职记录')}}>
      <h4>{num(f.verified)} 人有独立履职记录</h4>
      <p>{unchecked?unchecked[0]+'有 '+unchecked[1]+' 人登记，尚无同项独立验收记录。现有登记不足以支持扩大专业授权。':
        narrow?narrow.label+'仅 '+narrow.verified+' 人有独立记录，暂不宜认定同岗人员均能替代。':
        '还有 '+(count-f.verified)+' 人暂无独立验收记录，不能据此认定能力不足。'}</p>
    </Panel>}
  </Chapter>
}
export function Operations({insights:s,compare,to,a,enter,report,teamContent}:Context){
  const {run:r,facts:f,children:rows}=s
  const keys=rows?ranked(rows,x=>x.count?x.facts.sustained/x.count:0).slice(0,3):[]
  const pointText=a.difference==null?'—':Math.abs(a.difference)<.05?'持平':(a.difference>0?'高 ':'低 ')+num(Number(Math.abs(a.difference).toFixed(1)))+' 个百分点'
  if(!rows&&teamContent){
    const pressure=workloadRows(s)
    return <Chapter index={1} title="运行情况" icon="graph">
      <div className="di-runtime">
        <DepartmentCard name="工时投入" evidence="effort" open={()=>to(4)} report={report} reading={a.loadDecision}>
          <div className="di-split ev-split">
            <div className="sr-panel"><h3>近六个月工时饱和度</h3><Trend points={r.trend}/>
              <div className="di-note">与上月比{point(r.change)} · {s.team.formed?'新设部门暂无同期数据':'与去年同期比'+point(r.yearChange)}</div>
            </div>
            <div className="sr-panel di-pressure"><h3>岗位高负荷分布</h3>
              <div><span>岗位</span><span>高负荷 / 总人数</span><span>连续三个月</span></div>
              {pressure.slice(0,5).map(row=><button key={row.job} onClick={()=>to(4,'岗位负荷')} disabled={report}>
                <strong>{row.job}</strong><span><i><i style={{width:share(row.high,row.n)}}/></i>{row.high} / {row.n}</span>
                <b data-lower={!!row.lasting}>{row.lasting==null?'—':row.lasting+' 人'}</b>
              </button>)}
              {!pressure.length&&<p>暂无同期岗位工时明细</p>}
              <div className="di-note">个人饱和度超过 110% 计为高负荷</div>
            </div>
          </div>
          <div className="di-meta">
            {f.groupRate!=null&&<span>与集团平均值 {rate(f.groupRate)} 比{pointText}{r.rank!=null&&' · 同班制第 '+r.rank+' / '+r.peers+' 名'}</span>}
            <span>出差 <b>{f.travel} 次</b>，上月 {f.previous} 次</span>
            <span>休假 <b>{num(r.leave)} 小时</b>，上月 {num(r.lastLeave)} 小时</span>
          </div>
          {f.frequent>0&&<div className="di-note">{a.travel?.label} {a.travel?.facts.frequent??f.frequent} 人当月出差至少 3 次，出差计入工作投入。</div>}
          {r.day&&r.day.present==null&&<div className="di-note">{r.day.date} 当日记录不完整，在岗人数不能替代实际到岗。</div>}
        </DepartmentCard>
      </div>
    </Chapter>
  }
  return <Chapter index={1} title="运行情况" icon="graph" action={rows?{label:'对比各组织运行',run:()=>compare(1)}:
    {label:'运行情况详情',run:()=>to(4)}}>
    <Panel title="负荷与出勤" graph={<><div className="od-chartlabel">近六个月工时投入率</div><Trend points={r.trend}/></>}>
      <h4>{f.high} 人高负荷，{f.sustained} 人连续三个月高负荷</h4>
      <p>与上月比{point(r.change)}。{s.team.formed?'新设部门，暂无同期数据。':<>与去年同期比{point(r.yearChange)}。</>}{r.level!=='集团'&&f.groupRate!=null&&<>与集团平均值 {rate(f.groupRate??null)} 比{pointText}。{r.rank!=null&&'在集团同班制 '+r.peers+' 个'+r.level+'中排第 '+r.rank+'。'}</>}</p>
      <div className="od-pairs"><span>出差 <b>{f.travel} 次</b>，上月 {f.previous} 次</span><span>休假 <b>{num(r.leave)} 小时</b>，上月 {num(r.lastLeave)} 小时</span></div>
      {f.frequent>0&&<p>{a.travel?.label} {a.travel?.facts.frequent??f.frequent} 人当月出差至少 3 次，出差属于工作投入，不能直接折算为岗位空缺。</p>}
      <p>{a.loadDecision.analysis}</p>
      <p><b>建议　</b>{a.loadDecision.advice}</p>
      <p className="od-rule">个人饱和度超过 110% 计为高负荷。{r.day&&r.day.present==null?r.day.date+' 当日记录不完整，在岗人数不能替代实际到岗。':''}</p>
    </Panel>
    <div className="od-highlights">
      {keys.map(c=><button key={c.label} onClick={()=>enter(c.path)}><b>{c.label}</b>高负荷 {c.facts.high} 人{c.facts.sustained?' · 持续 '+c.facts.sustained+' 人':''}{c.facts.frequent?' · 频繁出差 '+c.facts.frequent+' 人':''}<I k="right" s={17}/></button>)}
      {!rows&&ranked(a.units.filter(r=>r.n>0),r=>r.high/r.n).slice(0,4).map(r=>
        <button key={r.name} onClick={()=>to(4,'岗位负荷')}><b>{r.name}</b>高负荷 {r.high} / {r.n} 人{r.sustained?' · 持续 '+r.sustained+' 人':''}<I k="right" s={17}/></button>)}
    </div>
  </Chapter>
}
export function Deliveries({insights:s,a,compare,enter,openWork,table,decision,to:ctxOpen,report}:Context&{openWork:()=>void;table:ReactNode;decision?:WorkSummary}){
  const {work:w,children:rows,facts:f}=s
  const tasks=ranked(rows??[],r=>(r.due-r.met)*1000+r.facts.critical)
    .filter(r=>r.met<r.due||r.facts.critical||r.facts.near)
  const finding=workFinding(decision,w,f.sustained)
  return <Chapter index={2} title="重点工作" icon="work">
    <WorkJudgment analysis={finding.analysis} advice={finding.advice}/>
    <WorkProof key={report?'report':'view'}>
      {!report&&<div className="od-actions">{rows?<Link label="对比各组织交付" run={()=>compare(2)}/>:<Link label="交付明细" run={openWork}/>}</div>}
      {table&&!!a.missed&&<p>{a.workNote}{w.conditions?.length?' · '+w.conditions.join('、'):''}</p>}
      {table??<>
      <Panel title={w.direction?(w.period??'年度')+'重点工作':'交付研判'} graph={
        <div className="od-calendar">
          <div><b>本月</b><span>{w.due?<>到期 {w.due} 项 · 按期验收 {w.met} 项</>:"本月没有到期工作"}</span></div>
          <div><b>下月</b><span>计划交付 {w.upcoming} 项</span></div>
        </div>}>
        <h4>{w.direction||a.workNote}</h4>
        {w.goal&&<p>{w.goal}</p>}
        {!rows&&w.due>0&&<p>{w.conditions?.length?'「'+w.conditions.join('」「')+'」已按时完成，验收为有条件通过。先落实验收条件，不据此增编。':a.missed?'本月有未按期工作，先区分专业人手不足与外部依赖，再决定是否补员。':f.sustained?'本月如期交付的同时，仍有人持续高负荷。优先评估同岗调配，避免把持续高负荷当作常态人力余量。':'本月如期交付，暂无持续高负荷信号。可沿用现有人员安排。'}</p>}
        {w.direction&&a.workRisk&&<p>{a.workNote}</p>}
        {!!w.priorities?.length&&<p>涉及 {w.priorities.length} 个部门，按下一次交付日期排列。</p>}
      </Panel>
      <div className="od-tasks">
        {tasks.map(c=><button key={c.label} onClick={()=>enter(c.path)}><b>{c.label}</b>
          <span>{c.facts.late?.[0]??c.facts.next?.[0]}</span>
          <strong>{[c.facts.critical?c.facts.critical+' 个关键岗名额待补':'',c.due>c.met?(c.due-c.met)+' 项未按期':'',c.facts.near?c.facts.near+' 项临期':''].filter(Boolean).join(' · ')}</strong>
          <I k="right" s={17}/></button>)}
        {!rows&&w.items?.map(([label,,due],i)=><button key={i} onClick={openWork}><b>{day(due)}</b><span>{label}</span><I k="right" s={17}/></button>)}
      </div>
      </>}
      {!!w.priorities?.length&&<section className="od-priorities" aria-label="部门重点工作">
        <header><h3>部门重点工作</h3><Link label="查看交付明细" run={()=>ctxOpen(3,'部门重点工作')}/></header>
        <div className="od-priority-row" aria-hidden="true">
          <span>责任部门</span><span>年度重点工作</span><span>下月交付</span><span>下次交付日</span>
        </div>
        {w.priorities.map(plan=><button type="button" key={plan.path.join('.')+plan.direction}
          className="od-priority-row" onClick={()=>enter(plan.path)}>
          <b>{plan.label}</b><span>{plan.direction}</span><span>{plan.count} 项</span>
          <time dateTime={plan.due}>{day(plan.due)}</time><I k="right" s={17}/>
        </button>)}
      </section>}
    </WorkProof>
  </Chapter>
}
