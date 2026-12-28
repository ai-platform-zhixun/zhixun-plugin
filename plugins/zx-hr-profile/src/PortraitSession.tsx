import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { organizationBranches } from './directory-tree'
import { request } from './Scope'
import { OrgDashboard } from './OrgDashboard'
import type { Signals } from './org-reading'
import { ProfileRibbon } from './ProfileRibbon'
import { BookBoard, BookPerson, LocalRows, type BookOverview, type BookRecord, type LocalMember } from './LocalRoster'
import { I } from './Charts'
import { Button, Card } from './ui'
import type { Data } from './analysis'
import brand from './brand.png'

type Cell = string | number | null
type Metric = [string, Cell]
type Member = LocalMember & { family:string;path:number[] }
type Evidence = {title: string; source: string; columns: string[]; rows: {employee?: string; values: Cell[]}[]}
type Reporting = {label:string;span:number;direct:number;branches:[string,number][]}
type Dimension = {title: string; heading: string; detail: string; metrics: Metric[]; bars: [string, number][];
  basis?:string;hierarchy?:Reporting;outlook?:{current:number;next:number;roles:[string,number,number][]};
  tables: Evidence[]}
type Profile = { title: string; subtitle: string; headline: string; detail: string;
  bookRecord?:BookRecord; bookOverview?:BookOverview;
  count?: number; newcomers?: number; insights?: Signals; metrics: Metric[]; sections: Dimension[]; focus: number }
export type GroupV2 = Data & { directory: Member[]; profile: Profile; catalog: string[][] }
type Props = {group: GroupV2; enter: (path:number[])=>void; path?: number[]; catalog: boolean; back: () => void; openEngine: () => void}
type Inspect = (id: string) => void

const matchPath = (a: number[], b: number[]) => b.every((v, i) => a[i] === v)
const displayCell = (x: Cell) => x == null ? '—' : x
const ids = ['tree', 'people', 'medal', 'clock']
const employeeLabels = ['基本信息','关键历练','能力素质','性格特点','成就信息','工作投入','敬业度']
const employeeIds = ['user', 'work', 'medal', 'compare', 'degree', 'clock', 'trend']
const normalize = (v: string) => v.toLocaleLowerCase().replace(/\s+/g, '')

function Metrics({data}: {data: Metric[]}) {
  return <div className="v2-metrics">{data.map(([key,val]) =>
    <span key={key}><small>{key}</small><strong>{displayCell(val)}</strong></span>)}</div>
}

