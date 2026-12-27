import { useState, useEffect, useRef, type ReactNode } from 'react'
import { I } from './Charts'
import { Face } from './Face'
import type { Data } from './analysis'
import { exampleReading, type Reading } from './executive-reading'
import { assessment, absence, delivery, roles, travel, work, fmt, plain, type Stack, type Row } from './reading-basis'
import { units, monthly, projects } from './reading-examples'
import { History, SupportingChart, BarsChart } from './ReadingVisuals'

export function Text({value}:{value:string}){
  return <>{value.split('*').map((s,i)=>i%2?<strong key={i}>{s}</strong>:s)}</>
}

export function Tags({tags,r,open}:{tags:string[];r:Reading;open?:(tag:string)=>void}){
  return <span className="rd-tags">{tags.map(tag=>open?
    <button key={tag} data-tone={r.colors[tag]} onClick={()=>open(tag)} title={tag+' · 查看依据'}>{tag}</button>:
    <span key={tag} data-tone={r.colors[tag]}>{tag}</span>)}</span>
}

function Skyline(){
  return <svg className="rd-skyline" viewBox="0 0 370 130" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth=".9">
    <path d="M3 121H370M15 104H370M42 87H370M82 70H370M108 53H370M154 36H370" opacity=".25"/>
    <path d="M0 129Q74 120 115 81T214 42T301 57T370 32" strokeDasharray="3 4" opacity=".6"/>
    <path d="M87 120V80L134 58V120M160 112V36L218 12L248 33V114M218 12V98M250 106V51L282 37L312 56V104M282 37V104"/>
    <path d="M160 109V36L218 12V95M250 107V51L282 37V104" fill="currentColor" opacity=".14"/>
    {Array.from({length:12},(_,i)=><path key={i} opacity=".47" d={'M'+(162+i*5)+' '+(36-i*2)+'V97 M'+(250+i*5)+' '+(52-Math.min(i,12-i)*2)+'V103 M160 '+(40+i*5)+'H248'}/>)}
    <path d="M18 118L161 82L225 88L278 78L367 104V129H18Z" fill="var(--rd-wash)"/>
    <path d="M14 123L161 89L210 95L278 85L370 112M48 129L155 105L207 111L278 100L370 122M161 82V129M225 88V129M278 78V129"/>
    {Array.from({length:18},(_,i)=><path key={i} d={'M'+(52+i*17)+' '+(110-Math.min(i,6,17-i)*3)+'V129'} opacity=".42"/>)}
  </svg>
}

