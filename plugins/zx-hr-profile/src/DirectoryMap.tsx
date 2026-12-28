import { useState, type ReactNode } from 'react'
import { I } from './Charts'
import { short } from './GroupBoard'
import { Button } from './ui'
import { organizationBranches } from './directory-tree'
import type { Data } from './analysis'

const count = (n: number) => n.toLocaleString('zh-CN')
type Props = {
  x: Data
  enter: (path: number[]) => void
  home?: boolean
  close?: () => void
  children?: ReactNode
}

export function DirectoryMap({x, enter, home, close, children}: Props) {
  const [search, filter] = useState('')
  const branches = organizationBranches(x, search)
  const unit = x.path[0]
  const grouped = unit == null && !search.trim()
  const departmentCount = branches.reduce((n,b) => n+b.departments.length, 0)
  const title = unit == null ? '大连商品交易所集团' : short(x.units[unit]?.label)
  return (
    <section className="hp-map" aria-label="组织架构" data-grouped={grouped}>
      <header>
        <h2>组织结构</h2>
        <span>{branches.length} 个单位 · {departmentCount} 个部门</span>
        <label>
          <I k="search" s={19} />
          <input type="search" aria-label="查找单位或部门" placeholder="查找单位或部门"
            maxLength={80} value={search} onChange={e=>filter(e.target.value)} />
        </label>
        {close && <Button variant="outline" onClick={close}><I k="table" s={17}/>返回名录</Button>}
        {unit != null && <Button variant="outline" onClick={()=>enter([])}><I k="tree" s={17}/>集团画像</Button>}
      </header>
      <div className="hp-root">
        <button type="button" aria-label={unit == null ? '查看集团画像' : '查看单位画像'} onClick={()=>enter(unit == null ? [] : [unit])}>
          <I k="org" s={22}/><strong>{title}</strong>
          <span>{count(unit == null ? x.count : x.units[unit].count)} 人</span>
          <b>{home ? '进入画像' : '查看洞察'}<I k="right" s={16}/></b>
        </button>
      </div>
      {branches.length ? <div className="hp-branches" data-columns={branches.length}>
        {branches.map(b=><section key={b.index} className="hp-unit">
          {unit == null && <button type="button" className="hp-unit-title" title={b.label} onClick={()=>enter([b.index])}>
            <strong>{short(b.label)}</strong><span>{count(b.count)} 人<I k="right" s={15}/></span>
          </button>}
          <div className="hp-departments">
            {b.departments.map(d=><button type="button" key={d.index} data-dept={d.index}
              title={d.label ?? undefined} aria-current={x.path[1] === d.index ? 'location' : undefined}
              onClick={()=>enter([b.index,d.index])}>
              <span>{d.label}</span><b>{count(d.count)}</b>
            </button>)}
            {!b.departments.length && <p>暂无已登记部门</p>}
          </div>
        </section>)}
      </div> : <div className="hp-no-results" role="status">
        没有匹配的单位或部门
        <Button variant="ghost" onClick={()=>filter('')}>清空搜索</Button>
      </div>}
      {children}
    </section>
  )
}
