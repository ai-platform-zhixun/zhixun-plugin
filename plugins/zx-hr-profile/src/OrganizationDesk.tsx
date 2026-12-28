import { useState } from 'react'
import { I } from './Charts'
import { Button, Card } from './ui'
import { organizationBranches, type Branch } from './directory-tree'
import type { Data } from './analysis'

// The entry screen is a picker. Leave measures and comparisons in the selected profile.
type Enter = (path:number[]) => void
type Props = { x:Data; enter:Enter }

function ProfileLink({name,path,enter,root=false}:{name:string;path:number[];enter:Enter;root?:boolean}) {
  const action = path.length ? '查看'+name+'画像' : '查看集团画像'
  return <button type="button" className={root?'hp-enter':path.length===1?'hp-unit-title':'hp-dept'}
    onClick={()=>enter(path)} title={name} aria-label={action} data-dept={path[1]}>
    {root && <I k="org" s={23}/>}
    <strong>{name}</strong>
    {root && <b>进入画像</b>}<I k="right" s={root?19:17}/>
  </button>
}

function Departments({branch,enter}:{branch:Branch;enter:Enter}) {
  return <div className="hp-departments">
    {branch.departments.map(d=><ProfileLink key={d.index} name={d.label!} path={[branch.index,d.index]} enter={enter}/>)}
    {!branch.departments.length && <p>暂无已登记部门</p>}
  </div>
}

function Navigator({branches,active,choose,enter,search}:{
  branches:Branch[];active?:number;choose:(i:number|undefined)=>void;enter:Enter;search:boolean
}) {
  const [expanded,expand]=useState<number>()
  return <aside className="hp-tree" aria-label="组织导航">
    <button className="hp-tree-root" onClick={()=>enter([])} aria-label="从导航查看集团画像">
      <I k="org"/>大连商品交易所集团<I k="right" s={17}/>
    </button>
    {branches.map(branch=>{
      const {index,label}=branch
      const selected=active===index&&!search
      const open=expanded===index&&selected
      return <div className="hp-tree-group" key={index}>
        <div data-open={selected}>
          {!search && <button type="button" className="hp-tree-toggle" aria-expanded={open} aria-label={(open?'收起':'展开')+label+'部门'}
            onClick={()=>{choose(index);expand(open?undefined:index)}}><I k={open?'arrow':'right'} s={19}/></button>}
          <button onClick={()=>{expand(undefined);choose(index)}} aria-pressed={selected} aria-label={label} aria-controls="hp-department-list">{label}<I k="right" s={16}/></button>
        </div>
        {open && <div className="hp-tree-list">{branch.departments.map(d=><button className="hp-tree-dept" key={d.index}
          onClick={()=>enter([index,d.index])} aria-label={'从导航查看'+d.label+'画像'}>
          {d.label}<I k="right" s={16}/>
        </button>)}</div>}
      </div>
    })}
  </aside>
}

export function OrganizationDesk({x,enter}:Props) {
  const [query,search]=useState('')
  const [tree,showTree]=useState(false)
  const [active,setActive]=useState<number|undefined>(()=>organizationBranches(x,'')[0]?.index)
  function choose(i:number|undefined){search('');setActive(i)}
  const branches=organizationBranches(x,query)
  const searching=!!query.trim()
  const selected=tree && !searching ? branches.find(b=>b.index===active) : undefined
  const shown=selected?[selected]:branches
  const grouped=!selected&&!searching

  return <Card className="hp-directory hp-picker">
    <header>
      <h2>选择组织</h2>
      <div className="hp-modes" role="group" aria-label="组织选择方式">
        <button aria-pressed={!tree} onClick={()=>showTree(false)}><I k="tree" s={18}/>组织结构图</button>
        <button aria-pressed={tree} onClick={()=>{if(!tree && active==null)choose(branches[0]?.index);showTree(true)}}>
          <I k="closePane" s={18}/>左侧导航</button>
      </div>
      <label><I k="search" s={19}/>
        <input type="search" aria-label="查找单位或部门" placeholder="查找单位或部门" maxLength={80}
          value={query} onChange={e=>search(e.target.value)}/>
      </label>
    </header>
    {!branches.length ? <div className="hp-state" role="status">
      {searching ? <>没有匹配的单位或部门<Button variant="ghost" onClick={()=>search('')}>清空搜索</Button></> : '暂无可选组织'}
    </div> :
      <div className="hp-picker-body" data-tree={tree}>
        {tree && <Navigator {...{branches,active,choose,enter}} search={searching}/>}
        <section className="hp-map" id="hp-department-list" aria-label={selected?'部门选择':'组织架构'} data-grouped={grouped}>
          {!searching && <div className="hp-root">
            <ProfileLink name={selected?.label??'大连商品交易所集团'} root path={selected?[selected.index]:[]} enter={enter}/>
          </div>}
          <div className="hp-branches" data-columns={shown.length} data-single={!!selected}>
            {shown.map(b=><section className="hp-unit" key={b.index}>
              {!selected && <ProfileLink name={b.label} path={[b.index]} enter={enter}/>}
              <Departments branch={b} enter={enter}/>
            </section>)}
          </div>
        </section>
      </div>}
  </Card>
}