export function StaffFace({x,name}:{x:Data;name:string}){
  const b=x.person?.基本信息
  return b?<span className="rd-photo" role="img" aria-label={name+'头像'}>
    <Face code={b.工号} name={name} fallback={x.facts?.profile?.[0]?.性别==='女'?1:0} photo={typeof b.照片==='string'?b.照片:undefined}/>
  </span>:null
}
export function profileFields(x:Data,r:Reading){
  const b=x.person?.基本信息
  if(!b)return r.info
  const year=String(b.加入公司日期??'').slice(0,7).replace('-','.')
  return [...new Set([...r.info,b.职级,b.最高学历,year&&year+' 入职'].filter(Boolean).map(String))]
}
export function ProfileTop({x,r,id,project,open,basic}:{x:Data;r:Reading;id?:string;project:()=>void;open:(s:string)=>void;basic:()=>void}){
  const group=id==='group',division=group||id==='dept'
  const stats=division?delivery[group?'group':'dept']:null
  const meta=group?[['统计范围','7 个单位'],['核定编制','1,556 人'],['在册','1,532 人'],['月末在岗','1,430 人'],['在岗率','93.3%']]:
    [['负责人','林嘉宁'],['分管领导','周明远'],['专业组','4 个'],['在册','52 人'],['业务一线','44 人']]
  return <div className="rd-top" data-person={!!x.person}>
    {division&&<Skyline/>}
    <div className="rd-profile">
      {x.person&&<button className="rd-open-person" aria-label="查看员工基本资料" onClick={basic}><StaffFace x={x} name={r.name}/></button>}
      <div>
        <header><h3>{r.name}</h3><Tags tags={r.tags} r={r} open={id?open:undefined}/></header>
        {division&&<p>{group?'覆盖集团本部和 6 家所属机构。行政服务公司按本级统计，物业管理公司、商务运营公司分别列示。':'负责核心交易系统运行、基础设施改造与灾备保障。4 项所重点工作由多个专业组协作完成。'}</p>}
        <div className="rd-meta">{division?meta.map(([k,v])=><span key={k}>{k} <strong>{v}</strong>{k==='在册'&&<small> {group?'年内 +36':'本月 +2'}</small>}</span>):
          profileFields(x,r).map((s,i)=><span key={i}>{s}</span>)}
        </div>
      </div>
    </div>
    {stats&&<button className="rd-project" onClick={project}>
      <b>所重点工作　{stats.total} 项</b><span className="rd-meter">
        {[stats.done,stats.total-stats.done-stats.late,stats.late].map((v,i)=><i key={i} style={{flex:v}}/>)}</span>
      <span>已验收 <b>{stats.done} 项</b></span><span>按期推进 <b>{stats.total-stats.done-stats.late} 项</b></span>
      <span>延期 <b>{stats.late} 项</b></span><small>查看{group?'各单位':'六项'}进度 <I k="right" s={13}/></small>
    </button>}
  </div>
}

export function Cue({r,i,id}:{r:Reading;i:number;id?:string}){
  const pt=r.lead[i]
  const data:Record<string,number[][]>={
    group:[[38,36],[15,12],[3000,3720],[5,8],[0,0]],dept:[[5,4],[2,4],[118.5,119],[22,18],[0,0]]
  }
  const logs=id&&pt.index===4?work(id):[]
  const [a,b]=id==='dept'&&r.lead[1].index===2?[[6,4],[9,11],[0,0],[118.5,119],[22,18]][i]:
    id==='staff-gao'&&i===1||id==='group'&&r.lead[0].title.includes('已有')?[0,0]:
    data[id??'']?.[i]??[logs.at(-2)?.rate??0,logs.at(-1)?.rate??0]
  const span=Math.max(a,b,1)
  if(id==='group'&&i===4)return <small className="rd-clock">18:20 <i/> 18:44 <I k="right" s={12}/></small>
  return <small>{a>0&&b>0&&<span className="rd-micro" aria-hidden="true">
    <i style={{width:100*a/span+'%'}}/><i style={{width:100*b/span+'%'}}/></span>}{pt.cue}<I k="right" s={13}/></small>
}
export function Records({rows}:{rows:Row[]}){
  return <dl className="rd-records">{rows.map(([k,v,detail],i)=><div key={i}>
    <dt>{k}</dt><dd><b>{v}</b><span>{detail}</span></dd></div>)}</dl>
}
function Distribution({parts}:{parts:Stack}){
  return <><div className="rd-meter">{parts.map(([k,v])=><i key={k} style={{flex:v}}/>)}</div>
    <div className="rd-key">{parts.map(([k,v])=><span key={k}>{k} <b>{v}</b></span>)}</div></>
}

