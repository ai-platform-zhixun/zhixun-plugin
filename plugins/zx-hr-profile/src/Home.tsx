import { useEffect, useId, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { I } from './Charts'
import { Button, Card } from './ui'
import { ModelProvider } from './ModelPicker'
import { ScopePage, useSnapshots } from './Scope'
import { groupScope } from './overview-entry'
import { DirectoryMap } from './DirectoryMap'
import type { Data } from './analysis'

const destinations = [
  ['组织画像', '按单位或部门查看', 'tree'],
  ['员工画像', '从花名册查找员工', 'people'],
  ['AI 分析引擎', '管理标签与分析任务', 'layers'],
] as const

function Artwork({ index }: { index: number }) {
  const id = useId()
  return <svg className="hp-art" viewBox="0 0 160 104" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2=".7" y2="1">
        <stop stopColor="currentColor" stopOpacity=".9"/><stop offset="1" stopColor="currentColor" stopOpacity=".25"/>
      </linearGradient>
    </defs>
    <path d="M0 78 70 42l94 44M4 94l80-42 74 37M18 102l73-38 68 32" stroke="currentColor" opacity=".16"/>
    {index===0 ? [[50,75,35],[111,78,45],[81,96,67]].map(([x,y,h],n)=>
      <g key={n} transform={'translate('+x+' '+y+')'}>
        <path d={`M-21 -11V-${h+11}L0 -${h}V0Z`} fill={'url(#'+id+')'}/>
        <path d={`M21 -11V-${h+11}L0 -${h}V0Z`} fill="currentColor" opacity=".35"/>
        <path d={`M-21 -${h+11}L0 -${h+22}L21 -${h+11}L0 -${h}Z`} fill="currentColor" opacity=".92"/>
        {Array.from({length:Math.floor(h/10)},(_,i)=><path key={i} d="M-17 -11l14 7m7 0 14-7"
          transform={'translate(0 '+(-i*10-4)+')'} stroke="var(--hp-art-cut)" strokeWidth="2" opacity=".8"/>)}
      </g>) : index===1 ? <>
      <path d="M20 72q1-27 23-27t23 27M97 72q1-27 23-27t23 27" fill="currentColor" opacity=".29"/>
      <g fill="currentColor" opacity=".4"><circle cx="43" cy="28" r="13"/><circle cx="120" cy="28" r="13"/></g>
      <circle cx="82" cy="31" r="20" fill={'url(#'+id+')'}/>
      <path d="M48 87v-5q0-28 34-28t34 28v5q-34 13-68 0" fill={'url(#'+id+')'}/>
      <path d="m71 55 11 14 11-14" stroke="var(--hp-art-cut)" strokeWidth="3"/>
    </> : <>
      {[22,11,0].map(d=><path key={d} d="m84 8 55 27-55 27-55-27z" transform={'translate(0 '+d+')'}
        fill={'url(#'+id+')'} stroke="var(--hp-art-cut)" strokeWidth="2"/>)}
      <path d="M84 15q2 16 24 19-22 4-24 19-3-15-25-19 22-3 25-19Z" fill="var(--hp-art-cut)"/>
    </>}
  </svg>
}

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
  const header = <div className="hp-start">
    <header><h1>人力画像</h1>
      <Button variant="ghost" onClick={exit}><I k="back" s={18}/>返回主会话</Button>
    </header>
    <nav aria-label="工作台入口">
      {destinations.map(([title, sub, icon], index) => {
        const active = index === Number(people)
        return <motion.button key={title} type="button" aria-label={title} aria-pressed={index<2 ? active : undefined}
          whileHover={reduce ? undefined : {y:-2}} whileTap={reduce ? undefined : {scale:0.99}}
          transition={{duration:0.14}} onClick={()=>index===2 ? engine() : setPeople(index===1)}>
          <Artwork index={index}/>
          <strong><I k={icon} s={24}/>{title}</strong>
          <span>{sub}<I k="right" s={16}/></span>
        </motion.button>
      })}
    </nav>
  </div>
  if (people) return <ModelProvider><ScopePage person back={()=>setPeople(false)} landing={header}/></ModelProvider>
  return <>
    <div className="hp-home" hidden={!!path}>
      {header}
      <Card className="hp-directory">
        {group ? <DirectoryMap x={group} enter={select} home/> :
          <div className="hp-state" role="status"><h2>组织结构</h2>
            {failed ? <>组织目录读取失败<Button onClick={()=>{pool.invalidate(groupScope);retry(a=>a+1)}}>重新读取</Button></> : '正在读取组织目录'}
          </div>}
      </Card>
    </div>
    {path && <ModelProvider><ScopePage person={false} initial={{path,tags:[]}} back={()=>select(undefined)} /></ModelProvider>}
  </>
}
