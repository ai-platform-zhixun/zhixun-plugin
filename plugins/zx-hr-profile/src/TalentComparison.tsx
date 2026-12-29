import {useEffect,useRef,useState, type ReactNode} from 'react'
import { I } from './Charts'
import { Button } from './ui'
import { request } from './Scope'
import { choosePair, commonPeriod, factsFor, findPeople, sameTag, splitSkills,
  type Tag, type Talent, type TalentFacts } from './talent'

type Props={items:Talent[];pair:Talent[];pick:(ids:string[])=>void;date:string;revision:string;tags:Tag[];back:()=>void;personal:boolean}
const slots=['员工甲','员工乙']
function Picker({items,side,other,onPick,close}:{items:Talent[];side:number;other?:string;onPick:(id:string)=>void;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  const [query,search]=useState('')
  const [limit,more]=useState(24)
  const found=findPeople(items,query,[],false)
  useEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    dialog.querySelector('input')?.focus()
    return ()=>dialog.close()
  },[])
  return <dialog ref={ref} className="ta-dialog" aria-label={'选择'+slots[side]} onCancel={close}
    onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <section>
      <div className="ta-heading"><h2>选择{slots[side]}</h2><button aria-label="关闭选人" onClick={close}><I k="x"/></button></div>
      <div className="ta-box"><I k="search" s={18}/><input type="search" aria-label="搜索对比人员"
        value={query} placeholder="搜索姓名、部门、岗位或技能" onChange={e=>{search(e.target.value);more(24)}}/></div>
      <div className="ta-choices">
        {found.slice(0,limit).map(({member:m,role,grade})=>
          <button key={m.id} disabled={other===m.id||m.record?.review} onClick={()=>onPick(m.id)}>
            <strong>{m.name}</strong><span>{m.unit} · {m.department}<small>{[role,grade,m.record?.number].filter(Boolean).join(' · ')}</small></span>
            {other===m.id?'已选':m.record?.review?'同名待核':<I k="right" s={17}/>}
          </button>)}
        {!found.length&&<p className="ta-hint">没有符合条件的员工，请更换关键词。</p>}
        {found.length>limit&&<Button variant="ghost" onClick={()=>more(limit+24)}>加载更多（还有 {found.length-limit} 人）</Button>}
      </div>
    </section>
  </dialog>
}

function Chips({values}:{values:string[]}){
  return <div className="ta-labels">{values.map(v=><span key={v}>{v}</span>)}</div>
}
function Values({list}:{list:string[]}){
  return list.length?<Chips values={list}/>:<span className="ta-hint">无</span>
}
type Row={title:string;common:boolean;cells:ReactNode[]}
const empty=<span className="ta-hint">未登记</span>
function ComparisonRows({pair,tags,facts,diff}:{pair:Talent[];tags:Tag[];facts:TalentFacts[];diff:boolean}){
  const [a,b]=facts
  const month=commonPeriod(a.hours,b.hours)
  const skills=splitSkills(pair[0],pair[1])
  const bothDeclared=pair.every(t=>t.skills.length>0)
  const rows:Row[]=[]
  function row(title:string,values:(string|undefined)[]){
    rows.push({title,common:values[0]===values[1],cells:values.map(s=>s||empty)})
  }
  const hit=pair.map(t=>tags.filter(tag=>t.tags.some(v=>sameTag(tag,v))).map(tag=>tag.label))
  if(tags.length)rows.push({title:'命中标签',cells:hit.map((list,i)=><Values list={list} key={i}/>),common:hit[0].join()===hit[1].join()})
  row('所在单位',pair.map(t=>t.member.unit))
  row('所属部门',pair.map(t=>t.member.department))
  row('当前岗位',pair.map(t=>t.role))
  row('职级',pair.map(t=>t.grade))
  row('从业年限',facts.map(t=>t.experience))
  row('现岗年限',facts.map(t=>t.tenure))
  row('专业方向',pair.map(t=>t.area))
  row('重点工作',pair.map(t=>t.work))
  if(bothDeclared){
    if(!diff)rows.push({title:'共同登记技能',common:true,cells:[<Values list={skills.both} key="skills"/>]})
    rows.push({title:'各自登记技能',common:!skills.left.length&&!skills.right.length,
      cells:[skills.left,skills.right].map((list,i)=><Values key={i} list={list}/>)})
  }else rows.push({title:'登记技能',common:pair.every(t=>!t.skills.length),cells:pair.map(({skills},i)=>skills.length?<Chips values={skills} key={i}/>:empty)})
  const standards=facts.map(f=>f.performance?.standard||(f.registered?'花名册登记':undefined))
  row(a.year+' 年考核',facts.map((f,i)=>{
    const grade=f.performance?.result??f.registered
    if(!grade)return
    const period=f.performance?.period
    return [grade,period&&period!=='现岗'?period:'',standards[i]!==standards[1-i]?standards[i]:null].filter(Boolean).join(' · ')
  }))
  if(month)row(month+' 饱和度',facts.map(t=>t.hours.get(month)!.toFixed(1)+'%'))
  else rows.push({title:'工作饱和度',common:true,cells:['暂无双方均有记录的月份']})
  const visible=rows.filter(r=>!diff||!r.common)
  return <>
    {visible.map(r=><tr key={r.title} data-common={r.common}>
      <th scope="row">{r.title}</th>
      {r.cells.map((content,i)=><td colSpan={r.cells.length===1?2:1} key={i}>{content}</td>)}
    </tr>)}
    {!visible.length&&<tr><td colSpan={3}>有记录的项目均相同。</td></tr>}
  </>
}

