import {scrollPixels} from './workbench-zoom'
import { InsightLogo } from './InsightLogo'
import { analysisGroups } from './analysis-groups'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { I } from './Charts'
import { useDimensionGeneration } from './DimensionInsight'
import { InsightNumbers } from './InsightText'
import { Generation, Loading } from './Loading'
import { fmt } from './reading-basis'
import type { Plot, Topic, TopicPage, Method } from './dimension-topics'

const methods: Record<Method,string> = { 比:'比较', 拆:'拆分', 联:'关联', 缺:'缺口' }
const palette=['var(--tp-blue)','var(--tp-teal)','var(--hr-series-coral)','#d69b57','#849cbb']
const text=(n:number,unit:string)=>unit==='%'?n.toFixed(1)+'%':fmt(n)+' '+unit
const delta=(n:number)=>Math.abs(n)<0.05?'持平':(n>0?'+':'')+n.toFixed(1)
function values(p:Plot): string[][] {
  if(p.rows.length)return p.rows
  return p.points.map(([name,n],i)=>{
    const row=[name,text(n,p.unit)]
    if(p.benchmark!==undefined)row.push('比集团 '+delta(n-p.benchmark)+(delta(n-p.benchmark)==='持平'?'':' 个百分点'))
    if(p.previous)row.splice(1,1,'10 月 '+text(p.previous[i],p.unit),'11 月 '+text(n,p.unit))
    return row
  })
}

function Trend({plot:p}:{plot:Plot}){
  const values=p.points.map(([,n])=>n)
  const low=Math.min(...values),span=Math.max(...values)-low
  const coords=values.map((v,i)=>[8+84*i/Math.max(1,values.length-1),span?68-46*(v-low)/span:45])
  const path=coords.map(([x,y])=>x+','+y).join(' ')
  return <span className="tp-trend" aria-label={p.points.map(([k,v])=>k+' '+text(v,p.unit)).join('，')}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={'8,82 '+path+' 92,82'} fill="currentColor" opacity=".08"/>
      <polyline points={path} vectorEffect="non-scaling-stroke" strokeWidth="2" stroke="currentColor" fill="none"/>
    </svg>
    {coords.map(([x,y],i)=>{
      const [date,v]=p.points[i]
      const mark=values.length<5||i===0||i===values.length-1||i===Math.floor(values.length/2)
      return <span key={date} style={{left:x+'%'}} title={date+' · '+text(v,p.unit)}>
        <i style={{top:y+'%'}}>{mark&&<b>{text(v,p.unit)}</b>}</i>{mark&&<small>{date}</small>}
      </span>
    })}
  </span>
}

function PlotBody({plot:p}:{plot:Plot}){
  if(p.rows.length)return <span className={'tp-matrix tp-'+p.kind}>
    {p.rows.map(([label,v,n],i)=><span key={i} title={[label,v,n].filter(Boolean).join(' · ')}>
      <span>{label}</span><b>{v}</b>
      {p.kind==='skills'?<span className="tp-level" aria-hidden="true">{[1,2,3].map(n=>
        <i key={n} data-on={n<=['暂无记录','跟随学习','协作完成','独立完成'].indexOf(v)}/>)}</span>:
        n&&<span>{n}</span>}
    </span>)}
  </span>
  if(p.kind==='line'&&p.points.length>1)return <Trend plot={p}/>
  if(p.kind==='parts'){
    const total=p.points.reduce((n,[,v])=>n+v,0)
    return <span className="tp-parts">
      <span className="tp-meter">{p.points.map(([label,v],i)=><i key={label}
        style={{width:(total?v/total*100:0)+'%',background:palette[i%palette.length]}}/>)}</span>
      <span className="tp-legend">{p.points.map(([label,v],i)=><span key={label}>
        <i style={{background:palette[i%palette.length]}}/>{label} <b>{text(v,p.unit)}</b>
      </span>)}</span>
    </span>
  }
  if(p.benchmark!==undefined){
    const ref=p.benchmark
    const span=Math.max(1,...p.points.map(([,n])=>Math.abs(n-ref)))
    return <span className="tp-bars tp-compare">
      {p.points.map(([k,v])=>{
        const offset=49*(v-ref)/span
        return <span key={k}>
          <span>{k}</span>
          <i><i style={{marginLeft:Math.min(50,50+offset)+'%',width:Math.abs(offset)+'%',
            background:v<ref?'#839fbc':'var(--tp-blue)'}}/></i>
          <b>{text(v,p.unit)}</b><small>{delta(v-ref)}</small>
        </span>
      })}
      <small>中线为集团均值，右列为相差的百分点</small>
    </span>
  }
  const max=Math.max(1,...p.points.map(([,n])=>n),...p.previous??[])
  if(p.previous)return <span className="tp-bars tp-months">
    {p.points.map(([k,n],i)=><span key={k}>
      <span>{k}</span><i><i style={{width:p.previous![i]/max*100+'%'}}/><i style={{width:n/max*100+'%'}}/></i>
      <b>{p.previous![i]} → {n} {p.unit}</b>
    </span>)}
  </span>
  return <span className="tp-bars">{p.points.map(([label,n])=><span key={label}>
    <span>{label}</span><i><i style={{width:n/max*100+'%'}}/></i><b>{text(n,p.unit)}</b>
  </span>)}</span>
}

