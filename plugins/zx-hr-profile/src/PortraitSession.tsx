import {WorkbenchZoom} from './WorkbenchZoom'
import { OrganizationCanvas } from './OrganizationCanvas'
import { OrganizationQuestions,useOrganizationReviews } from './ProfileQuestions'
import { TalentPages } from './TalentPages'
import type { TalentApp } from './talent'
import {QuarterlyTools} from './QuarterlyTools'
import {useDirectPlans} from './WorkPriorities'
import { PeerBoard } from './PeerBoard'
import { benchmark, validatePeers, type Peer, type Benchmark } from './peer-insights'
import { ProfessionalReview } from './ProfessionalReview'
import { StructureReview } from './StructureReview'
import { deriveStructure } from './structure-review'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EmployeeDashboard } from './EmployeeDashboard'
import { employeeTopics as employeeLabels, employeeEvidence, readEmployee } from './employee-reading'
import { motion, useReducedMotion } from 'framer-motion'
import { organizationBranches } from './directory-tree'
import { request } from './Scope'
import { FocusBoard, DimensionPending, organizationDimensions } from './FocusBoard'
import { ProfileDialogue, type EmployeeCanvas } from './ProfileDialogue'
import { Loading, Generation } from './Loading'
import type { Signals } from './org-reading'
import { ProfileRibbon, type Command, type Section } from './ProfileRibbon'
import { BookBoard, BookPerson, DefaultPortrait, LocalRows, type BookOverview, type BookRecord, type LocalMember } from './LocalRoster'
import { I } from './Charts'
import { Button, Card } from './ui'
import type { Data } from './analysis'
import brand from './brand.png'

type Cell = string | number | null
type Metric = [string, Cell]
type Member = LocalMember & { family:string;path:number[] }
type Evidence = {title: string; source: string; columns: string[]; rows: {employee?: string; defaultPortrait?:LocalMember['defaultPortrait']; values: Cell[]}[]}
type Reporting = {label:string;span:number;direct:number;branches:[string,number][]}
type Dimension = {title: string; heading: string; detail: string; metrics: Metric[]; bars: [string, number][];
  basis?:string;hierarchy?:Reporting;outlook?:{current:number;next:number;roles:[string,number,number][]};
  tables: Evidence[]}
type Profile = { peers?:Peer[];refData?:Benchmark; title: string; subtitle: string; headline: string; detail: string;
  bookRecord?:BookRecord; bookOverview?:BookOverview;
  count?: number; newcomers?: number; insights?: Signals; metrics: Metric[]; sections: Dimension[]; focus: number }
export type GroupV2 = Data & { directory: Member[]; profile: Profile; catalog: string[][] }
type Props = {group: GroupV2; startSmart?:boolean; enter: (path:number[])=>void; path?: number[]; back: () => void}
type Inspect = (id: string) => void

const matchPath = (a: number[], b: number[]) => b.every((v, i) => a[i] === v)
const displayCell = (x: Cell) => x == null ? '—' : x
const ids = ['tree', 'people', 'medal', 'clock']
const employeeIds = ['user', 'work', 'medal', 'compare', 'degree', 'clock', 'trend']
const normalize = (v: string) => v.toLocaleLowerCase().replace(/\s+/g, '')

function Metrics({data}: {data: Metric[]}) {
  return <div className="v2-metrics">{data.map(([key,val]) =>
    <span key={key}><small>{key}</small><strong>{displayCell(val)}</strong></span>)}</div>
}

