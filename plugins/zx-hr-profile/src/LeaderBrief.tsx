import {scrollPixels} from './workbench-zoom'
import { Generation } from './Loading'
import { RotationPanel } from './RotationPanel'
import { TravelMap } from './TravelMap'
import { ReviewRadar } from './ReviewRadar'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Data } from './analysis'
import type { CrossInsight } from './cross-dimension-insight'
import type { Indicator, Insight } from './insight-page'
import { I } from './Charts'
import { useRoster } from './PortraitViews'
import { useSnapshots } from './Scope'
import { leaderView } from './leader'
import { scopeQuestions } from './scope-insights'
import { exampleReading, examples, liveReading, readingReport, recommendedQuestions, type Reading } from './executive-reading'
import { groupEvents, projects, units } from './reading-examples'
import { ratings, unrated } from './group-insights'
import { Comparison, SupportingChart, Trace } from './ReadingVisuals'
import { DecisionCards } from './DecisionCards'
import { Cue, ProfileTop, Tags, Text, Visual, Records, AnnualReview } from './ReadingPanels'
import { assessment, plain, work } from './reading-basis'

type Props = {
  x:Data; name:string; report:Insight; cross?:CrossInsight
  evidence:(item:Indicator)=>void; enter:(path:number[])=>void
  navigate:(tab:number)=>void; discuss:(question?:string)=>void; prompts:ReactNode
  example?:string; visit:(code:string)=>void; alternate:boolean
  full:boolean; depth:(full:boolean)=>void; folded:boolean; fold:(v:boolean)=>void
  topics:()=>void
}