function Trips({id}:{id:string}){
  const [kind,select]=useState('用途')
  const items=travel[id],group=id==='group'
  const total=items.reduce((n,x)=>n+x[1],0)
  const delta=total-items.reduce((n,x)=>n+x[2],0)
  return <div className="rd-chart">
    <header><h5>出差与休假</h5><select aria-label="出差与休假指标" value={kind} onChange={e=>select(e.target.value)}>
      <option value="用途">按出差目的</option><option value="休假">按休假类别</option></select></header>
    {kind==='休假'?<>
      <div className="rd-trend-current"><b>{absence[id].reduce((n,x)=>n+x[1],0)} 人天</b><span>环比 +{group?61:7} 人天</span></div>
      <Distribution parts={absence[id]}/>
      <p>{group?'342 人休假，17 人延休，其中 5 人已推迟两次。':'13 人休假，长期病假与丧假各 1 人。2 人推迟年假。'}</p></>:
    <><div className="rd-trend-current"><b>{total} <small>{group?'人次':'人天'}</small></b><span>环比 +{delta} {group?'人次':'人天'}</span></div>
      <div className="rd-plot-key">10 月 <i/>　11 月 <i/></div>
      {items.map(([k,now,prev])=><div key={k} className="rd-double">
        <span>{k}</span><span className="rd-micro" title={'10 月 '+prev+'　11 月 '+now}>
          <i style={{width:100*prev/items[0][1]+'%'}}/><i style={{width:100*now/items[0][1]+'%'}}/></span><b>{now}</b>
      </div>)}
      <p>{group?'联调上线与市场调研共 202 人次，占 70.4%。':'8 人次共 22 人天，其中 18 人天用于系统联合测试。'}</p></>}
  </div>
}
export function Visual({r,id,index:i,unit}:{r:Reading;id:string;index:number;unit:(i:number)=>void}){
  const group=id==='group'
  if(group||id==='dept'){
    if(i===0)return <div className="rd-chart">
      <h5>{group?'队伍构成':'四个专业组'} · 在册人数</h5>
      <Distribution parts={roles[id]}/>
      <div className="rd-rule"/>
      {group?<><h5>人员分布</h5><div className="rd-companies">{units.map((u,j)=><button key={u.name} onClick={()=>unit(j)}>
        <span>{u.name}</span><i><b style={{width:u.staff/402*100+'%'}}/></i><strong>{u.staff}</strong>
      </button>)}</div></>:<SupportingChart reading={r} index={i} id={id} unit={unit}/>}
      <p>{group?'40 岁以下 791 人，占 51.6%。本部 166 人，所属机构 625 人。':'一线 44 人，占 84.6%。技术管理 8 人，另有 4 项任务跨组协作。'}</p>
    </div>
    if(i===1)return <div className="rd-chart"><History series={group?monthly.group.slice(0,1):monthly.dept.slice(0,3)} title="人员变化"/>
      <p>{group?'近三个月净增 8 人，比此前三个月少 5 人。':'本月净增 2 人，一线增加 3 人，技术管理组减少 1 人。'}</p>
    </div>
    if(i===2)return <div className="rd-pair">
      <div className="rd-chart"><h5>{group?'年度优秀组织数':'部门年度绩效'}</h5><div className="rd-stages">
        {(group?['5 个','6 个','6 个']:['良好','优秀','优秀']).map((x,k)=><div key={x+k}>{2023+k} 年<b>{x}</b></div>)}</div>
        <p>{group?'同批 20 个考核对象中，3 个连续三年优秀。':'连续两年优秀。员工表现按三年完整记录单列。'}</p>
      </div><div className="rd-chart"><SupportingChart reading={r} index={i} id={id} unit={unit}/></div>
    </div>
    return <div className="rd-pair">
      <div className="rd-chart"><SupportingChart reading={r} index={i} id={id} unit={unit}/></div><Trips id={id}/></div>
  }
  const a=assessment(id,i)
  if(i===4){
    const list=work(id)
    return <div className="rd-pair"><div className="rd-chart">
      <h5>折算饱和度 · 对比部门 119.0%</h5><BarsChart values={list.map(m=>[m.month+' 月',m.rate])} unit="%" baseline={119}/>
      <h5>核准加班</h5><BarsChart values={list.map(m=>[m.month+' 月',m.ot])} unit=" 小时"/>
      {list.length===1&&<p>本月首次入职，仅展示已登记月份。</p>}</div>
      <div className="rd-chart"><h5>工作去向 · 占比 %</h5><Distribution parts={r.effort!}/><p>{r.dimensions[i].proof[2]}</p>
      <p>有效工时 <b>{fmt(list.at(-1)!.hours)} 小时</b>，分母为 {list.at(-1)!.days} 个有效工作日 × 7 小时。</p></div></div>
  }
  if(i===2)return <div className="rd-chart"><SupportingChart reading={r} index={i} id={id} unit={unit}/></div>
  return <div className="rd-chart rd-cycle"><Records rows={a.records}/></div>
}

