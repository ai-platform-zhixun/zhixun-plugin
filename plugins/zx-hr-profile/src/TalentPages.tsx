import {WorkbenchZoom} from './WorkbenchZoom'
import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Button } from './ui'
import { I } from './Charts'
import { TalentComparison, comparisonViews } from './TalentComparison'
import { choosePeople, comparisonLimit, findPeople, inside, sameTag, tagFields, talentIndex,
  type Field, type Tag, type Talent, type TalentApp, type TalentMember } from './talent'

type Props={
  app:TalentApp;change:(app:TalentApp)=>void;directory:TalentMember[];path:number[]
  employee?:TalentMember;revision:string;date:string;back:()=>void;backLabel?:string
}
const pageSize=10
const fieldIcon=['tag','work','layers','medal','calendar']
const format=(n:number)=>n.toLocaleString('zh-CN')

function Filters({items,selected,toggle}:{items:Talent[];selected:Tag[];toggle:(tag:Tag)=>void}){
  const [field,select]=useState<Field>('登记技能')
  const [text,type]=useState('')
  const list=useRef<HTMLDivElement>(null)
  const groups=useMemo(()=>{
    const counts=new Map<Field,Map<string,number>>(tagFields.map(k=>[k,new Map()]))
    for(const item of items)for(const {kind,label} of item.tags){
      const group=counts.get(kind)!
      group.set(label,(group.get(label)??0)+1)
    }
    return counts
  },[items])
  const current=groups.get(field)?.size?field:tagFields.find(k=>groups.get(k)?.size)??field
  const matches=[...groups.get(current)!].filter(([label])=>label.toLowerCase().includes(text.trim().toLowerCase()))
    .sort(([a,x],[b,y])=>y-x||a.localeCompare(b,'zh-CN'))
  useEffect(()=>{list.current?.scrollTo(0,0)},[text,current])
  return <aside className="ta-filter ta-panel" aria-label="标签筛选">
    <div className="ta-heading"><I k="tag"/><h2>筛选标签</h2></div>
    <div className="ta-fields">{tagFields.map((key,i)=>
      <button key={key} disabled={!groups.get(key)?.size} aria-pressed={current===key} onClick={()=>{select(key);type('')}}>
        <I k={fieldIcon[i]} s={16}/>{key}
      </button>)}</div>
    <div className="ta-box"><I k="search" s={17}/>
      <input type="search" aria-label="搜索标签" placeholder={'搜索'+current} value={text} onChange={e=>type(e.target.value)}/>
    </div>
    <div className="ta-caption"><span>{current} · {matches.length} 项</span><span>人数</span></div>
    <div className="ta-options" ref={list}>
      {matches.map(([label,n])=>{
        const tag={kind:current,label}
        const active=selected.some(v=>sameTag(v,tag))
        return <button key={label} aria-label={label} aria-pressed={active} onClick={()=>toggle(tag)}>
          <span className="ta-mark">{active&&<I k="check" s={13}/>}</span>
          <span>{label}</span><small>{n}</small>
        </button>
      })}
      {!matches.length&&<p className="ta-hint">{text?'没有匹配的标签':'当前范围暂无登记'}</p>}
    </div>
  </aside>
}

function Evidence({item,selected}:{item:Talent;selected:Tag[]}){
  const [expanded,set]=useState(false)
  const hits=selected.filter(tag=>item.tags.some(t=>sameTag(tag,t)))
  const labels=selected.length?hits.map(t=>t.label):item.skills
  if(!labels.length)return <span className="ta-hint">未登记</span>
  const limit=selected.length?4:2
  return <div className="ta-labels">
    {labels.slice(0,expanded?undefined:limit).map((label,i)=>
      <span className={selected.length?'ta-hit':''} key={i} title={hits[i]?.kind}>{label}</span>)}
    {labels.length>limit&&<button aria-label={(expanded?'收起':'展开')+item.member.name+'的标签'}
      onClick={()=>set(!expanded)}>{expanded?'收起':'+'+(labels.length-limit)}</button>}
  </div>
}