function EvidenceTable({table, inspect, compact=false}: {table: Evidence; inspect: Inspect; compact?: boolean}) {
  const size = compact ? 4 : 12
  const [page, to] = useState(0)
  const n = table.rows.length
  const link = table.columns.findIndex(x=>x==='经办人'||x==='员工')
  return <section className="v2-evidence">
    <div className="v2-tablehead"><h3>{table.title}</h3><span>{table.source}</span></div>
    {n ? <div className="v2-scroll"><table aria-label={table.title}>
      <thead><tr>{table.columns.map(c=><th key={c}>{c}</th>)}</tr></thead>
      <tbody>{table.rows.slice(page*size,(page+1)*size).map(({values,employee},i)=>
        <tr key={i}>{values.map((cell,j)=><td key={j} data-mark={typeof cell==='string' && cell.startsWith('排期冲突') ? 'warn' :
          cell==='独立完成' || cell==='通过' ? 'pass' : undefined}>
          {employee && j===link?<button onClick={()=>inspect(employee)}>{displayCell(cell)}<I k="right" s={14}/></button>:displayCell(cell)}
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

function RegisterV2({members, inspect, back, title, revision}: {members:Member[]; inspect:Inspect; back:()=>void; title:string;revision:string}) {
  const [value,setValue]=useState('')
  const [fresh,toggle]=useState(false)
  const [unit,setUnit]=useState('')
  const [dept,setDept]=useState('')
  const [review,showReview]=useState(false)
  const hasBook=members.some(m=>m.record)
  const scoped=members.filter(m=>(!unit||m.unit===unit)&&(!dept||m.department===dept))
  const units=[...new Set(members.map(m=>m.unit))]
  const departments=[...new Set(members.filter(m=>!unit||m.unit===unit).map(m=>m.department))]
  const rows=scoped.filter(m=>(!review||m.record?.review)&&(!fresh||m.fresh)
    && normalize([m.name,m.id,m.job,m.family,m.department,m.unit,m.skills,m.record?.number,m.record?.grade].join(' ')).includes(normalize(value)))
  return <section className="v2-directory">
    <div className="v2-tablehead"><button onClick={back}><I k="back"/>返回</button>
      <h2>{title}员工花名册</h2><span>{rows.length} 人</span></div>
    <div className="v2-filters">
      <label><I k="search"/><input aria-label="搜索员工" type="search" placeholder={hasBook?'姓名、编号、职级、岗位或技能':'姓名、岗位或自报技能'}
        value={value} maxLength={60} onChange={e=>setValue(e.target.value)}/></label>
      {units.length>1 && <select aria-label="所属单位" value={unit} onChange={e=>{setUnit(e.target.value);setDept('');showReview(false);toggle(false)}}>
        <option value="">全部单位</option>{units.map(u=><option key={u}>{u}</option>)}</select>}
      {departments.length>1 && <select aria-label="所属部门" value={dept} onChange={e=>{setDept(e.target.value);showReview(false);toggle(false)}}>
        <option value="">全部部门</option>{departments.map(d=><option key={d}>{d}</option>)}</select>}
      {scoped.some(m=>m.record?.review)&&<Button variant="outline" aria-pressed={review}
        onClick={()=>{showReview(!review);toggle(false)}}>同名待核</Button>}
      {scoped.some(m=>!m.record)&&<Button variant="outline" aria-pressed={fresh} onClick={()=>{toggle(!fresh);showReview(false)}}>集团新人</Button>}
    </div>
    <Card>{scoped.some(m=>m.record)?<LocalRows key={JSON.stringify([value,unit,dept,fresh,review])}
      rows={rows} inspect={inspect} revision={revision}/>:<EvidenceTable inspect={inspect} key={JSON.stringify([value,unit,dept,fresh])} table={{
      title:'在岗人员',source:'E11、E21、E32 · 近三年首次加入集团为新人',
      columns:['员工','单位','部门','岗位','自报技能','集团新人'],
      rows:rows.map(m=>({employee:m.id,values:[m.name,m.unit,m.department,m.job,m.skills||'未申报',m.fresh?'是':'否']}))
    }}/>}</Card>
  </section>
}

function Catalog({group,back,openEngine}: Props) {
  const [term,search]=useState('')
  const rows=group.catalog.filter(row=>normalize(row.join(' ')).includes(normalize(term)))
  return <section className="v2-directory">
    <div className="v2-tablehead"><button onClick={back}><I k="back"/>返回</button>
      <h2>人力知识库</h2><span>集团画像 V2.1</span>
      <Button variant="outline" onClick={openEngine}>独立标签演练</Button></div>
    <div className="v2-filters"><label><I k="search"/><input value={term} onChange={e=>search(e.target.value)}
      type="search" placeholder="岗位、能力或业务任务" aria-label="查找岗位要求"/></label></div>
    <Card><EvidenceTable inspect={()=>{}} key={term} table={{title:'岗位与能力要求',source:'O12、O22、E31',
      columns:['岗位族','岗位','能力','要求','最低履职','准入','核心任务','验收条件'],
      rows:rows.map(values=>({values}))}}/></Card>
  </section>
}

function Questions({p,navigate,close}: {p:Profile; navigate:(i:number)=>void; close:()=>void}) {
  const [term,search]=useState('')
  const terms=p.sections.length===4?
    ['分工 岗位职责 主责 复核 上级 汇报 管理跨度 结构','新人 队伍 专业 年龄 学历 职级 接续 梯队 配置 缺人 编制 补岗 招聘 授权评审','项目 排班 依赖 交付 并行 任务','工时 投入 加班 支援']:
    ['身份 背景 岗位 任职','成长 历练 经历 工作过程','专业 能力 授权 技能 360','性格 偏好','成就 成果 绩效 贡献','工时 投入 加班 出差','敬业 体验']
  const matches=p.sections.map((s,i)=>({s,i})).filter(({s,i})=>{
    if(!term.trim()) return true
    return (terms[i]+' '+s.title+' '+s.heading+' '+s.detail).split(/\s+/)
      .some(s=>s.length>=2&&(normalize(term).includes(normalize(s))||normalize(s).includes(normalize(term))))
  })
  return <div className="v2-query"><div className="v2-tablehead"><h2>智询</h2>
    <span>查询画像依据</span><button aria-label="关闭智询" onClick={close}><I k="x"/></button></div>
    <input autoFocus type="search" aria-label="查询画像依据" placeholder="查询当前画像依据" maxLength={80}
      value={term} onChange={e=>search(e.target.value)}/>
    {!matches.length && <p>未找到对应依据。请尝试维度名称或相关关键词。</p>}
    {matches.map(({s,i})=><button className="v2-answer" key={s.title} onClick={()=>{navigate(i+1);close()}}>
      <b>{s.title}<I k="right" s={16}/></b><strong>{s.heading}</strong><span>{s.detail}</span></button>)}
  </div>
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

function OrgDetail({p,group,path,enter,tab,inspect,more,table}:{
  p:Profile;group:GroupV2;path?:number[];enter:(path:number[])=>void;tab:number;inspect:Inspect;more:()=>void;table?:string
}){
  const s=p.sections[tab-1]
  const [selected,choose]=useState(table)
  const current=s.tables.find(t=>t.title===selected)??s.tables.find(t=>t.rows.length)??s.tables[0]
  return <div className="v2-body oi-detail" data-planned={!!s.basis}>
    <section className="v2-title"><h1>{path?.length===2?p.subtitle+' - '+p.title:p.title}</h1>
      {s.basis&&<span className="oi-basis">{s.basis}</span>}
      {path?.length===2&&<Button variant="outline" onClick={more} aria-label={'成员 '+p.count}><I k="people" s={18}/>成员名册</Button>}
    </section>
    {tab===1&&(s.hierarchy?<ReportingTree tree={s.hierarchy} choose={choose}/>:<OrgTree {...{group,path,enter}}/>)}
    <Card className="oi-verdict">
      <div className="v2-judgment">
        <h3>{s.title}</h3><h2>{s.heading}</h2><p>{s.detail}</p>
      </div>
      {s.bars.length>0?<Bars section={s}/>:<Metrics data={s.metrics}/>}
    </Card>
    {current&&<Card className="oi-sources">
      <nav aria-label="选择明细">{s.tables.map(t=>
        <button aria-pressed={t===current} key={t.title} onClick={()=>choose(t.title)}>{t.title}</button>)}</nav>
      <EvidenceTable key={current.title} table={current} inspect={inspect}/>
      {s.basis&&<p className="oi-source-note">{current.source}</p>}
    </Card>}
    {s.outlook&&<Card className="oi-outlook">
      <button onClick={()=>choose('年度规划')}><span>2027 年规划</span>
        <b>{s.outlook.current} → {s.outlook.next} 人</b><I k="right" s={18}/></button>
      {s.outlook.roles.map(([role,now,next])=><div key={role}>
        <span>{role}</span><b>{now} → {next} 人</b>
      </div>)}
    </Card>}
  </div>
}

function View({p,tab,to,inspect,more,person,report}:
  {p:Profile;tab:number;to:(i:number)=>void;inspect:Inspect;more:()=>void;
   person:boolean;report:boolean}) {
  const current=tab?p.sections[tab-1]:p.sections[p.focus]
  const bars=tab?current:p.sections[person?5:0]
  const icons=person?employeeIds:ids
  const reduce=useReducedMotion()
  return <motion.div className="v2-body" initial={reduce?false:{opacity:.55}} animate={{opacity:1}} transition={{duration:.13}}>
    <section className="v2-title">
      <span className="v2-icon"><I k={person?'user':'org'} s={32}/></span>
      <div><small>{p.subtitle}</small><h1>{p.title}</h1></div>
      <Metrics data={p.metrics}/>
      {!person && p.insights&&!('children' in p.insights) && <Button onClick={more} variant="outline"><I k="people" s={18}/>成员 {p.count}</Button>}
    </section>
    {!report && <Card className="v2-lead">
      <div className="v2-judgment">
        <h3><img src={brand} alt=""/> {tab?current.title:'智询洞察'}</h3>
        <h2>{tab?current.heading:p.headline}</h2>
        <p>{tab?current.detail:p.detail}</p>
        {!tab && <button className="v2-jump" onClick={()=>to(p.focus+1)}>查看{current.title}依据 <I k="right" s={16}/></button>}
      </div>
      {bars.bars.length>0?<Bars section={bars}/>:current.metrics.length>0?<Metrics data={current.metrics}/>:null}
    </Card>}
    {!!tab && !report ? current.tables.map(t=><Card key={t.title}><EvidenceTable table={t} inspect={inspect}/></Card>) :
      <>
        {!report && current.tables.length>0 && <Card><EvidenceTable table={current.tables[0]} inspect={inspect} compact/></Card>}
        <div className="v2-dimlist" data-person={person} data-report={report}>
          {p.sections.map((s,i)=><button key={s.title} className="v2-tile" onClick={()=>to(i+1)}>
            <span><I k={icons[i]}/>{s.title}<I k="right" s={16}/></span>
            <strong>{s.heading}</strong>
            {report ? <p>{s.detail}</p> : <small>{(person && (i===3||i===6))?s.detail:s.metrics.map(([k,v])=>k+' '+v).join('　') || s.detail}</small>}
          </button>)}
        </div>
      </>}
  </motion.div>
}

export function PortraitSession(props:Props) {
  const {group,path,catalog,back}=props
  const [employee,setEmployee]=useState('')
  const [list,setList]=useState(path===undefined)
  const [orgTab,setOrgTab]=useState(0)
  const [table,pickTable]=useState<string>()
  const [personTab,setPersonTab]=useState(0)
  const [report,setReport]=useState(false)
  const [query,setQuery]=useState(false)
  const [attempt,retry]=useState(0)
  const scroll=useRef<HTMLDivElement>(null)
  const person=!!employee
  const tab=person?personTab:orgTab
  const roster=list&&!person
  const cacheKey=JSON.stringify([path,employee,attempt])
  const [result,update]=useState<{id:string;p?:Profile}>()
  const p=result?.id===cacheKey ? result.p : undefined
  useEffect(()=>{
    if(roster || catalog) return
    if(!person && !path?.length && !attempt) {update({id:cacheKey,p:group.profile});return}
    const abort=new AbortController()
    const data=person?{employee}:{path:path??[],tags:[]}
    request(data,abort.signal,attempt>0).then(r=>{
      if(abort.signal.aborted) return
      if(r.model!=='2.0'||r.revision!==group.revision || r.profile.sections.length!==(person?7:4)
          || (person && employeeLabels.some((label,i)=>label!==r.profile.sections[i].title))
          || (person && (r.profile.title!==group.directory.find(m=>m.id===employee)?.name)))
        throw Error('画像范围已变更')
      update({id:cacheKey,p:r.profile})
    }).catch(()=>{if(!abort.signal.aborted)update({id:cacheKey})})
    return ()=>abort.abort()
  },[cacheKey,roster,catalog,person,path,employee,group,attempt])
  useEffect(()=>{scroll.current?.scrollTo(0,0)},[tab,report,cacheKey,table])
  const navigate=(i:number,tableName?:string)=>{if(!person)pickTable(tableName);setReport(false);setQuery(false);if(person)setPersonTab(i);else setOrgTab(i)}
  const clearResult=()=>{retry(0);update(undefined)}
  const inspect=(id:string)=>{setEmployee(id);setPersonTab(0);setReport(false);setQuery(false);clearResult()}
  const leave=()=>{
    setQuery(false);setReport(false);clearResult()
    if(person)setEmployee('')
    else if(roster && path)setList(false)
    else back()
  }
  const members=group.directory.filter(m=>matchPath(m.path,path??[]))
  const title=path?.length===2?members[0]?.department:path?.length?members[0]?.unit:'集团'
  const refresh=()=>{setQuery(false);retry(n=>n+1)}
  const prev=person?(list?'花名册':title):'工作台首页'
  return <div className="hr-container v2-shell" data-wk="v2" data-organization={!person}>
    {catalog?<div className="v2-main"><Catalog {...props}/></div>:<>
      {list && <div className="v2-main" hidden={person}>
        <RegisterV2 members={members} title={title} inspect={inspect} back={leave} revision={group.revision??''}/>
      </div>}
      {!roster && (p?
        <>
          <ProfileRibbon kind={person?'person':'org'} active={report?-1:tab} insights
            navigate={navigate} dimensionLabels={p.sections.map(s=>s.title)}
            chat={{open:query,toggle:()=>setQuery(!query)}}
            tools={<><button onClick={refresh}><I k="restore"/>重新生成</button>
              <button aria-pressed={report} onClick={()=>{setReport(!report);setQuery(false)}}><I k="report"/>汇报</button></>}>
            <button className="hr-back" onClick={leave}><I k="back" s={18}/><span>{prev}</span></button>
            {!person&&path?.length?<button className="hr-board oi-parent" onClick={()=>props.enter(path.slice(0,-1))}>
              <I k="back" s={16}/>{path.length===2?group.units[path[0]].label:'集团画像'}</button>:null}
          </ProfileRibbon>
          <div className="v2-main" ref={scroll}>
            {person&&!report&&!tab&&p.bookRecord?
              <BookPerson name={p.title} subtitle={p.subtitle} record={p.bookRecord}/>:
            !person&&!report&&!tab&&p.bookOverview&&p.count!=null?
              <BookBoard title={p.title} count={p.count} summary={p.bookOverview} enter={props.enter} to={navigate}
                more={()=>{setQuery(false);setList(true)}}/>:
            !person&&!tab&&!report&&p.insights?.facts&&p.count!=null?
              <OrgDashboard key={cacheKey} title={p.title} unit={p.subtitle} count={p.count} insights={p.insights}
                enter={props.enter} to={navigate} more={()=>{setQuery(false);setList(true)}} inspect={inspect}
                ask={()=>setQuery(true)} assignment={p.sections[0].heading} skillRows={p.sections[2].tables.find(t=>t.title==='技能核对')?.rows.map(r=>r.values)}/>:
            !person&&tab>0&&!report&&(p.insights||p.bookOverview)?
              <OrgDetail key={cacheKey+'-'+tab+'-'+table} {...{p,group,path,tab,table,inspect}} enter={props.enter}
                more={()=>{setQuery(false);setList(true)}}/>:
            <View key={cacheKey+'-'+tab+'-'+report} {...{p,tab,report,person,inspect}} to={navigate}
              more={()=>{setQuery(false);setReport(false);setList(true)}}/>}
          </div>
          {query && <Questions p={p} navigate={navigate} close={()=>setQuery(false)}/>}
        </>:<div className="v2-state" role="status">
          {result?.id===cacheKey?<><span>未能读取当前人员信息，请重试</span><Button onClick={refresh}>重新读取</Button></>:
            <span>正在核对任职、任务与履职记录</span>}
          <Button variant="outline" onClick={leave}>返回{prev}</Button>
        </div>)}
    </>}
  </div>
}