function EvidenceTable({table, inspect, role, compact=false}: {table: Evidence;role?:string; inspect: Inspect; compact?: boolean}) {
  const size = compact ? 4 : table.title==='建设与应用'?13:12
  const [page, to] = useState(0)
  const n = table.rows.length
  const link = table.columns.findIndex(x=>x==='经办人'||x==='员工'||x==='姓名')
  return <section className={table.title==='在册人员'?'v2-evidence rb-list':'v2-evidence'}>
    <div className="v2-tablehead"><h3>{table.title}</h3><span>{table.source}</span></div>
    {n ? <div className="v2-scroll"><table aria-label={table.title}>
      <thead><tr>{table.columns.map(c=><th key={c}>{c}</th>)}</tr></thead>
      <tbody>{table.rows.slice(page*size,(page+1)*size).map(({values,employee,defaultPortrait},i)=>
        <tr key={i} data-selected={!!role&&values[0]===role}>{values.map((cell,j)=><td key={j} data-mark={typeof cell==='string' && cell.startsWith('排期冲突') ? 'warn' :
          cell==='独立完成' || cell==='通过' ? 'pass' : undefined}>
          {employee && j===link?<button aria-label={defaultPortrait?String(cell):undefined} onClick={()=>inspect(employee)}>
            {defaultPortrait&&<DefaultPortrait kind={defaultPortrait}/>}{displayCell(cell)}<I k="right" s={14}/>
          </button>:displayCell(cell)}
        </td>)}</tr>)}</tbody>
    </table></div> : <p className="v2-empty">当前范围暂无符合条件的记录</p>}
    {n>size && <footer><span>{page*size+1} – {Math.min(n,(page+1)*size)} / {n}</span>
      <button disabled={!page} onClick={()=>to(page-1)}>上一页</button>
      <button disabled={(page+1)*size>=n} onClick={()=>to(page+1)}>下一页</button></footer>}
  </section>
}

function Bars({section}: {section:Dimension}) {
  const entries = section.bars.slice(0,6)
  const max = Math.max(...entries.map(x=>x[1]),1)
  if(!entries.length) return null
  return <section className="v2-bars">
    <h3>{section.title==='组织结构'?'主要岗位族 · 人':'11 月工作分配 · 小时'}</h3>
    {entries.map(([key,n])=><div key={key}><span>{key}</span><i><b style={{width:100*n/max+'%'}}/></i>
      <strong>{n.toLocaleString('zh-CN')}</strong></div>)}
  </section>
}

function RegisterV2({members, inspect, back, title, revision, date}: {date:string; members:Member[]; inspect:Inspect; back:()=>void; title:string;revision:string}) {
  const [path,select]=useState<number[]>([])
  const [expanded,expand]=useState<number>()
  const [app,open]=useState<TalentApp|''>('')
  const units=new Map<number,{label:string;count:number;departments:Map<number,{label:string;count:number}>}>()
  for(const member of members){
    const [u,d]=member.path
    let unit=units.get(u)
    if(!unit){
      unit={label:member.unit,count:0,departments:new Map()}
      units.set(u,unit)
    }
    unit.count++
    const dept=unit.departments.get(d)??{label:member.department,count:0}
    dept.count++
    unit.departments.set(d,dept)
  }
  const ordered=[...units].sort(([a],[b])=>a-b)
  const rows=members.filter(m=>matchPath(m.path,path))
  const hasBook=rows.some(member=>member.record)
  const professional=!hasBook&&rows.some(member=>member.specialty)
  const table:Evidence={
    title:'在册人员',
    source:professional?'登记技能包含入职前和历任岗位。':
      rows.some(m=>m.jobSkills)?'自报技能仅列与现岗匹配的项目。':'近三年首次加入集团为新人',
    columns:professional?['姓名','部门','岗位','职务','职级','专业方向','登记技能','集团新人']:
      ['姓名','单位','部门','岗位','自报技能','集团新人'],
    rows:hasBook?[]:rows.map(m=>{
      const newcomer=m.fresh==null?'':m.fresh?'是':'否'
      const skills=(m.jobSkills??m.skills)||'未申报'
      return {employee:m.id,defaultPortrait:m.defaultPortrait,values:professional?
        [m.name,m.department,m.job,m.position??'',m.grade??'',m.specialty??'',skills,newcomer]:
        [m.name,m.unit,m.department,m.job,skills,newcomer]}
    })
  }
  const scoped=ordered.length===1
  const root=scoped?ordered[0][1].label:'集团全员'
  const active=(selected:boolean)=>selected?'true' as const:undefined
  if(app)return <TalentPages app={app} change={open} directory={members} path={path} revision={revision}
    date={date} back={()=>open('')} backLabel="返回花名册"/>
  return <section className="v2-directory rb-directory">
    <div className="v2-tablehead"><button onClick={back}><I k="back"/>返回</button>
      <h2>{title}员工花名册</h2><span aria-live="polite">{rows.length.toLocaleString('zh-CN')} 人</span><button className="ta-access" onClick={()=>open('标签找人')}><I k="spark" s={18}/>员工智能应用</button><WorkbenchZoom/></div>
    <div className="rb-layout">
      <nav className="rb-nav" aria-label="组织目录">
        <h3><I k="tree" s={18}/>组织目录</h3>
        <button className="rb-root" aria-label={root} aria-current={active(!path.length)}
          onClick={()=>{select([]);expand(undefined)}}><I k="org" s={17}/><span>{root}</span><b>{members.length.toLocaleString('zh-CN')}</b></button>
        {ordered.map(([u,unit])=>{
          const open=scoped||expanded===u
          return <div key={u} className="rb-branch">
            {!scoped&&<button aria-label={unit.label} aria-current={active(path.length===1&&path[0]===u)}
              aria-expanded={open} onClick={event=>{
                select([u]);expand(open&&path.length===1&&path[0]===u?undefined:u)
                const target=event.currentTarget
                requestAnimationFrame(()=>target.scrollIntoView({block:'nearest'}))
              }}>
              <I k="right" s={15}/><span>{unit.label}</span><b>{unit.count}</b>
            </button>}
            {open&&<div className="rb-subtree">{[...unit.departments].sort(([a],[b])=>a-b).map(([d,dept])=>
              <button key={d} aria-label={dept.label} aria-current={active(path[0]===u&&path[1]===d)} onClick={()=>select([u,d])}>
                <span>{dept.label}</span><b>{dept.count}</b>
              </button>)}</div>}
          </div>
        })}
      </nav>
      <Card className="rb-members" key={path.join('.')} data-professional={professional}>
        {hasBook?<LocalRows rows={rows} inspect={inspect} revision={revision}/>:
          <EvidenceTable table={table} inspect={inspect}/>}
      </Card>
    </div>
  </section>
}

