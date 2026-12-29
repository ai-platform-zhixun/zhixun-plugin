import {WorkbenchZoom} from './WorkbenchZoom'
import type {TalentApp} from './talent'
import type {CommonTool} from './QuarterlyTools'
import type { ReactNode } from 'react'
import { topicOrder } from './employee-cards'
import brand from './brand.png'
import { I } from './Charts'
import { tabs, type Kind } from './studio'

const icons = {
  org: ['tree', 'people', 'medal', 'clock'],
  person: ['user', 'work', 'medal', 'degree', 'clock'],
}

const sections = ['画像','通用工具','员工智能应用','组织智能应用'] as const
export type Section = typeof sections[number]
export type Command = CommonTool | TalentApp | ''
const employeeApps = [
  ['标签找人','tag'],['以岗找人','work'],['以人找人','people'],['以事找人','grid'],['人才对比','compare'],
  ['绩效分析','trend'],['人才盘点','table'],
] as const
const organizationApps = [
  ['工作负荷诊断','clock'],['人力资源规划','columns'],['人员结构优化','layers'],
] as const

interface Props {
  kind: Kind
  active: number
  insights: boolean
  navigate: (index: number) => void
  children?: ReactNode
  chat?: { open: boolean; toggle: () => void }
  tools?: ReactNode
  common?: {section:Section;tool:Command;toggle:(tab:Section)=>void;run:(tool:Command)=>void}
  dimensionLabels?: string[]
}

// Saved plans refer to the original dimension numbers, even after removing the two summary tabs.
export function ProfileRibbon({ kind, active, insights, navigate, children, chat, tools, common, dimensionLabels }: Props) {
  const apps=common?.section==='员工智能应用'?employeeApps:common?.section==='组织智能应用'?organizationApps:null
  const labels = ['智询洞察', ...(dimensionLabels ?? tabs[kind].slice(1, -1))]
  const order=kind==='person'&&dimensionLabels?.length===7?topicOrder:labels.map((_,i)=>i)
  const symbols = dimensionLabels && kind === 'person'
    ? ['user', 'work', 'medal', 'compare', 'degree', 'clock', 'trend'] : icons[kind]
  return (
    <header className={common?"profile-ribbon qr-ribbon":"profile-ribbon"}>
      <div className="pr-controls">{common?<div className="pr-leading">{children}</div>:children}
        {common&&<div role="tablist" aria-label="信息栏" className="qr-tabs">
          {sections.map((section,i)=><button key={section} role="tab" aria-selected={common.section===section}
            tabIndex={common.section===section?0:-1} onClick={()=>common.toggle(section)}
            onKeyDown={e=>{
              const n=sections.length
              const target=e.key==='ArrowRight'?(i+1)%n:e.key==='ArrowLeft'?(i+n-1)%n:e.key==='Home'?0:e.key==='End'?n-1:-1
              if(target<0)return
              e.preventDefault()
              common.toggle(sections[target])
              e.currentTarget.parentElement?.querySelectorAll('button')[target].focus()
            }}>{section}</button>)}
        </div>}
        {common&&<WorkbenchZoom/>}
      </div>
      <nav aria-label={common&&common.section!=="画像"?common.section:"画像维度"} className="pr-dimensions">
        {chat && <button type="button" aria-label={chat.open ? '收起智询面板' : '展开智询'}
          aria-expanded={chat.open} onClick={chat.toggle}>
          <img src={brand} alt="" width={25} height={25}/>智询
        </button>}
        {apps?apps.map(([name,icon])=>{
          const enabled=name==='标签找人'||name==='人才对比'
          return <button key={name} type="button" data-group={(name==='绩效分析'||name==='人力资源规划')||undefined} disabled={!enabled}
            title={enabled?name:name+'（暂未开放）'} aria-pressed={enabled?common?.tool===name:undefined}
            onClick={()=>{if(enabled)common?.run(name)}}>
            <I k={icon} s={26}/><span>{name}</span>
          </button>
        }):common?.section==='通用工具'?(['人力数据查询','生成图表','上报文件生成'] as const).map((tool,i)=>
          <button type="button" key={tool} aria-pressed={common.tool===tool} onClick={()=>common.run(tool)}>
            <I k={['search','chart','report'][i]} s={26}/><span>{tool}</span>
          </button>):order.map(i => (insights || i > 0) && (
          <button type="button" key={labels[i]} aria-pressed={active === i} onClick={() => navigate(i)}>
            <I k={i === 0 ? 'sparkle' : symbols[i - 1]} s={25} />
            <span>{labels[i]}</span>
          </button>
        ))}
      </nav>
      {tools && <div className="pr-actions">{tools}</div>}
    </header>
  )
}