function Refresh({name,render}:{name:string;render:(alternate:boolean)=>ReactNode}){
  const [state,set]=useState({pending:false,alternate:false,done:false})
  const timer=useRef<ReturnType<typeof setTimeout>>()
  useEffect(()=>()=>clearTimeout(timer.current),[])
  return <>
    <div className="rd-refresh"><small role="status">{state.pending?'智能生成中……':state.done?'洞察已更新':''}</small>
      <button aria-label={name} disabled={state.pending} onClick={()=>{
        set({...state,pending:true})
        timer.current=setTimeout(()=>set({pending:false,alternate:!state.alternate,done:true}),650)
      }}><I k="restore" s={13}/>重新生成</button></div>
    {render(state.alternate)}
  </>
}
function EvidenceGroup({rows,name,copy,watch}:{rows:Row[];name:string;copy:string;watch:string}){
  return <section className="ly-section"><div className="wk-region">
    <h4>{name}</h4>
    <Records rows={rows}/>
    <div className="ly-group-insight"><h5>智询洞察</h5>
      <Refresh name={'重新生成智询洞察 · '+name} render={alternate=><div className="ly-group-copy">
        <p>{alternate?rows[0][1]+'。'+rows[0][2]:copy}</p>
        <p className="hr-insight-attention"><b>关注</b>　{watch}</p>
        <details><summary>核对依据</summary><ul>{rows.map(row=><li key={row[0]}>{row.join('　')}</li>)}</ul></details>
      </div>}/>
    </div>
  </div></section>
}