export function RoleCatalog({catalog,back}:{catalog:string[][];back:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  const [term,search]=useState('')
  const rows=catalog.filter(row=>normalize(row.join(' ')).includes(normalize(term)))
  return <dialog ref={dialog} className="hr-role-catalog" aria-label="岗位与能力要求" onCancel={back}>
    <div className="hr-container v2-shell" data-wk="v2"><div className="v2-main"><section className="v2-directory">
    <div className="v2-tablehead"><h2>岗位与能力要求</h2>
      <Button variant="outline" onClick={back}>关闭</Button></div>
    <div className="v2-filters"><label><I k="search"/><input value={term} onChange={e=>search(e.target.value)}
      type="search" placeholder="岗位、能力或业务任务" aria-label="查找岗位要求"/></label></div>
    <Card><EvidenceTable inspect={()=>{}} key={term} table={{title:'岗位与能力要求',source:'O12、O22、E31',
      columns:['岗位族','岗位','能力','要求','最低履职','准入','核心任务','验收条件'],
      rows:rows.map(values=>({values}))}}/></Card>
    </section></div></div>
  </dialog>
}

function OrgTree({group,path=[],enter}:{group:GroupV2;path?:number[];enter:(path:number[])=>void}){
  const branches=organizationBranches(group,'').filter(u=>!path.length||u.index===path[0])
  return <Card className="oi-tree" aria-label="组织结构图">
    <button onClick={()=>enter([])}><I k="org" s={22}/>{group.profile.title}</button>
    <div className="oi-branches" data-focused={!!path.length}>
      {branches.map(u=><div key={u.index}>
        <button onClick={()=>enter([u.index])}>{u.label}</button>
        {!!path.length&&<div>{u.departments.map(d=>
          <button key={d.index} aria-current={path[1]===d.index?'location':undefined}
            onClick={()=>enter([u.index,d.index])}>{d.label}<I k="right" s={16}/></button>)}</div>}
      </div>)}
    </div>
  </Card>
}

function ReportingTree({tree,choose}:{tree:Reporting;choose:(table:string)=>void}) {
  const columns=tree.branches.length+Number(tree.direct>0)
  return <Card className="oi-tree oi-plan-tree" aria-label="部门行政汇报关系">
    <button onClick={()=>choose('管理跨度')}><I k="org" s={20}/>{tree.label} · 直管 {tree.span} 人</button>
    <div className="oi-branches" data-adaptive={columns!==4}>
      {tree.branches.map(([role,span])=><div key={role}>
        <button onClick={()=>choose('管理跨度')}>{role}<span>直管 {span} 人</span></button>
      </div>)}
      {tree.direct>0&&<div><button onClick={()=>choose('直属关系')}>直属成员<span>{tree.direct} 人</span></button></div>}
    </div>
  </Card>
}

function OrgDetail({p,group,path,enter,tab,inspect,more,table,role}:{
  p:Profile;group:GroupV2;path?:number[];enter:(path:number[])=>void;tab:number;inspect:Inspect;more:()=>void;table?:string;role?:string
}){
  const s=p.sections[tab-1]
  const focused=!!p.insights?.facts
  const [selected,choose]=useState(table)
  const current=s.tables.find(t=>t.title===selected)??s.tables.find(t=>t.rows.length)??s.tables[0]
  return <div className="v2-body oi-detail" data-planned={!!s.basis}>
    {!focused&&<section className="v2-title"><h1>{path?.length===2?p.subtitle+' - '+p.title:p.title}</h1>
      {s.basis&&<span className="oi-basis">{s.basis}</span>}
      {path?.length===2&&<Button variant="outline" onClick={more} aria-label={'成员 '+p.count}><I k="people" s={18}/>成员名册</Button>}
    </section>}
    {focused&&path?.length===2&&<div className="pf-detail-head"><h2>{tab===1?'岗位与分工':'人员明细'}</h2><button className="pf-link" onClick={more} aria-label={'成员 '+p.count}>成员名册<I k="right" s={16}/></button></div>}
    {tab===1&&(!focused||s.hierarchy||path?.length!==2)&&(s.hierarchy?<ReportingTree tree={s.hierarchy} choose={choose}/>:<OrgTree {...{group,path,enter}}/>)}
    {!focused&&<Card className="oi-verdict">
      <div className="v2-judgment">
        <h3>{s.title}</h3><h2>{s.heading}</h2><p>{s.detail}</p>
      </div>
      {s.bars.length>0?<Bars section={s}/>:<Metrics data={s.metrics}/>}
    </Card>}
    {current&&<Card className="oi-sources">
      <nav aria-label="选择明细">{s.tables.map(t=>
        <button aria-pressed={t===current} key={t.title} onClick={()=>choose(t.title)}>{t.title}</button>)}</nav>
      <EvidenceTable key={current.title} table={current} inspect={inspect} role={role}/>
      {s.basis&&<p className="oi-source-note">{current.source}</p>}
    </Card>}
    {!focused&&s.outlook&&<Card className="oi-outlook">
      <button onClick={()=>choose('年度规划')}><span>2027 年规划</span>
        <b>{s.outlook.current} → {s.outlook.next} 人</b><I k="right" s={18}/></button>
      {s.outlook.roles.map(([role,now,next])=><div key={role}>
        <span>{role}</span><b>{now} → {next} 人</b>
      </div>)}
    </Card>}
  </div>
}

function View({p,tab,to,inspect,more,person,report,portrait}:
  {p:Profile;tab:number;to:(i:number)=>void;inspect:Inspect;more:()=>void;
   person:boolean;report:boolean;portrait?:LocalMember['defaultPortrait']}) {
  const focus=person?p.focus:Math.min(1,p.focus)
  const current=tab?p.sections[tab-1]:p.sections[focus]
  const bars=tab?current:p.sections[person?5:0]
  const icons=person?employeeIds:ids
  const reduce=useReducedMotion()
  return <motion.div className="v2-body" initial={reduce?false:{opacity:.55}} animate={{opacity:1}} transition={{duration:.13}}>
    <section className="v2-title">
      {person&&portrait?<DefaultPortrait kind={portrait}/>:<span className="v2-icon"><I k={person?'user':'org'} s={32}/></span>}
      <div><small>{p.subtitle}</small><h1>{p.title}</h1></div>
      <Metrics data={p.metrics}/>
      {!person && p.insights&&!('children' in p.insights) && <Button onClick={more} variant="outline"><I k="people" s={18}/>成员 {p.count}</Button>}
    </section>
    {!report && <Card className="v2-lead">
      <div className="v2-judgment">
        <h3><img src={brand} alt=""/> {tab?current.title:'智询洞察'}</h3>
        <h2>{tab?current.heading:p.headline}</h2>
        <p>{tab?current.detail:p.detail}</p>
        {!tab && <button className="v2-jump" onClick={()=>to(focus+1)}>查看{current.title}依据 <I k="right" s={16}/></button>}
      </div>
      {bars.bars.length>0?<Bars section={bars}/>:current.metrics.length>0?<Metrics data={current.metrics}/>:null}
    </Card>}
    {!!tab && !report ? current.tables.map(t=><Card key={t.title}><EvidenceTable table={t} inspect={inspect}/></Card>) :
      <>
        {!report && current.tables.length>0 && <Card><EvidenceTable table={current.tables[0]} inspect={inspect} compact/></Card>}
        <div className="v2-dimlist" data-person={person} data-report={report}>
          {(person?p.sections:p.sections.slice(0,2)).map((s,i)=><button key={s.title} className="v2-tile" onClick={()=>to(i+1)}>
            <span><I k={icons[i]}/>{s.title}<I k="right" s={16}/></span>
            <strong>{s.heading}</strong>
            {report ? <p>{s.detail}</p> : <small>{(person && (i===3||i===6))?s.detail:s.metrics.map(([k,v])=>k+' '+v).join('　') || s.detail}</small>}
          </button>)}
        </div>
      </>}
  </motion.div>
}

// Scope a drill-down to one piece of evidence without mounting an old professional page.
function InsightEvidence({item,close,inspect}:{item:{name:string;table?:Evidence};close:()=>void;inspect:Inspect}){
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  return <dialog ref={dialog} className="pf-evidence" aria-label={item.name} onCancel={close}
    onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <article>
      <header><h2>{item.name}</h2><Button variant="outline" onClick={close}>关闭</Button></header>
      {item.table?<EvidenceTable table={item.table} inspect={id=>{close();inspect(id)}}/>:
        <p className="v2-empty">当前范围暂无这项明细</p>}
    </article>
  </dialog>
}

export function PortraitSession(props:Props) {
  const {group,path,back}=props
  const [employee,setEmployee]=useState('')
  const [list,setList]=useState(path===undefined)
  const [orgTab,setOrgTab]=useState(0)
  const [year,plan]=useState<number>()
  const [topic,select]=useState('')
  const [role,highlight]=useState('')
  const [personTab,setPersonTab]=useState(0)
  const [report,setReport]=useState(false)
  const [tool,selectTool]=useState<Command>(props.startSmart?'标签找人':'')
  const [section,setSection]=useState<Section>(props.startSmart?'员工智能应用':'画像')
  const choose=(next:Command)=>{
    selectTool(next)
    setSection(!next?'画像':next==='标签找人'||next==='人才对比'?'员工智能应用':'通用工具')
    setQuery(false);setReport(false)
  }
  const toggle=(tab:Section)=>{setSection(tab);if(tab==='画像')selectTool('')}

  const [query,setQuery]=useState(false)
  const [canvas,display]=useState<EmployeeCanvas>({})
  const [evidence,showEvidence]=useState<{name:string;table?:Evidence}>()
  const [attempt,retry]=useState(0)
  const scroll=useRef<HTMLDivElement>(null)
  const person=!!employee
  const member=person?group.directory.find(m=>m.id===employee):undefined
  const tab=person?personTab:orgTab
  const roster=list&&!person
  const cacheKey=JSON.stringify([path,employee,attempt])
  const askOrganization=(question:string)=>{
    display({request:{owner:cacheKey,question}})
    setQuery(true)
  }
  const [result,update]=useState<{id:string;p?:Profile}>()
  const loaded=result?.id===cacheKey ? result.p : undefined
  const peers=useDirectPlans(loaded?.title??'',loaded?.peers)
  const p=loaded&&peers?{...loaded,peers,refData:benchmark(group.profile.peers,path)}:loaded
  const reviews=useOrganizationReviews(person?undefined:p)
  const topicView=canvas.preparing??canvas.org
  const reading=useMemo(()=>member&&p&&!p.bookRecord?
    readEmployee({profile:p,member,directory:group.directory,catalog:group.catalog,when:group.date??''}):undefined,[p,member,group])
  useEffect(()=>{
    if(roster) return
    if(!person && !path?.length && !attempt) {update({id:cacheKey,p:!group.profile.peers||validatePeers(group.profile.peers,[],group.profile.count??-1)?group.profile:undefined});return}
    const abort=new AbortController()
    const data=person?{employee}:{path:path??[],tags:[]}
    request(data,abort.signal,attempt>0).then(r=>{
      if(abort.signal.aborted) return
      if((!person&&r.profile.peers&&!validatePeers(r.profile.peers,path??[],r.profile.count??-1))||r.model!=='2.0'||r.revision!==group.revision || r.profile.sections.length!==(person?7:4)
          || (person && employeeLabels.some((label,i)=>label!==r.profile.sections[i].title))
          || (person && (r.profile.title!==member?.name)))
        throw Error('画像范围已变更')
      update({id:cacheKey,p:r.profile})
    }).catch(()=>{if(!abort.signal.aborted)update({id:cacheKey})})
    return ()=>abort.abort()
  },[cacheKey,roster,person,path,employee,group,attempt])
  useEffect(()=>{scroll.current?.scrollTo(0,0)},[tab,report,cacheKey,canvas])
  const navigate=(i:number)=>{
    if(!person&&(i<0||i>organizationDimensions.length))return
    setReport(false);setQuery(false)
    if(person){display({});setPersonTab(i)}
    else {display({});highlight('');setOrgTab(i)}
  }
  const drill=(i:number,name?:string)=>{
    if(!i)return navigate(0)
    if(i<1||i>organizationDimensions.length)return
    if(!name&&p?.insights&&(i>=2||deriveStructure(p.insights)))return navigate(i)
    const source=p?.sections[i-1]
    const table=name?source?.tables.find(t=>t.title===name):source?.tables[0]
    showEvidence({name:name??table?.title??organizationDimensions[i-1],table})
  }
  const clearResult=()=>{retry(0);update(undefined);display({})}
  const inspect=(id:string)=>{setEmployee(id);setPersonTab(0);setReport(false);setQuery(false);clearResult()}
  const leave=()=>{
    choose('');clearResult()
    if(person)setEmployee('')
    else if(roster && path)setList(false)
    else back()
  }
  const members=group.directory.filter(m=>matchPath(m.path,path??[]))
  const title=path?.length===2?members[0]?.department:path?.length?members[0]?.unit:'集团'
  const refresh=()=>{setQuery(false);display({});retry(n=>n+1)}
  const prev=person?(list?'花名册':title):'工作台首页'
  return <div className="hr-container v2-shell" data-wk="v2" data-organization={!person}>
    {evidence&&<InsightEvidence item={evidence} inspect={inspect} close={()=>showEvidence(undefined)}/>}
      {list && <div className="v2-main" hidden={person}>
        <RegisterV2 members={members} title={title} inspect={inspect} back={leave} date={group.date??''} revision={group.revision??''}/>
      </div>}
      {!roster && (p?
        <>
          <ProfileRibbon kind={person?'person':'org'} active={report||topicView||canvas.pending||canvas.complete?-1:tab} insights
            navigate={navigate} dimensionLabels={person?p.sections.map(s=>s.title):organizationDimensions}
            chat={report?undefined:{open:query,toggle:()=>{if(tool)choose('');setQuery(!query)}}}
            common={{section,tool,run:choose,toggle}}>
            <button className="hr-back" aria-label={prev} title={prev} onClick={leave}><I k="back" s={18}/><span>{prev}</span></button>
            {!person&&path?.length?<button className="hr-board oi-parent" onClick={()=>props.enter(path.slice(0,-1))}>
              <I k="back" s={16}/>{path.length===2?group.units[path[0]].label:'集团画像'}</button>:null}
          </ProfileRibbon>
          {tool==='标签找人'||tool==='人才对比'?
            <TalentPages key={cacheKey} app={tool} change={choose} directory={group.directory} path={path??[]}
              employee={member} revision={group.revision??''} date={group.date??''} back={()=>choose('')}/>:
            tool?<QuarterlyTools tool={tool} change={choose}/>:null}
          <OrganizationQuestions.Provider value={reviews}>
          <div className="pf-stage" hidden={!!tool} data-chat={query&&!report}>
          <ProfileDialogue key={cacheKey} scope={cacheKey} p={p} reading={reading} canvas={canvas} display={display} tab={person||p.peers?tab:0} person={person} open={query&&!report} year={year} when={group.date??""}
            close={()=>{setQuery(false);scroll.current?.closest('.v2-shell')?.querySelector<HTMLButtonElement>('.pr-dimensions button[aria-expanded]')?.focus()}}/>
          <div className="v2-main" ref={scroll}>
          <Generation key={cacheKey+'-'+tab+'-'+report} delay={320}>
            {!person&&!report&&topicView&&canvas.scope===cacheKey?<OrganizationCanvas
              key={topicView.question+String(!!canvas.preparing)} view={topicView} pending={!!canvas.preparing} others={reviews}
              name={p.subtitle&&!p.peers?p.subtitle+' · '+p.title:p.title} signals={p.insights} ask={askOrganization} reset={()=>navigate(0)}/>:
            !person&&p.peers?<PeerBoard rows={p.peers} refData={p.refData} title={p.title} tab={report?0:tab} report={report} ask={askOrganization} enter={props.enter} navigate={navigate} members={()=>{setQuery(false);setList(true)}}/>:
            !person&&(tab===1||tab===2)&&p.insights&&deriveStructure(p.insights)?
              <StructureReview signals={p.insights} name={p.subtitle+' - '+p.title} people={tab===2} back={()=>navigate(0)}/>:
            !person&&tab>=2&&p.insights?.facts?
              <ProfessionalReview signals={p.insights} name={p.subtitle?p.subtitle+' - '+p.title:p.title} tab={tab} back={()=>navigate(0)}/>:
            !person&&tab>0?<DimensionPending tab={tab} back={()=>navigate(0)}/>:
            person&&!report&&!tab&&p.bookRecord?
              <BookPerson name={p.title} subtitle={p.subtitle} record={p.bookRecord}/>:
            reading?<EmployeeDashboard reading={reading} tab={report?0:tab} report={report} to={navigate} ask={question=>{
                if(question)display({request:{owner:reading.member.id,question}})
                setQuery(true)
              }}
              canvas={report?undefined:canvas} reset={()=>display({})}
              evidence={i=>employeeEvidence(p,i).map(t=><EvidenceTable table={t} inspect={inspect} key={t.title}/>)}/>:
            !person&&!p.insights?.facts&&p.bookOverview&&p.count!=null?
              <BookBoard title={p.title} count={p.count} summary={p.bookOverview} enter={props.enter} to={navigate}
                more={()=>{setQuery(false);setList(true)}}/>:
            !person&&p.insights?.facts&&p.count!=null?
              <FocusBoard name={path?.length===2?p.subtitle+' - '+p.title:path?.length?p.title:p.title+'画像'}
                p={p} tab={report?0:tab} ask={askOrganization} {...{year,plan,topic,select,role,highlight,inspect}} report={report} enter={props.enter} to={drill} more={()=>setList(true)}/>:
            <View key={cacheKey+'-'+tab+'-'+report} {...{p,tab,report,person,inspect}} portrait={member?.record?undefined:member?.defaultPortrait} to={navigate}
              more={()=>{setQuery(false);setReport(false);setList(true)}}/>}
          </Generation>
          </div></div></OrganizationQuestions.Provider>
        </>:<div className="v2-state" role="status">
          {result?.id===cacheKey?<><span>未能读取当前画像，请重试</span><Button onClick={refresh}>重新读取</Button></>:
            <Loading announce={false}/>}
          <Button variant="outline" onClick={leave}>返回{prev}</Button>
        </div>)}
  </div>
}