function Proof({id,index,reading}:{id:string;index:number;reading:Reading}){
  const a=assessment(id,index,reading)
  return <div className="rd-evidence"><h4>{a.question}</h4>
    <Records rows={a.records}/>
    {reading.dimensions[index].proof.filter(s=>!s.startsWith('依据 ·')).map((s,i)=><p key={i}>{plain(s)}</p>)}
    <p>{a.limit}</p><small>来源　{a.source}</small>
  </div>
}
type Detail={title:string; basis?:number; focus?:number; path?:number[]; lines?:string[]; people?:string[]; mode?:'rotation'|'ratings'|'plan'|'report'|'projects'|'events'|'focus'|'training'}
const roster=examples.filter(e=>e.id.startsWith('staff-'))
const high=roster.filter(e=>{
  const months=work(e.id)
  return months.length===3&&months.every(m=>m.days>=10&&m.hours>=8.5*m.days)
}).map(e=>e.id)
function Dialog({title,children,close}:{title:string;children:ReactNode;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=ref.current
    el?.showModal()
    return ()=>el?.close()
  },[])
  return <dialog className="ix-evidence rd-dialog" aria-label={title} ref={ref} onCancel={close}
    onKeyDown={e=>{if(e.key==='Escape')e.stopPropagation()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div><header><b>{title}</b><button aria-label="关闭详情" onClick={close}><I k="x"/></button></header>
      <div className="ix-facts"><Generation key={title} delay={title==='生成汇报'?0:820}>{children}</Generation></div>
      <footer><button onClick={close}>返回洞察</button></footer></div>
  </dialog>
}
function Report({r,full}:{r:Reading;full:boolean}){
  const [layout,setLayout]=useState(full?'完整汇报':'领导速览')
  const [status,note]=useState('')
  const content=layout==='投入专项'?[r.name+' · '+layout+'　'+r.date,...r.lead.filter(v=>v.index===r.dimensions.length-1).map(v=>v.text),
    r.dimensions.at(-1)!.summary,...r.dimensions.at(-1)!.proof,r.dimensions.at(-1)!.next].join('\n').replaceAll('*',''):readingReport(r,layout==='完整汇报')
  async function copy(){
    try{await navigator.clipboard.writeText(content);note('已复制')}
    catch{note('剪贴板不可用，请选中正文复制。')}
  }
  function save(){
    const url=URL.createObjectURL(new Blob(['\uFEFF',content],{type:'text/plain;charset=utf-8'}))
    try{
      const a=document.createElement('a')
      a.href=url
      a.download=r.name+'-'+layout+'.txt'
      a.click()
    }finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
  }
  return <><div className="rd-links">{['领导速览','完整汇报','投入专项'].map(s=><button key={s} aria-pressed={layout===s} onClick={()=>{setLayout(s);note('')}}>{s}</button>)}</div>
    <Generation key={layout} delay={1750}><pre>{content}</pre><div className="rd-links"><button onClick={copy}>复制正文</button>
      <button onClick={save}>导出文本</button><small role="status">{status}</small></div></Generation></>
}

function Swap(){
  const [swap,plan]=useState(false)
  return <><h4>12 月 6 日 · 值班与演练</h4>
    <Generation key={String(swap)} delay={swap?1100:0}><div className="rd-slots" data-swap={swap}>
      {['13—14 时','14—16 时','16—17 时'].map((t,i)=><div key={t}><strong>{t}</strong>
        <p>{i!==1?'高帆值守':swap?'同事替班 · 待确认':'高帆值守'}</p>
        <p>{i===1?'高帆协调演练':'正常值班'}</p></div>)}
    </div>
    <p role="status">{swap?'两小时已单独列出，仍需确认替班人选。试排不会改动值班表。':'演练与原定值班重叠 2 小时。'}</p></Generation>
    <div className="rd-links"><button onClick={()=>plan(!swap)}>{swap?'恢复原排班':'试排两小时替班'}</button></div></>
}

export function PeopleLinks({x,people,visit}:{x:Data;people:string[];visit:Props['visit']}){
  const {list,placeholder}=useRoster(x,true)
  if(!list)return <>{placeholder}</>
  return <div className="rd-links">{people.map(id=>{
    const entry=roster.find(e=>e.id===id)
    if(!entry)return null
    const matches=list.filter(p=>p.name===entry.name)
    if(matches.length!==1)return <small key={id}>{entry.name} · 请核对部门名册</small>
    return <button key={id} onClick={()=>visit(matches[0].code)}>{entry.name} · {entry.topic} <I k="right" s={13}/></button>
  })}</div>
}

function DepartmentLink({x,enter}:Pick<Props,'x'|'enter'>){
  const pool=useSnapshots()
  const [failed,fail]=useState(false)
  const [attempt,retry]=useState(0)
  const [path,set]=useState<number[]>()
  useEffect(()=>{
    let active=true
    const branch=x.units.findIndex(u=>u.label==='集团本部')
    if(branch<0){fail(true);return}
    pool.get({path:[branch],tags:[]}).then((unit:Data)=>{
      if(!active)return
      const dept=unit.depts.findIndex(d=>d.label==='信息科技二部')
      if(dept<0)fail(true)
      else set([branch,dept])
    }).catch(()=>{if(active)fail(true)})
    return ()=>{active=false}
  },[x,pool,attempt])
  return <div className="rd-links">{failed?
    <button onClick={()=>{fail(false);retry(v=>v+1)}}>重新读取本部部门</button>:
    <button disabled={!path} onClick={()=>path&&enter(path)}>查看信息科技二部 <I k="right"/></button>}
  </div>
}

export function LeaderBrief({x,name,report,cross,enter,evidence,navigate,discuss,prompts,example,visit,alternate,full,depth,folded,fold,topics}:Props){
  const view=useMemo(()=>example?undefined:leaderView(x),[example,x])
  const r=useMemo(()=>example?exampleReading(example,alternate,x):liveReading(x,name,view),[x,name,example,alternate,view])
  const [detail,show]=useState<Detail>()
  const [changed,toggle]=useState<number[]>([])
  const [more,expand]=useState(false)
  const group=example==='group',dept=example==='dept'
  const questions=example?recommendedQuestions(example,r):r.coverage||r.rotation?scopeQuestions(r):[]
  const rotation=r.rotation
  const openRotation=()=>show({title:person?'轮岗经历与安排':'轮岗与岗位交接',mode:'rotation',basis:1})
  if(example&&rotation&&questions.includes(rotation.question)){
    questions.splice(questions.indexOf(rotation.question),1)
    questions.splice(group?4:3,0,rotation.question)
  }
  const ratingDetails=()=>show({title:'员工绩效统计口径',mode:'ratings'})
  const page=useRef<HTMLElement>(null)
  const person=r.dimensions.length===5
  function jump(index:number){
    const main=page.current?.closest<HTMLElement>('.hr-content')
    if(!main)return
    const target=page.current?.querySelectorAll<HTMLElement>('.rd-dim,.rd-findings,.rd-foot')[index]
    const toolbar=main.querySelector<HTMLElement>('.hw-top')?.offsetHeight??0
    const top=target?main.scrollTop+scrollPixels(main,target.getBoundingClientRect().top-main.getBoundingClientRect().top)-toolbar-5:0
    main.scrollTo({top:Math.max(0,top)})
    ;(target??page.current)?.focus({preventScroll:true})
  }
  const last=r.dimensions.length-1
  const actions=cross?cross.groups.flatMap(g=>g.findings.slice(0,1).map(f=>({
    label:g.name,title:f.title,body:f.text,open:()=>navigate(f.dimensions[0])
  }))):[report.pros[0],report.watch[0],report.changes[0]].flatMap((f,i)=>f?[{
    label:['智询发现','重点关注','近期动态'][i],title:f.title,body:f.text,open:()=>evidence(f.basis)
  }]:[])
  function openTag(tag:string){
    if(rotation?.label===tag)return openRotation()
    if(!example&&r.coverage){
      const i=r.coverage.panels.findIndex(tags=>tags.some(s=>s.label===tag))
      if(i>=0)return navigate(i+1)
    }
    const point=r.lead.findIndex(p=>p.tag===tag)
    if(point>=0)return explain(r.lead[point].index,point)
    const index=r.dimensions.findIndex(d=>d.tags.includes(tag))
    explain(index<0?0:index)
  }
  const openUnit=(i:number)=>{
    const name=units[i].name
    const unit=name==='行政服务公司本级'?'行政服务公司':name==='物业管理公司'?'物业公司':name
    const index=x.units.findIndex(u=>u.label===unit)
    show({title:name,basis:2,lines:units[i].text,path:index<0?undefined:[index]})
  }
  const projectList=(lines?:string[])=>show({title:'所重点工作进度',basis:group?2:0,mode:'projects',lines})
  const training=()=>show({title:'灾备交接进度',basis:dept?1:2,mode:'training'})
  const plan=()=>show({title:'演练替班试排',basis:4,mode:'plan'})
  function explain(i:number,lead?:number) {
    const d=r.dimensions[i]
    if(!example){
      evidence({title:i===last&&view?'日均工时与折算饱和度':d.name+' · 分析依据',value:'',unit:'',caption:r.date,tab:i+1,
        details:[...new Set([d.summary,...d.proof,d.next].filter(Boolean).map(plain))]})
      return
    }
    if(lead!=null){
      if(example==='staff-gao'&&r.lead[lead].tag==='兼岗时间冲突')return plan()
      if(example==='staff-yue'&&r.lead[lead].tag==='交接待验证')return training()
      if((dept&&lead===0)||(group&&lead===0))return projectList()
      if(group&&(lead===1||lead===2))return openUnit(lead===1?0:3)
      if(dept&&lead===(alternate?4:3))return show({title:'出差与休假',basis:3,lines:[r.lead[lead].text,...r.questions.filter(([q])=>q.startsWith('为什么出差人次')||q==='谁的休假还没落实？').map(([,answer])=>answer)],people:high.slice(0,2)})
    }
    show({title:(lead!=null?r.lead[lead].title:d.name)+' · 分析依据',basis:i,focus:lead,lines:lead!=null?[r.lead[lead].text]:[d.summary],
      people:dept&&i===3?high:dept&&i===1?['staff-yue']:undefined})
  }
  function links(people:string[]){
    return <PeopleLinks x={x} people={people} visit={code=>{show(undefined);visit(code)}}/>
  }
  function chooseDepth(value:boolean){
    toggle([])
    depth(value)
  }
  const related=r.actions.map(([title,...lines],i)=><button key={title} onClick={()=>show({title,lines,people:dept&&i===3?['staff-yue']:undefined})}>
    <span>{title}</span><I k="right" s={13}/></button>)
  return <section ref={page} tabIndex={-1} className="ix-leader" data-example={example} aria-label="管理速览">
    <ProfileTop x={x} r={r} id={example} open={openTag} basic={()=>navigate(1)}/>
    <DecisionCards x={x} reading={r} example={example} open={(title, lines, tab, projects)=>{
      if(projects)return projectList(lines)
      if(example)return show({title:title+' · 分析依据',basis:tab-1,lines})
      const d=r.dimensions[tab-1]
      evidence({title:title+' · 分析依据',value:'',unit:'',caption:r.date,tab,
        details:[...new Set([...lines,d.summary,...d.proof,d.next].filter(Boolean).map(plain))]})
    }}/>
    <div className="rd-core">
      <div className="rd-evaluation">
      <div className="rd-title rd-heading">
        <button aria-expanded={!folded} onClick={()=>fold(!folded)}>{folded?'展开分维分析':'收起分维分析'} <I k="arrow" s={15}/></button>
        <button className="rd-topic" onClick={example?()=>show({title:'管理专题',mode:'focus'}):topics}>{group?'查看各单位':dept?'查看相关人员':'查看专题'} <I k="right" s={13}/></button>
      </div>
      <details className="rd-lead">
        <summary><I k="spark" s={18}/>综合评价 <span>{r.lead.length} 条解读</span><I k="arrow" s={16}/></summary>
        <ol>{r.lead.map((point,i)=><li key={i}><button onClick={()=>explain(point.index,i)}>
          <em>{String(i+1).padStart(2,'0')}</em><b>{point.title}</b><span><Text value={point.text}/></span>
          <Cue r={r} i={i} id={example}/>
        </button></li>)}</ol>
      </details>
      </div>
    {!folded&&<>
      {person&&<div className="rd-title rd-depth">
        <details className="rd-jump" onBlur={e=>{
          if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false
        }} onKeyDown={e=>{
          if(e.key!=='Escape'||!e.currentTarget.open)return
          e.stopPropagation()
          e.currentTarget.open=false
          e.currentTarget.querySelector('summary')?.focus()
        }}>
          <summary title="页内直达">五维洞察<I k="arrow" s={13}/></summary>
          <nav aria-label="页内直达">
            {[...r.dimensions.map(d=>d.name),'发现与关注','追问'].map((item,n)=>
              <button key={item} onClick={e=>{
                const menu=e.currentTarget.closest('details')
                if(menu)menu.open=false
                jump(n)
              }} aria-label={'直达'+item}>{item}</button>)}
          </nav>
        </details>
        <div role="group" aria-label="分析深度">
          {[false,true].map(v=><button key={String(v)} aria-pressed={full===v}
            onClick={()=>chooseDepth(v)}>{v?'完整版':'精简版'}</button>)}
        </div>
      </div>}
      <div className="rd-board" data-person={person} role="group" aria-label={person?'五维洞察':'组织分析'}>
      {r.dimensions.map((d,i)=>{
        const open=changed.includes(i)!==(!person||full)
        const flip=()=>toggle(items=>items.includes(i)?items.filter(a=>a!==i):[...items,i])
        const radar=i===2?r.review:undefined
        const chart=radar?false:example?true:!!d.bars?.length||i===last&&!!view
        const proof=example?assessment(example,i,r):undefined
        const wide=i===last||!person&&i===2
        const skillStart=r.employee?.qualifications.length??0
        const rows=proof&&example&&(!person||i===2||i===last)
          ? person&&i===2?proof.records.slice(skillStart,skillStart+(r.skills?.length??0))
            :proof.records.slice(i===last?work(example).length:0,i===last?9:wide?10:5)
          :undefined
        // The group chart already displays these counts. Keep the row in evidence and reports.
        const visibleRows=group&&i===2?rows?.filter(([label])=>label!=='持续表现'&&label!=='新人表现'):rows
        return <section tabIndex={-1} className="rd-dim" data-rotation={i===1&&!!rotation} key={d.name} data-open={open} data-wide={wide}>
          <header>
            <strong><I k={(person?['user','work','medal','degree','clock']:['tree','people','medal','clock'])[i]} s={17}/>{d.name}</strong>
            {i===1&&rotation&&
            <button className="rd-rotation" onClick={openRotation}>{person?'查看轮岗经历':'查看轮岗安排'}</button>}
            <button className="rd-see" onClick={()=>explain(i)}>查看依据 <I k="right" s={12}/></button>
            <button onClick={flip} aria-expanded={open} aria-label={(open?'收起':'展开')+d.name}>{open?'收起':'展开'} <I k="arrow" s={13}/></button>
          </header>
          <Tags tags={d.tags} id={example} r={r} open={tag=>tag===rotation?.label?openRotation():explain(i)}/>
          {open && <p className="rd-summary"><Text value={d.summary}/></p>}
          {!open && <button className="dc-expand" onClick={flip}>查看{d.name}解读与图表 <I k="right" s={15}/></button>}
          {radar&&<div className="rd-graphic"><ReviewRadar key={String(x.person?.基本信息?.工号??r.name)} review={radar}/></div>}
          {open&&<div className="rd-proof" data-chart={chart}>
            {chart&&<div className="rd-graphic">
              {i===last&&view?<><Trace view={view}/><Comparison view={view} enter={enter} show={()=>explain(i)}/></>:
                example?<Visual r={r} id={example} index={i} unit={openUnit} ratingDetails={ratingDetails}/>:<SupportingChart reading={r} index={i} unit={openUnit}/>}
            </div>}
            <div className="rd-analysis">
              {!example&&i===3&&r.employee&&<AnnualReview rows={r.employee.performance.rows}/>}
              {radar?null:visibleRows?<Records rows={visibleRows}/>:
                !proof&&d.proof.slice(i===3&&r.employee?r.employee.performance.rows.length:0).filter(line=>!plain(d.summary).includes(plain(line))).slice(0,2).map((s,j)=><p key={j}><Text value={s}/></p>)}
              {!group&&d.next&&<p className="rd-next">{d.next}</p>}
              <div className="rd-links">
                <button onClick={()=>navigate(i+1)}>进入{d.name}分析 <I k="right" s={13}/></button>
                {dept&&i===3&&<button onClick={()=>show({title:'持续高负荷的 '+high.length+' 人',people:high,lines:d.proof.filter(line=>line.startsWith('【连续记录】'))})}>查看 {high.length} 人</button>}
                {dept&&i===0&&<button onClick={()=>projectList()}>查看六项进度</button>}
                {(dept&&i===1||example==='staff-yue'&&i===2)&&<button onClick={training}>查看交接进度</button>}
                {example==='staff-gao'&&i===4&&<button onClick={plan}>替班试排</button>}
              </div>
            </div>
          </div>}
          {open&&i===last&&<TravelMap key={r.name} x={x}/>}
        </section>
      })}
      </div>
    </>}
    </div>
    {!folded&&<div className="rd-findings" tabIndex={-1}>
        {example?<><section><h4>智询发现</h4>{related.slice(0,person?1:group?3:2)}</section>
          <section><h4>重点关注</h4>{related.slice(person?1:group?3:2)}
            {example==='staff-gao'&&<button onClick={plan}>演练当天的替班试排 <I k="right" s={13}/></button>}
            {example==='staff-yue'&&<button onClick={training}>两名跟岗员工的进度 <I k="right" s={13}/></button>}
          </section>
          <section className="rd-events"><h4>{person?'近期历练':'所重点工作动态'}</h4>
            {person?assessment(example,1).records.map(([date,title,body])=>
              <button key={date} onClick={()=>explain(1)}><small>{date}</small><b>{title}</b><p>{body}</p></button>):
              group?groupEvents.map(([date,title,state,body])=>
                <button key={title} onClick={()=>show({title:'重点工作动态',mode:'events'})}>
                  <small>{date}</small><b>{title}</b><em>{state}</em><p>{body}</p></button>):
              [projects[5],projects[4],projects[1]].map(([state,title,body])=>
                <button key={title} onClick={()=>show({title:'重点工作动态',mode:'events'})}>
                  <b>{title}</b><em>{state}</em><p>{body}</p></button>)}
          </section></>:actions.map(({label,title,body,open})=>
          <section key={label}><h4>{label}</h4><button onClick={open} title={body}>{title}<I k="right" s={13}/></button>
            <p>{body.split(/(?<=。)/)[0]}</p></section>)}
      </div>}
    <div className="rd-foot" tabIndex={-1}>
      <div className="rd-title"><h3>推荐追问</h3><div className="rd-links">
        <button onClick={example?()=>show({title:'管理专题',mode:'focus'}):topics}>管理专题</button>
        <button onClick={()=>show({title:'生成汇报',mode:'report'})}>生成汇报</button>
        <button onClick={()=>discuss()}><I k="spark" s={14}/> 追问智询</button>
        <button onClick={()=>jump(-1)}>回到顶部 ↑</button>
      </div></div>
      {example||r.coverage||rotation?<div className="rd-links rd-prompts">
        {questions.slice(0,more?questions.length:4).map(q=><button key={q} onClick={()=>discuss(q)}>{q}</button>)}
        {questions.length>4&&<button onClick={()=>expand(!more)}>{more?'收起问题':'更多追问'}</button>}
      </div>:prompts}
    </div>
    {detail&&<Dialog key={detail.title} title={detail.title} close={()=>show(undefined)}>
      <p>{r.name} · {r.date}</p>
      {detail.lines?.map((s,i)=><p key={i}><Text value={s}/></p>)}
      {example&&detail.mode!=='rotation'&&detail.basis!=null&&<div className="rd-links">
        <button onClick={()=>navigate(detail.basis!+1)}>进入{r.dimensions[detail.basis].name}分析 <I k="right" s={13}/></button>
      </div>}
      {detail.people&&links(detail.people)}
      {detail.path&&<div className="rd-links"><button onClick={()=>enter(detail.path!)}>进入{detail.title}洞察 <I k="right" s={13}/></button></div>}
      {detail.mode==='rotation'&&rotation&&<><RotationPanel dialog x={x} rotation={rotation}
        enter={path=>{show(undefined);enter(path)}} visit={code=>{show(undefined);visit(code)}}/>
        <div className="rd-links"><button onClick={()=>navigate(2)}>进入{r.dimensions[1].name}分析 <I k="right" s={13}/></button><button onClick={()=>{show(undefined);discuss(rotation.question)}}>追问轮岗安排</button></div></>}
      {detail.mode==='report'&&<Report r={r} full={full}/>}
      {detail.mode==='ratings'&&<>
        <h4>连续三年 · 2023—2025 年度考核</h4>
        <p>集团在册员工中，{ratings.complete.toLocaleString('zh-CN')} 人有三年完整记录。<strong>{ratings.good} 人</strong>每年都获评良好及以上，其中 {ratings.excellent} 人三年均为优秀，另 {ratings.good-ratings.excellent} 人至少一年为良好。</p>
        <h4>新人 · 加入集团不超过三年</h4>
        <p>截至 2026 年 11 月 30 日，{ratings.newcomers} 人符合条件，{ratings.rated} 人有入职后的年度考核记录。<strong>{ratings.newGood} 人</strong>至少一次获评良好及以上，其中 {ratings.newExcellent} 人获过优秀，另 {ratings.newGood-ratings.newExcellent} 人获过良好、未获优秀。</p>
        <p>另有 {unrated} 名新人尚无考核记录，不判断绩效。按首次加入集团的日期计算，含 2023 年 11 月 30 日当日入职人员。内部调动不重新计算年限。</p>
        <p>每格按人数去重。良好及以上包含优秀，四格人数不能相加。</p>
      </>}
      {detail.mode==='plan'&&<Swap/>}
      {detail.mode==='training'&&<>
        <p><strong>郑莹</strong>　已练习切换备用系统，可独立巡检。</p><p><strong>薛晴</strong>　已练习核对交易结果，可独立巡检。</p>
        <p>两人尚未独立主持恢复。建议 12 月 6 日演练后分别在测试环境主持一次，记录哪些步骤还需要陈岳接手。</p>
        {dept&&links(['staff-yue'])}</>}
      {detail.mode==='focus'&&<><div className="rd-links">{related}</div>
        {dept&&links(roster.map(m=>m.id))}
        {group&&<div className="rd-links">{units.map((u,i)=><button key={i} onClick={()=>openUnit(i)}>{u.name}</button>)}</div>}
      </>}
      {(detail.mode==='events'||detail.mode==='projects')&&(group?<>
        <p>全年 48 项，到期 38 项，已验收 36 项。延期 2 项，另有 10 项尚未到期。</p>
        <p><strong>灾备切换演练</strong>　集团本部信息科技二部牵头，12 月 4 日前确认通信线路复测结果，计划 12 月 6 日演练。</p>
        <p><strong>重点产区调研</strong>　研究中心牵头，12 月 15 日核对两地补访记录。</p>
        {detail.mode==='projects'&&units.map(u=><p key={u.name}>{u.name}　已验收 {u.done} / {u.total} 项</p>)}
        {groupEvents.map(([date,title,state,text])=><p key={title}><strong>{date} · {title}　{state}</strong><br/>{text}</p>)}
        <DepartmentLink x={x} enter={enter}/>
      </>:<>
        {projects.map(([state,title,text])=><p key={title}><strong>{title}　{state}</strong><br/>{text}</p>)}
        {links(['staff-zhou','staff-mu','staff-yue'])}
      </>)}
      {example&&detail.mode!=='rotation'&&detail.basis!=null&&<Proof id={example} index={detail.basis} reading={r}/>}
    </Dialog>}
  </section>
}