export function TalentPages({app,change,directory,path,employee,revision,date,back,backLabel}:Props){
  const [team,expandScope]=useState(false)
  const personal=!!employee&&!team
  const base=employee?.path??path
  const [scope,setScope]=useState(base)
  const [tags,select]=useState<Tag[]>([])
  const [text,search]=useState('')
  const [any,setAny]=useState(false)
  const [view,setView]=useState(0)
  const [side,show]=useState<number>()
  const [ids,pick]=useState<string[]>(()=>employee&&!employee.record?.review?[employee.id]:[])
  const [page,go]=useState(0)
  const reduce=useReducedMotion()
  const table=useRef<HTMLDivElement>(null)
  const allowed=useMemo(()=>directory.filter(m=>inside(m,base)&&(!personal||m.id===employee?.id)),[directory,base,personal,employee])
  const units=new Map(allowed.map(m=>[m.path[0],m.unit]))
  const departments=new Map(allowed.filter(m=>m.path[0]===scope[0]).map(m=>[m.path[1],m.department]))
  const items=useMemo(()=>talentIndex(allowed,scope),[allowed,scope])
  const selected=choosePeople(ids,items)
  const people=selected.map(id=>items.find(t=>t.member.id===id)!)
  const results=useMemo(()=>findPeople(items,text,tags,any)
    .sort((a,b)=>Number(!a.skills.length)-Number(!b.skills.length)),[items,text,tags,any])
  const pages=Math.max(1,Math.ceil(results.length/pageSize))
  const index=Math.min(page,pages-1)
  const rows=results.slice(index*pageSize,index*pageSize+pageSize)
  const reset=()=>{search('');select([]);go(0);setAny(false)}
  const move=(path:number[])=>{setScope(path);pick([]);reset();setView(0)}
  const toggle=(tag:Tag)=>{
    select(tags.some(t=>sameTag(t,tag))?tags.filter(t=>!sameTag(t,tag)):[...tags,tag])
    go(0)
  }
  const mark=(id:string)=>pick(selected.includes(id)?selected.filter(key=>key!==id):choosePeople([...selected,id],items))
  useEffect(()=>{table.current?.scrollTo(0,0)},[index,tags,scope,text,any])
  const context=personal?employee.name:scope.length===2?departments.get(scope[1]):units.get(scope[0])??'集团全员'
  const compare=app==='人才对比'
  return <motion.main aria-label={app} className="ta-work" lang="zh-CN" data-compare={compare} initial={reduce?false:{opacity:0}} animate={{opacity:1}} transition={{duration:.14}}>
    <header className="ta-top">
      <button className="ta-back" onClick={compare?()=>change('标签找人'):back}>
        <I k="back" s={17}/>{compare?'返回标签找人':backLabel??'返回画像'}
      </button>
      <h1>{app}</h1>
      {compare&&people.length>=2&&<div className="ta-rule tc-tabs" aria-label="对比视图">
        {comparisonViews.map((label,i)=><button key={label} aria-pressed={i===view} onClick={()=>setView(i)}>{label}</button>)}
      </div>}
      {compare&&people.length>=2&&people.length<comparisonLimit&&<button className="tc-add" onClick={()=>show(people.length)}>
        <I k="add" s={17}/>添加人员
      </button>}
      <div className="ta-scope">
        <I k="org" s={17}/>
        {personal?<><strong>{context} · 本人</strong>
          <Button variant="outline" onClick={()=>{expandScope(true);reset()}}>在本部门选人</Button></>:
          compare||base.length===2?<strong>{context}</strong>:<>
          {base.length===0?<select aria-label="选择单位" value={scope[0]??''} onChange={e=>move(e.target.value===''?[]:[Number(e.target.value)])}>
            <option value="">集团全员</option>{[...units].map(([id,title])=><option key={id} value={id}>{title}</option>)}
          </select>:<strong>{units.get(base[0])}</strong>}
          {scope.length>0&&<select aria-label="选择部门" value={scope[1]??''}
            onChange={e=>move(e.target.value===''?[scope[0]]:[scope[0],Number(e.target.value)])}>
            <option value="">全部部门</option>{[...departments].map(([id,title])=><option key={id} value={id}>{title}</option>)}
          </select>}
        </>}
        <span className="ta-date"><I k="calendar" s={16}/>{date}</span>
      </div>
      {backLabel&&<WorkbenchZoom/>}
    </header>
    {compare?<TalentComparison items={items} people={people} pick={pick} date={date} revision={revision} tags={tags}
        view={view} personal={personal} side={side} show={show}/>:
    <div className="ta-split">
      <Filters key={JSON.stringify([scope,personal])} items={items} selected={tags} toggle={toggle}/>
      <section className="ta-panel ta-results">
        <div className="ta-actions">
          <h2 aria-live="polite">找到 <b>{format(results.length)}</b> 人</h2>
          <div className="ta-box"><I k="search" s={18}/>
            <input type="search" value={text} aria-label="查找员工" placeholder="搜索姓名、部门、岗位或技能" onChange={e=>{search(e.target.value);go(0)}}/>
          </div>
          <div className="ta-rule" aria-label="匹配条件">{['满足全部','满足任一'].map((s,i)=>
            <button key={s} aria-pressed={any===!!i} onClick={()=>{setAny(!!i);go(0)}}>{s}</button>)}</div>
        </div>
        {!!(tags.length||text)&&<div className="ta-picked">
          {tags.map(t=><button key={t.kind+t.label} aria-label={'移除'+t.label} onClick={()=>toggle(t)}>{t.label}<I k="x" s={14}/></button>)}
          <button className="ta-reset" onClick={reset}>清空条件</button>
        </div>}
        <div className="ta-scroll" ref={table}>
          <table aria-label="匹配人员"><thead><tr><th>选择员工</th><th>单位 / 部门</th><th>岗位 / 职级</th>
            <th>{tags.length?'命中标签':'登记技能'}</th><th>专业方向 / 重点工作</th></tr></thead>
            <tbody>{rows.map(item=>{
              const m=item.member
              const checked=selected.includes(m.id)
              return <tr key={m.id} data-selected={checked}>
                <td><label><input type="checkbox" checked={checked} disabled={m.record?.review||(!checked&&selected.length===comparisonLimit)}
                  onChange={()=>mark(m.id)} aria-label={'选择'+m.name+' · '+m.department}/>
                  <strong>{m.name}</strong></label>{m.record?.review&&<small>同名待核</small>}</td>
                <td>{m.department}<small>{m.unit}</small></td>
                <td>{item.role??item.grade??'未登记'}{item.role&&<small>{item.grade??'职级未登记'}</small>}</td>
                <td><Evidence key={JSON.stringify(tags)} item={item} selected={tags}/></td>
                <td>{item.area??item.work??'未登记'}{item.area&&item.work&&<small>{item.work}</small>}</td>
              </tr>
            })}</tbody>
          </table>
          {!results.length&&<div className="ta-empty"><I k="search" s={30}/><h3>没有符合条件的员工</h3>
            <p>可移除部分标签，或改用“满足任一”。</p><Button variant="outline" onClick={reset}>重置筛选</Button></div>}
        </div>
        <footer className="ta-footer">
          <div className="ta-pair"><span>已选 {people.length} / {comparisonLimit}</span>
            {people.map(({member:m})=><button key={m.id} aria-label={'取消选择'+m.name} title={m.unit+' · '+m.department}
              onClick={()=>mark(m.id)}>{m.name}<I k="x" s={14}/></button>)}
            <Button disabled={people.length<2} onClick={()=>{setView(0);change('人才对比')}}><I k="compare" s={18}/>人才对比</Button>
          </div>
          {pages>1&&<div className="ta-pages">
            <button disabled={!index} onClick={()=>go(index-1)} aria-label="上一页"><I k="back" s={17}/></button>
            <span>{index+1} / {pages}</span>
            <button disabled={index+1===pages} onClick={()=>go(index+1)} aria-label="下一页"><I k="right" s={17}/></button>
          </div>}
        </footer>
      </section>
    </div>}
  </motion.main>
}
