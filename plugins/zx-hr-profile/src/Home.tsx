import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { I } from './Charts'
import { Button, Card } from './ui'
import { ModelProvider } from './ModelPicker'
import { ScopePage, useSnapshots } from './Scope'
import { groupScope } from './overview-entry'
import { OrganizationDesk } from './OrganizationDesk'
import type { Data } from './analysis'
import { EntryArt } from './EntryArt'
import { PortraitSession, type GroupV2 } from './PortraitSession'

const destinations = [
  ['组织画像','查看集团画像','tree'],
  ['员工画像','打开花名册','people'],
  ['人力知识库','浏览知识库','layers'],
] as const


interface Props { exit: () => void; engine: () => void }

export function Home({ exit, engine }: Props) {
  const [people, setPeople] = useState(false)
  const [catalog, showCatalog] = useState(false)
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
  const header = <div className="hp-start">
    <header>
      <h1><span><I k="chart" s={23}/></span>人力画像</h1>
      <Button variant="ghost" onClick={exit}><I k="back" s={18}/>返回主会话</Button>
    </header>
    <nav aria-label="工作台入口">
      {destinations.map(([title,action,icon],index)=>
          <motion.button type="button" key={title} disabled={!group} aria-label={people && index===0 ? '工作台首页' : title}
          aria-current={people && index===1 ? 'page' : undefined}
          whileHover={reduce||people?undefined:{y:-3}} whileTap={reduce?undefined:{scale:.99}}
          transition={{duration:.16}} onClick={()=>{
            if (index===2) return group?.model==='2.0' ? showCatalog(true) : engine()
            if (people) setPeople(index===1)
            else if (index===0) select([])
            else setPeople(true)
          }}>
          {people ? <><I k={index===0?'overview':icon} s={20}/>{index===0?'工作台首页':title}</> : <>
            <EntryArt index={index}/>
            <strong>{title}</strong>
            <b>{action}<I k="back" s={18}/></b>
          </>}
        </motion.button>)}
    </nav>
  </div>
  const current = group?.model === '2.0'
  if (people && group && !current) return <ModelProvider><ScopePage person back={()=>setPeople(false)} landing={header}/></ModelProvider>
  return <>
    <div className="hp-home" hidden={!!group && (!!path || people || catalog)}>
      {header}
      {group ? <OrganizationDesk x={group} enter={select}/> :
        <Card className="hp-directory">
          <h2>选择组织</h2>
          <div className="hp-state" role="status">
            {failed ? <>组织目录读取失败<Button onClick={()=>{pool.invalidate(groupScope);retry(a=>a+1)}}>重新读取</Button></> : '正在读取组织目录'}
          </div>
        </Card>}
    </div>
    {current && (path || people || catalog) && <PortraitSession key={path?.join('-')??'people'} enter={select} group={group as GroupV2} path={path}
      catalog={catalog} openEngine={engine}
      back={()=>{showCatalog(false);setPeople(false);select(undefined)}}/>}
    {path && group && !current && <ModelProvider><ScopePage person={false} initial={{path,tags:[]}} back={()=>select(undefined)} /></ModelProvider>}
  </>
}