function TopicRow({topic,source,full}:{topic:Topic;source:string;full:boolean}){
  const [table,show]=useState(false)
  const [opened,expand]=useState(false)
  const gen=useDimensionGeneration()
  const evidence=topic.evidence.length?topic.evidence:topic.plots.flatMap(values)
  return <section tabIndex={-1} className="tp-section ly-group-insight tp-insight" data-section={topic.name} aria-label={topic.name+' 智询洞察'}>
    <h4 className="ly-insight-label" aria-label="智询洞察" title="智询洞察"><InsightLogo/>{topic.name}</h4>
    <div className="ly-group-copy">
      {gen.pending?<Loading inline/>:<p className="tp-result"><InsightNumbers text={topic.insight}/></p>}
      {full&&<p className="tp-context">{topic.context}</p>}
      {gen.refreshed&&<small role="status">洞察已更新</small>}
    </div>
    <button type="button" disabled={gen.pending} className="tp-refresh" title="重新生成" aria-label={topic.name+' 重新生成智询洞察'} onClick={gen.regenerate}>
      <I k="restore" s={13}/>
    </button>
    <details onToggle={e=>expand(e.currentTarget.open)}>
      <summary>查看依据</summary>
      <Generation key={String(opened)} delay={opened?640:0}>
      <div className="tp-evidence">
        <div className="tp-tools">
          <span>{source}</span>
          <button type="button" aria-pressed={table} onClick={()=>show(!table)}>
            <I k="table" s={14}/>{table?'返回图表':'明细'}</button>
        </div>
        {table?<Generation delay={640}><div className="tp-table">
          {topic.plots.map(p=><table key={p.title}><caption>{p.title}</caption><tbody>
            {values(p).map((row,i)=>
              <tr key={i}>{row.map((cell,j)=>j===0?<th key={j} scope="row">{cell}</th>:<td key={j}>{cell}</td>)}</tr>)}
          </tbody></table>)}
        </div></Generation>:<div className="tp-plots">{topic.plots.map(p=>
          <button type="button" className="tp-plot" key={p.title} data-kind={p.kind} onClick={()=>show(true)} aria-label={p.title+' · 查看图表明细'}>
            <span className="tp-plot-title">{p.title}</span>
            <PlotBody plot={p}/>
          </button>)}</div>}
        <dl className="tp-methods">{topic.checks.map(([k,v])=><div key={k} data-method={k}><dt>{methods[k]}</dt><dd>{v}</dd></div>)}</dl>
        <ul>{evidence.map((row,i)=><li key={i}>{row.filter(Boolean).join(' · ')}</li>)}</ul>
      </div>
      </Generation>
    </details>
  </section>
}

export type LinkedSection={name:string;body:ReactNode;count:number;supplement?:ReactNode}