export function TalentComparison({items,pair,pick,date,revision,tags,back,personal}:Props){
  const [side,show]=useState<number>()
  const [diff,only]=useState(false)
  const [attempt,retry]=useState(0)
  const [report,update]=useState<{key:string;facts?:TalentFacts[]}>()
  const ids=pair.map(t=>t.member.id)
  const key=JSON.stringify([revision,date,ids,attempt])
  const ready=report?.key===key?report:undefined
  const first=pair[0]?.member,second=pair[1]?.member
  useEffect(()=>{
    if(!first||!second||first.id===second.id)return
    const controller=new AbortController()
    const {signal}=controller
    const read=async (member:typeof first)=>{
      const data=await request({employee:member.id},signal,true)
      return factsFor(data,member,{date,revision})
    }
    Promise.all([read(first),read(second)]).then(facts=>{
      if(!signal.aborted)update({key,facts})
    }).catch(()=>{
      if(!signal.aborted){update({key});controller.abort()}
    })
    return ()=>controller.abort()
  },[first,second,key,date,revision])
  function select(id:string){
    if(side===undefined||ids[1-side]===id)return
    if(ids[side]===id){show(undefined);return}
    const next=ids.slice()
    next[side]=id
    pick(choosePair(next,items))
    update(undefined)
    show(undefined)
  }
  return <section className="ta-panel ta-comparison">
    <div className="ta-actions">
      <h2>并排核对</h2>
      <div className="ta-rule">
        <button aria-pressed={!diff} onClick={()=>only(false)}>全部项目</button>
        <button aria-pressed={diff} onClick={()=>only(true)}>只看差异</button>
      </div>
      <Button variant="outline" onClick={back}><I k="tag" s={17}/>重新选人</Button>
    </div>
    <div className="ta-scroll">
      <table aria-label="员工对比明细">
        <thead><tr><th>核对项</th>{slots.map((label,i)=>{
          const m=pair[i]?.member
          return <th key={label} scope="col">
            <button className="ta-person" aria-label={label} disabled={personal||(!first&&i===1)} onClick={()=>show(i)}>
              <span className="ta-person-icon"><I k={m?'user':'add'} s={23}/></span>
              <strong>{m?.name??'选择'+label}</strong>
              {m&&!personal&&<span>更换<I k="right" s={15}/></span>}
            </button>
          </th>
        })}</tr></thead>
        <tbody>
          {pair.length<2?<tr><td colSpan={3}>
            <div className="ta-empty"><I k="compare" s={38}/>
              <h3>{personal?'请先选择本部门范围':pair.length?'再选择一位员工':'选择两位员工进行对比'}</h3>
              <p>核对岗位经历、技能、重点工作、年度考核与工作投入。</p>
              {!personal&&<Button onClick={()=>show(pair.length)}><I k="add" s={17}/>选择{slots[pair.length]}</Button>}
            </div>
          </td></tr>:!ready?<tr><td colSpan={3}><div className="ta-empty" role="status">正在核对两份员工画像</div></td></tr>:
          !ready.facts?<tr><td colSpan={3}><div className="ta-empty" role="alert">
            两份画像暂时无法核对。请重试，若人员或数据已变更，请返回工作台重新选择。
            <Button variant="outline" onClick={()=>retry(n=>n+1)}>重新读取</Button>
          </div></td></tr>:
          <ComparisonRows tags={tags} pair={pair} facts={ready.facts} diff={diff}/>}
        </tbody>
      </table>
    </div>
    <div className="ta-note">技能按花名册登记列示，未登记不代表不具备。工作饱和度按双方最近一个可比月份的核实工时与净应出勤工时计算。</div>
    {side!==undefined&&<Picker items={items} side={side} other={ids[1-side]} onPick={select} close={()=>show(undefined)}/>}
  </section>
}
