import { net, latestFlow, groupMonth, techMonth } from './personnel-rollup.ts'
import { useState } from 'react'
import { GroupTitle } from './GroupTitle'
import { Tags } from './InsightSignals'
export { Tags }
import { I } from './Charts'
import { Face } from './Face'
import type { Data } from './analysis'
import { type Reading } from './executive-reading'
import { assessment, absence, roles, travel, work, fmt, type Stack, type Row } from './reading-basis'
import { units, monthly } from './reading-examples'
import { ratings } from './group-insights'
import { History, SupportingChart, BarsChart } from './ReadingVisuals'

export function Text({value}:{value:string}){
  return <>{value.split('*').map((s,i)=>i%2?<strong key={i}>{s}</strong>:s)}</>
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
export function ProfileTop({x,r,id,open,basic}:{x:Data;r:Reading;id?:string;open:(s:string)=>void;basic:()=>void}){
  const group=id==='group',division=group||id==='dept'
  const meta=group?[['核定编制','1,556 人'],['年内净增',net+' 人'],['月末在岗','1,430 人'],['在岗率','93.3%']]:
    [['负责人','林嘉宁'],['分管领导','周明远'],['专业组','4 个'],['业务一线','44 人']]
  return <>
    {group && <GroupTitle/>}
    <div className="rd-top" data-group={group} data-person={!!x.person}>
    <div className="rd-profile">
      {x.person ? <button className="rd-open-person" aria-label="查看员工基本资料" onClick={basic}><StaffFace x={x} name={r.name}/></button> :
        !group && <span className="rd-mark"><I k="org" s={38}/></span>}
      <div className="rd-identity">
        {!group && <h3>{r.name}</h3>}
        <div className="rd-meta">{division?meta.map(([k,v])=><span key={k}>{k} <strong>{v}</strong></span>):
          profileFields(x,r).map((s,i)=><span key={i}>{s}</span>)}
        </div>
      </div>
      <Tags id={id} r={r} open={open}/>
    </div>
    </div>
  </>
}

export function Cue({r,i,id}:{r:Reading;i:number;id?:string}){
  const pt=r.lead[i]
  const data:Record<string,number[][]>={
    group:[[38,36],[15,12],[3000,3720],[5,8],[0,0]],dept:[[5,4],[2,4],[groupMonth.rate,techMonth.rate],[22,18],[0,0]]
  }
  const logs=id&&pt.index===4?work(id):[]
  const [a,b]=id==='dept'&&r.lead[1].index===2?[[6,4],[9,11],[0,0],[groupMonth.rate,techMonth.rate],[22,18]][i]:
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
      <p>{group?latestFlow:'本月净增 2 人，一线增加 3 人，技术管理组减少 1 人。'}</p>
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
      <h5>折算饱和度 · 对比部门 {techMonth.rate}%</h5><BarsChart values={list.map(m=>[m.month+' 月',m.rate])} unit="%" baseline={techMonth.rate}/>
      <h5>核准加班</h5><BarsChart values={list.map(m=>[m.month+' 月',m.ot])} unit=" 小时"/>
      {list.length===1&&<p>本月首次入职，仅展示已登记月份。</p>}</div>
      <div className="rd-chart"><h5>工作去向 · 占比 %</h5><Distribution parts={r.effort!}/><p>{r.dimensions[i].proof[2]}</p>
      <p>有效工时 <b>{fmt(list.at(-1)!.hours)} 小时</b>，实际出勤 {list.at(-1)!.days} 个工作日。</p></div></div>
  }
  if(i===2)return <div className="rd-chart"><SupportingChart reading={r} index={i} id={id} unit={unit}/>
    {!!r.employee?.feedback.length&&<p><b>360 反馈</b>　{r.employee.feedback[0][1]}。{r.employee.feedback[0][2]}。</p>}
  </div>
  return <div className="rd-chart rd-cycle"><Records rows={a.records}/></div>
}
