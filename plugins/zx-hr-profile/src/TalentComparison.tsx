import {useEffect,useRef,useState} from 'react'
import { I } from './Charts'
import { Button } from './ui'
import { request } from './Scope'
import studio from './employee-studio.png'
import { choosePeople, factsFor, findPeople, type Tag, type Talent, type TalentFacts } from './talent'
import { TalentOverview, TalentDetails, TalentSides } from './TalentOverview'

type Props={items:Talent[];people:Talent[];pick:(ids:string[])=>void;date:string;revision:string;tags:Tag[];view:number;personal:boolean;side?:number;show:(n?:number)=>void}
export const comparisonViews=['并排图表','合并图表','逐项对比','只看差异']
const slots=['员工甲','员工乙','员工丙','员工丁']

function Candidates({items,selected,onPick}:{items:Talent[];selected:string[];onPick:(id:string)=>void}){
  const [query,search]=useState('')
  const [limit,more]=useState(24)
  const found=findPeople(items,query,[],false)
  const list=useRef<HTMLDivElement>(null)
  return <>
    <div className="ta-box"><I k="search" s={18}/><input type="search" aria-label="搜索对比人员"
      value={query} placeholder="搜索姓名、部门、岗位或技能"
      onChange={e=>{search(e.target.value);more(24);list.current?.scrollTo(0,0)}}/></div>
    <div className="ta-choices" ref={list}>
      {found.slice(0,limit).map(({member:m,role,grade})=>
        <button key={m.id} disabled={selected.includes(m.id)||m.record?.review} onClick={()=>onPick(m.id)}>
          <strong>{m.name}</strong><span>{m.unit} · {m.department}<small>{[role,grade,m.record?.number].filter(Boolean).join(' · ')}</small></span>
          {selected.includes(m.id)?'已选':m.record?.review?'同名待核':<I k="add" s={17}/>}
        </button>)}
      {!found.length&&<p className="ta-hint">没有符合条件的员工，请更换关键词。</p>}
      {found.length>limit&&<Button variant="ghost" onClick={()=>more(limit+24)}>加载更多（还有 {found.length-limit} 人）</Button>}
    </div>
  </>
}

function Picker({side,close,...rest}:Parameters<typeof Candidates>[0]&{side:number;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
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
      <Candidates {...rest}/>
    </section>
  </dialog>
}

function Portrait({index,name}:{index?:number;name:string}){
  if(index===undefined||!Number.isInteger(index)||index<0||index>=24)return <span className="tc-initial">{name.slice(0,1)}</span>
  return <span className="tc-photo"><img alt="" src={studio} draggable={false}
    style={{left:-(index%6)*100+'%',top:0,transform:'translateY('+(-25*Math.floor(index/6))+'%)'}}/></span>
}

export function TalentComparison({items,people,pick,date,revision,tags,view,personal,side,show}:Props){
  const [attempt,retry]=useState(0)
  const [report,update]=useState<{key:string;facts?:TalentFacts[]}>()
  const ids=people.map(t=>t.member.id)
  const key=JSON.stringify([revision,date,ids,attempt])
  const ready=report?.key===key?report:undefined
  // Directory projections may be recreated by the host on every render.
  // The four stable directory references prevent unrelated re-fetches.
  const [a,b,c,d]=people.map(t=>t.member)
  useEffect(()=>{
    if(!a||!b)return
    const controller=new AbortController()
    const {signal}=controller
    const read=async (member:typeof a)=>{
      const data=await request({employee:member.id},signal,true)
      return factsFor(data,member,{date,revision})
    }
    Promise.all([a,b,c,d].filter(Boolean).map(read)).then(facts=>{
      if(!signal.aborted)update({key,facts})
    }).catch(()=>{
      if(!signal.aborted){update({key});controller.abort()}
    })
    return ()=>controller.abort()
  },[a,b,c,d,key,date,revision])
  function select(id:string){
    if(ids.includes(id))return
    const next=ids.slice()
    next[side??next.length]=id
    pick(choosePeople(next,items))
    update(undefined)
    show(undefined)
  }
  const count=people.length
  const headers=<div className="tc-people" data-count={Math.max(2,count)}>
      {slots.slice(0,Math.max(count,2)).map((label,i)=>{
        const item=people[i],m=item?.member
        const f=ready?.facts?.[i]
        return <div key={label} data-person={i} className={'tc-person'+(m?'':' tc-vacant')}>
          <button className="ta-person" aria-label={label} title={m?'更换'+m.name:'选择'+label}
            disabled={personal||i>count} onClick={()=>show(i)}>
            {m?<><Portrait index={f?.portrait} name={m.name}/>
              <span className="tc-identity">
                <span><strong>{m.name}</strong>{item.grade&&<small>{item.grade}</small>}</span>
                <span>{[item.role,m.department].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="tc-change">更换</span></>:<><I k="add" s={20}/>选择{label}</>}
          </button>
          {m&&!personal&&<button className="tc-remove" aria-label={'移除'+m.name} title="移除" onClick={()=>{
            update(undefined);pick(ids.filter(id=>id!==m.id))
          }}><I k="x" s={17}/></button>}
        </div>
      })}
    </div>
  const dialog=side!==undefined&&<Picker items={items} side={side} selected={ids} onPick={select} close={()=>show(undefined)}/>
  if(count>=2&&view===0&&ready?.facts)return <section className="tc-paired" key={key} aria-label="并排图表"
    style={{gridTemplateColumns:'repeat('+count+', minmax(320px,1fr))'}}>
    {headers}
    <TalentSides people={people} facts={ready.facts}/>
    {dialog}
  </section>
  return <section className="tc-board" aria-label="人才对比工作区">
    {headers}
    {count<2?personal?<div className="ta-panel ta-empty"><I k="people" s={36}/><h3>点击“在本部门选人”添加同事</h3></div>:
      <div className="ta-panel tc-start">
        <div><h2>{count?'再选一位员工':'选择对比人员'}</h2><span>可同时对比 2 至 4 人</span></div>
        <Candidates items={items} selected={ids} onPick={select}/>
      </div>:
      !ready?<div className="ta-panel ta-empty" role="status">正在读取 {count} 份员工画像</div>:
      !ready.facts?<div className="ta-panel ta-empty" role="alert">
        画像暂时无法核对。若资料已更新，请返回工作台重新选择。
        <Button variant="outline" onClick={()=>retry(n=>n+1)}>重新读取</Button>
      </div>:view===1?<TalentOverview key={key} people={people} facts={ready.facts}/>:
        <TalentDetails key={key+view} people={people} facts={ready.facts} tags={tags} diff={view===3}/>}
    {dialog}
  </section>
}