const shortNames:Record<string,string>={
  分管范围与部门组织网络:'分管范围',管理人数与规模变化:'管理规模',年龄与人员构成:'年龄构成',
  各部门状态与岗位层次:'岗位层次',部门间的差异:'部门比较',轮岗与退休计划:'轮岗退休',
  培训之后与团队表现:'培训成效',培训与项目参与:'项目参与',学习覆盖与工作实践:'岗位实践',
  任务与研究成果:'任务成果',重点工作交付:'重点工作',研发交付与上线:'研发上线',对外签约与营收:'签约营收',
  调研获奖与采纳:'调研采纳',交易保障与交付:'交易保障',成果应用:'成果应用',
  工时与作息:'工时作息',同级组织比较:'同级比较',同级组织与部门工时比较:'同级比较',
  '近三年变化 · 总量与强度':'三年趋势',年度累计与同期对比:'同期对比',年度累计与月度变化:'月度明细',
  新增工时与人员分布:'人员负荷',部门投入分布:'部门分布',出差与休假:'出差休假',
  哪些日期更需要安排现场接手:'替班安排',年度出勤与差旅:'年度出勤',
  身份与任职年限:'任职年限',任职时间与汇报关系:'汇报关系',近期发展与关怀:'发展关怀',
  岗位变动与经历:'岗位变动',毕业后至入职前:'入职前经历',近三年重点经历:'重点经历',
  课程与任务时间对照:'课程与任务',学习与工作经历:'岗位实践',学习重心与进阶:'学习进阶',
  个人参与和集体成果:'个人贡献',出勤与时间分配:'时间分配',兼岗冲突与替班:'兼岗替班',
  饱和度与加班:'饱和度与加班',持续负荷与轮休:'负荷与轮休',退休与接替:'退休接替',年度晋升:'年度晋升',
  部门与员工绩效:'部门绩效',持续表现与新人:'绩效与新人',主责与协作分工:'职责分工',
}
type Jump={name:string;title:string;target:string}
function JumpBar({links}:{links:Jump[]}){
  const bar=useRef<HTMLElement>(null)
  const [active,mark]=useState(0)
  const lastJump=useRef<string>()
  // Read sizes from this workbench, including when the ribbon wraps or the chart area is resized.
  const resolve=()=>{
    const nav=bar.current
    const scroller=nav?.closest<HTMLElement>('.hr-content')
    if(!nav||!scroller)return
    const top=scroller.querySelector<HTMLElement>('.hw-top')
    const nodes=Array.from(nav.parentElement!.querySelectorAll<HTMLElement>('[data-jump]'))
    return {nav,scroller,top,nodes}
  }
  const routes=links.map(l=>l.target).join('|')
  useLayoutEffect(()=>{
    const area=resolve()
    if(!area)return
    const {nav,scroller,top,nodes}=area
    let frame=0
    function update(){
      frame=0
      const offset=top?.offsetHeight??0
      nav.style.top=offset+'px'
      const start=scroller.getBoundingClientRect().top
      const edge=offset+nav.offsetHeight+10
      let at=0
      for(const [index,node] of nodes.entries()){
        if(scrollPixels(scroller,node.getBoundingClientRect().top-start)>edge)break
        at=index
      }
      // Short final panels cannot scroll all the way to the ribbon. Keep the
      // requested panel current until the reader actually scrolls away.
      const bottom=scroller.scrollTop+scroller.clientHeight>=scroller.scrollHeight-1
      if(!bottom)lastJump.current=undefined
      const selected=lastJump.current?nodes.findIndex(n=>n.dataset.jump===lastJump.current):-1
      mark(selected>=0?selected:at)
    }
    const scroll=()=>{if(!frame)frame=requestAnimationFrame(update)}
    const sizes=new ResizeObserver(scroll)
    sizes.observe(nav)
    sizes.observe(scroller)
    if(top)sizes.observe(top)
    sizes.observe(nav.parentElement!)
    scroller.addEventListener('scroll',scroll,{passive:true})
    update()
    return ()=>{cancelAnimationFrame(frame);sizes.disconnect();scroller.removeEventListener('scroll',scroll)}
  },[routes])
  const go=(index:number)=>{
    const area=resolve()
    if(!area)return
    const {nav,scroller,top,nodes}=area
    if(index<0){
      scroller.scrollTo({top:0})
      scroller.querySelector<HTMLElement>('.canvas-reading')?.focus({preventScroll:true})
      return
    }
    const target=nodes[index]
    if(!target)return
    lastJump.current=target.dataset.jump
    target.focus({preventScroll:true})
    const offset=scrollPixels(scroller,target.getBoundingClientRect().top-scroller.getBoundingClientRect().top)
    scroller.scrollTo({top:scroller.scrollTop+offset-(top?.offsetHeight??0)-nav.offsetHeight-6})
    mark(index)
  }
  return <nav ref={bar} aria-label="子维度直达" className="tp-jumps">
    <div onKeyDown={event=>{
      const buttons=Array.from(event.currentTarget.querySelectorAll('button'))
      const i=buttons.indexOf(event.target as HTMLButtonElement)
      const next=({ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:buttons.length-1} as Record<string,number>)[event.key]
      if(next==null||!buttons.length)return
      event.preventDefault()
      buttons[(next+buttons.length)%buttons.length].focus()
    }}>
      {links.map(({name,target,title},i)=>
        <button type="button" key={target} title={title} aria-label={title} aria-current={active===i?'location':undefined}
          onClick={()=>go(i)}>{shortNames[name]??name}</button>)}
    </div>
    <button type="button" className="tp-up" title="返回综合洞察" aria-label="返回综合洞察" onClick={()=>go(-1)}>↑</button>
  </nav>
}

export function TopicBoard({page,native,full}:{page?:TopicPage;native:LinkedSection[];full:boolean}){
  const {groups,remaining}=analysisGroups(page?.topics??[],native)
  const links:Jump[]=[]
  const reading=(topic:Topic)=><TopicRow key={topic.name} topic={topic} source={page?.source??''} full={full}/>
  const direct=(t:Topic)=>{
    const target='topic-'+t.name
    links.push({target,name:t.name,title:t.name})
    return <div key={target} tabIndex={-1} data-jump={target}>{reading(t)}</div>
  }
  const sections=groups.map(({panel,findings})=>{
    const name=panel.name,target='panel-'+name
    const title=findings.length===1?name+' · '+findings[0].name:name
    const topic=findings.length===1?findings[0].name:''
    const caption=shortNames[topic]??shortNames[name]??name
    links.push({target,name:caption,title:caption===name?title:caption+' · '+title})
    return <div className="tp-original" key={name} tabIndex={-1} data-jump={target} data-panel-count={panel.count}>
      {panel.body}
      {findings.map(findings.length>1?direct:reading)}
      {panel.supplement}
    </div>
  })
  const extra=remaining.map(direct)
  return <div className="tp-board">
    {links.length>0&&<JumpBar links={links}/>}
    {sections}
    {extra}
  </div>
}
