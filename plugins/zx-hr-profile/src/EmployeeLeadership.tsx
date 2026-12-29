import type { ReactNode } from 'react'
import type { EmployeeReading } from './employee-reading'
import { I } from './Charts'
import { skillTitle } from './employee-cards'
type Detail={x:EmployeeReading}
type Props=Detail&{open:(tab:number)=>void}
type Reference={count:number;value:string|number|null}

function GroupValue({group}:{group:Reference}){
  return <td title={group.count?'含本人，共 '+group.count+' 人':'缺少可比记录'}>
    {group.value==null?(group.count?'仅 '+group.count+' 人':'—'):<>
      {typeof group.value==='number'?+group.value.toFixed(2):group.value} <small>{group.count} 人</small></>}
  </td>
}

function Bench({title,sub,children,more}:{title:string;sub:string;children:ReactNode;more?:()=>void}){
  return <section className="ex-bench">
    {more?<button onClick={more} type="button"><strong>{title}</strong><small>{sub}</small><I k="right" s={15}/></button>:
      <h4>{title}<small>{sub}</small></h4>}
    <table aria-label={title}>
      <thead><tr><th scope="col">项目</th><th scope="col">本人</th><th scope="col">部门中位</th><th scope="col">公司中位</th></tr></thead>
      <tbody>{children}</tbody>
    </table>
  </section>
}

export function Benchmarks({x,open,show}:Detail&{open:Props['open'];show?:'skills'|'ratings'}){
  const {comparisons,ratings,cycle,skills}=x.overview
  const rows=show==='skills'?skills:show==='ratings'?[]:comparisons.slice(0,4)
  if(!rows.length&&(show==='skills'||!ratings.length))return <p className="ex-muted">暂缺可比的登记或同轮评价。</p>
  return <div className="ex-benchmarks">
    {!!rows.length&&<Bench title="技能水平" sub="本人登记 · 同一技能登记者" more={show?undefined:()=>open(3)}>
      {rows.map(r=><tr key={r.name}><th scope="row">{skillTitle(r.name)}</th><td>{r.level}</td>
        <GroupValue group={r.team}/><GroupValue group={r.company}/></tr>)}
    </Bench>}
    {show!=='skills'&&ratings.length>0&&<Bench title="同事评价" sub={cycle+' · 5 分制'} more={show?undefined:()=>open(4)}>
      {ratings.map(r=><tr key={r.name}><th scope="row">{r.name}</th>
        <td><span className="ex-score"><span style={{width:r.own*20+'%'}}/>{r.own.toFixed(1)}</span></td>
        <GroupValue group={r.team}/><GroupValue group={r.company}/></tr>)}
    </Bench>}
  </div>
}
