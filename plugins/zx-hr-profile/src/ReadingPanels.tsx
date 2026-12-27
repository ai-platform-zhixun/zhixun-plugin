import { useState } from 'react'
import { I } from './Charts'
import { Face } from './Face'
import type { Data } from './analysis'
import { type Reading } from './executive-reading'
import { assessment, absence, delivery, roles, travel, work, fmt, type Stack, type Row } from './reading-basis'
import { units, monthly } from './reading-examples'
import { ratings } from './group-insights'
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
  return [...new Set([...r.info,b.职级,b.专业,year&&year+' 入职'].filter(Boolean).map(String))]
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
        <header><h3>{r.name}</h3><Tags tags={r.tags} r={r} open={open}/></header>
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
    id==='staff-gao'&&pt.tag==='兼岗时间冲突'||id==='group'&&r.lead[0].title.includes('已有')?[0,0]:
    data[id??'']?.[i]??[logs.at(-2)?.rate??0,logs.at(-1)?.rate??0]
  const span=Math.max(a,b,1)
  if(id==='group'&&i===4)return <small className="rd-clock">18:20 <i/> 18:44 <I k="right" s={12}/></small>
  return <small>{a>0&&b>0&&<span className="rd-micro" aria-hidden="true">
    <i style={{width:100*a/span+'%'}}/><i style={{width:100*b/span+'%'}}/></span>}{pt.cue}<I k="right" s={13}/></small>
}
export function AnnualReview({rows}:{rows:Row[]}){
  if(!rows.length)return null
  return <div className="rd-annual" role="list" aria-label="年度绩效">
    {rows.map(([year,grade,score])=><div role="listitem" key={year}>
      <span>{year}</span><b data-good={grade==='优秀'}>{grade}</b><span>{score}</span>
    </div>)}
  </div>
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
function GroupPerformance({open}:{open:()=>void}){
  return <div className="rd-chart rd-performance">
    <div className="rd-title"><h5>员工绩效 · 2023—2025 年</h5>
      <button onClick={open}>统计口径 <I k="right" s={12}/></button>
    </div>
    <table aria-label="集团员工连续表现与新人表现">
      <thead><tr><th scope="col">考核范围</th><th scope="col">优秀</th><th scope="col">良好及以上</th></tr></thead>
      <tbody>
        <tr><th scope="row">连续三年</th><td><b>{ratings.excellent} 人</b></td><td><b>{ratings.good} 人</b></td></tr>
        <tr><th scope="row">新人 · 至少一次</th><td><b>{ratings.newExcellent} 人</b></td><td><b>{ratings.newGood} 人</b></td></tr>
      </tbody>
    </table>
    <p>良好及以上含优秀。近三年加入集团 {ratings.newcomers} 人，{ratings.rated} 人有考核记录。</p>
  </div>
}

export function Visual({r,id,index:i,unit,ratingDetails}:{r:Reading;id:string;index:number;unit:(i:number)=>void;ratingDetails:()=>void}){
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
      {group?<GroupPerformance open={ratingDetails}/>:<div className="rd-chart"><h5>部门年度绩效</h5>
        <div className="rd-stages">{['良好','优秀','优秀'].map((x,k)=>
          <div key={k}>{2023+k} 年<b>{x}</b></div>)}</div>
        <p>连续两年优秀。员工表现按三年完整记录单列。</p>
      </div>}
      <div className="rd-chart"><SupportingChart reading={r} index={i} id={id} unit={unit}/></div>
    </div>
    return <div className="rd-pair">
      <div className="rd-chart"><SupportingChart reading={r} index={i} id={id} unit={unit}/></div><Trips id={id}/></div>
  }
  const a=assessment(id,i,r)
  if(i===3&&r.employee)return <div className="rd-chart">
    <AnnualReview rows={r.employee.performance.rows}/>
    <Records rows={a.records.slice(r.employee.performance.rows.length)}/>
  </div>
  if(i===4){
    const list=work(id)
    return <div className="rd-pair"><div className="rd-chart">
      <h5>折算饱和度 · 对比部门 119.0%</h5><BarsChart values={list.map(m=>[m.month+' 月',m.rate])} unit="%" baseline={119}/>
      <h5>核准加班</h5><BarsChart values={list.map(m=>[m.month+' 月',m.ot])} unit=" 小时"/>
      {list.length===1&&<p>本月首次入职，仅展示已登记月份。</p>}</div>
      <div className="rd-chart"><h5>工作去向 · 占比 %</h5><Distribution parts={r.effort!}/><p>{r.dimensions[i].proof[2]}</p>
      <p>有效工时 <b>{fmt(list.at(-1)!.hours)} 小时</b>，分母为 {list.at(-1)!.days} 个有效工作日 × 7 小时。</p></div></div>
  }
  if(i===2)return <div className="rd-chart"><SupportingChart reading={r} index={i} id={id} unit={unit}/>
    {!!r.employee?.feedback.length&&<p><b>360 反馈</b>　{r.employee.feedback[0][1]}。{r.employee.feedback[0][2]}。</p>}
  </div>
  return <div className="rd-chart rd-cycle"><Records rows={a.records}/></div>
}
