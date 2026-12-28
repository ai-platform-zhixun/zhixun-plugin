import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { I } from './Charts'
import { Button, Card } from './ui'
import { ModelProvider } from './ModelPicker'
import { ScopePage, useSnapshots } from './Scope'
import { groupScope } from './overview-entry'
import { OrganizationDesk } from './OrganizationDesk'
import { dashboard } from './dashboard'
import { catalogPlans } from './demo-rules'
import type { Data } from './analysis'
import { EntryArt } from './EntryArt'

const destinations = [
  ['组织画像','查看集团画像','tree'],
  ['员工画像','打开花名册','people'],
  ['人力知识库','浏览知识库','layers'],
] as const
const tagCount=catalogPlans().length

interface Props { exit: () => void; engine: () => void }

export function Home({ exit, engine }: Props) {
  const [people, setPeople] = useState(false)
  const [path, select] = useState<number[]>()
  const pool = useSnapshots()
  const [group, setGroup] = useState<Data | undefined>(()=>pool.peek(groupScope))
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const reduce = useReducedMotion()
  useEffect(()=>{
    if (people || path) return
    let active = true
    fail(false)
    setGroup(pool.peek(groupScope))
    pool.get(groupScope).then((x: Data)=>{
      if (!active) return
      if (x.path.length || x.tags.length || !Array.isArray(x.structure)) throw Error('Invalid directory')
      setGroup(x)
    }).catch(()=>{ if (active) { setGroup(undefined); fail(true) } })
    return ()=>{active=false}
  },[pool,people,attempt,path])
  const summary=group && dashboard(group)
  const stats=[
    summary ? summary.unitCount+' 家单位 · '+summary.departments+' 个部门' : '单位与部门',
    group ? group.count.toLocaleString('zh-CN')+' 名在册员工' : '员工名录与档案',
    tagCount+' 项标签 · 9 个维度',
  ]
  const header = <div className="hp-start">
    <header>
      <h1><span><I k="chart" s={23}/></span>人力画像</h1>
      <span className="hp-company">大连商品交易所集团</span>
      <span className="hp-time"><I k="calendar" s={17}/>{!people && summary?.showTrends?'2026 年 11 月 · ':''}演示数据</span>
      <Button variant="ghost" onClick={exit}><I k="back" s={18}/>返回主会话</Button>
    </header>
    <nav aria-label="工作台入口">
      {destinations.map(([title,action,icon],index)=>
        <motion.button type="button" key={title} aria-label={people && index===0 ? '工作台首页' : title}
          aria-current={people && index===1 ? 'page' : undefined}
          whileHover={reduce||people?undefined:{y:-3}} whileTap={reduce?undefined:{scale:.99}}
          transition={{duration:.16}} onClick={()=>{
            if (index===2) return engine()
            if (people) setPeople(index===1)
            else if (index===0) select([])
            else setPeople(true)
          }}>
          {people ? <><I k={index===0?'overview':icon} s={20}/>{index===0?'工作台首页':title}</> : <>
            <EntryArt index={index}/>
            <strong>{title}</strong>
            <span>{stats[index]}</span>
            <b>{action}<I k="back" s={18}/></b>
          </>}
        </motion.button>)}
    </nav>
  </div>
  if (people) return <ModelProvider><ScopePage person back={()=>setPeople(false)} landing={header}/></ModelProvider>
  return <>
    <div className="hp-home" hidden={!!path}>
      {header}
      {group ? <OrganizationDesk x={group} enter={select}/> :
        <Card className="hp-directory">
          <h2>组织名录</h2>
          <div className="hp-state" role="status">
            {failed ? <>组织目录读取失败<Button onClick={()=>{pool.invalidate(groupScope);retry(a=>a+1)}}>重新读取</Button></> : '正在读取组织目录'}
          </div>
        </Card>}
    </div>
    {path && <ModelProvider><ScopePage person={false} initial={{path,tags:[]}} back={()=>select(undefined)} /></ModelProvider>}
  </>
}