type CanvasProps={x:Data;id:string;tab:number;goto:(tab:number)=>void;back:()=>void;ask:(q:string)=>void;enter:(path:number[])=>void;tree?:ReactNode;people?:ReactNode}
export function SubjectCanvas({x,id,tab,goto,back,ask,enter,tree,people}:CanvasProps){
  const [full,depth]=useState(false),[hr,role]=useState(false)
  const [company,select]=useState<number>()
  const r=exampleReading(id),i=tab-1,d=r.dimensions[i]
  const emp=!!x.person
  const [source,set]=useState(false)
  function unit(j:number){
    select(j)
  }
  const names:Record<string,string>={'物业管理公司':'物业公司','行政服务公司本级':'行政服务公司'}
  const target=company==null?undefined:units[company],unitIndex=target?x.units.findIndex(u=>u.label===(names[target.name]??target.name)):-1
  const extra=target&&<div className="rd-unit"><b>{target.name}</b>　{target.text.join(' ')}
    {unitIndex>=0&&<button onClick={()=>enter([unitIndex])}>进入{target.name}洞察</button>}<button onClick={()=>select(undefined)}>收起</button></div>
  const title=d?.name??(tab?'全部信息':'概览')
  const panel=(n:number)=>{
    const basis=assessment(id,n),dim=r.dimensions[n]
    return <section key={n} className="rd-all">
      <header><h3>{dim.name}</h3><button onClick={()=>goto(n+1)}>进入分析 <I k="right" s={13}/></button></header>
      <Tags tags={dim.tags} r={r}/><p><Text value={dim.summary}/></p>
      {tab>0&&<><Records rows={basis.records}/><small>{basis.source}　·　{r.date}</small></>}
    </section>
  }
  const a=d&&assessment(id,i)
  const showChart=!emp||i===2||i===4
  const current=r.lead.filter(p=>p.index===i)
  const related=d&&r.dimensions.filter((_,j)=>i!==j)
  return <div className="ix rd-screen"><div className="ix-main"><div className="ix-leader rd-canvas ly" data-dimension={title}>
    <header className="rd-tool"><h3><I k="graph" s={17}/>{title}</h3>
      <small>{r.name}　·　{r.date}</small><button onClick={back}>返回智询洞察</button>
      {d&&<>{[[full,depth,'精简','全面'],[hr,role,'领导视角','人力视角']].map(([active,change,left,right])=>
        <div key={String(left)} className="rd-segment">{[left,right].map((v,j)=><button key={String(v)}
          aria-pressed={!!active===!!j} onClick={()=>(change as (v:boolean)=>void)(!!j)}>{String(v)}</button>)}</div>)}</>}
    </header>
    {emp&&(!d||i===0)&&<div className="rd-person-record">
      <StaffFace x={x} name={r.name}/><div><h3>{r.name}<Tags tags={r.tags} r={r}/></h3>
      <p>{profileFields(x,r).join('　·　')}</p><small>工号 {String(x.person!.基本信息.工号)}　　{String(x.person!.基本信息.单位)}　　{String(x.person!.基本信息.专业??'')}</small></div></div>}
    {!d||!a?<>{r.dimensions.map((_,n)=>panel(n))}{tree}</>:<>
      <div className="canvas-reading" role="region" aria-label={title+' 智询洞察'}>
        <div className="ly-reading" data-specialist="true">
          <Refresh name="重新生成" render={alternate=><>
            <h3>{a.question}</h3>
            <Tags tags={d.tags} r={r} open={()=>set(!source)}/>
            <p><Text value={alternate?d.proof[0]:d.summary}/></p>
            {current.map(p=><p key={p.title}><b>{p.title}　</b><Text value={p.text}/></p>)}
            <p className="hr-insight-attention"><b>关注</b>　{hr?a.limit:d.next}</p></>}/>
          <small aria-label="洞察依据">{a.source}　·　{r.date}</small>
          <div className="rd-links">
            <button onClick={()=>set(!source)}>{source?'收起':'查看'}分析依据</button>
            <button onClick={()=>ask(a.question)}>追问智询 <I k="right" s={12}/></button>
          </div>
          {source&&<Records rows={a.records}/>}
        </div>
      </div>
      {showChart&&<Visual r={r} id={id} index={i} unit={unit}/>}
      {extra}
      <div className="rd-study">
        <EvidenceGroup rows={a.records} name={i===r.dimensions.length-1?'月度比较与工作分布':'任务与记录核对'} copy={plain(a.records.at(-1)!.join('　'))} watch={a.limit}/>
        <section className="rd-evidence"><h4>判断依据</h4>
          {d.proof.map((line,j)=><p key={j}><Text value={line}/></p>)}
          <h4>{hr?'人力部门核查':'下一步安排'}</h4><p>{hr?d.next:a.limit}</p>
          {hr&&<p>核对材料　{a.source}。按个人实际承担的职责和生效期间复核。</p>}
          <div className="rd-links">{related.map(v=><button key={v.name} onClick={()=>goto(r.dimensions.indexOf(v)+1)}>对照{v.name}</button>)}</div>
        </section>
        {full&&<>
          {id==='dept'&&(i===0||i===2)&&<section className="rd-evidence"><h4>所重点工作 · 6 项</h4>
            <Records rows={projects.map(([state,name,detail])=>[name,state,detail])}/></section>}
          {id==='group'&&<section className="rd-evidence"><h4>七个单位分项</h4><Records rows={units.map(u=>[u.name,u.staff+' 人 · 验收 '+u.done+' / '+u.total+' 项',u.text[i===0?0:i===3?1:2]])}/></section>}
          {related.map(v=><section key={v.name} className="ly-section rd-evidence"><h4>关联{v.name}</h4><p><Text value={v.summary}/></p>
            <p>{v.next}</p><button onClick={()=>goto(r.dimensions.indexOf(v)+1)}>查看{v.name}依据</button></section>)}
        </>}
      </div>
      {people}{tree}
    </>}
  </div></div></div>
}
