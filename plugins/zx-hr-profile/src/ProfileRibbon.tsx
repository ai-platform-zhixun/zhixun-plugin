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

interface Props {
  kind: Kind
  active: number
  insights: boolean
  navigate: (index: number) => void
  children?: ReactNode
  chat?: { open: boolean; toggle: () => void }
  tools?: ReactNode
  common?: {open:boolean;tool:CommonTool|'';toggle:(open:boolean)=>void;run:(tool:CommonTool)=>void}
  dimensionLabels?: string[]
}

// Saved plans refer to the original dimension numbers, even after removing the two summary tabs.
export function ProfileRibbon({ kind, active, insights, navigate, children, chat, tools, common, dimensionLabels }: Props) {
  const labels = ['智询洞察', ...(dimensionLabels ?? tabs[kind].slice(1, -1))]
  const order=kind==='person'&&dimensionLabels?.length===7?topicOrder:labels.map((_,i)=>i)
  const symbols = dimensionLabels && kind === 'person'
    ? ['user', 'work', 'medal', 'compare', 'degree', 'clock', 'trend'] : icons[kind]
  return (
    <header className={common?"profile-ribbon qr-ribbon":"profile-ribbon"}>
      <div className="pr-controls">{children}
        {common&&<div role="tablist" aria-label="信息栏" className="qr-tabs">
          <button role="tab" aria-selected={!common.open} onClick={()=>common.toggle(false)}>画像</button>
          <button role="tab" aria-selected={common.open} onClick={()=>common.toggle(true)}>通用工具</button>
        </div>}
      </div>
      <nav aria-label={common?.open?"通用工具":"画像维度"} className="pr-dimensions">
        {chat && <button type="button" aria-label={chat.open ? '收起智询面板' : '展开智询'}
          aria-expanded={chat.open} onClick={chat.toggle}>
          <img src={brand} alt="" width={25} height={25}/>智询
        </button>}
        {common?.open?(['人力数据查询','生成图表','上报文件生成'] as const).map((tool,i)=>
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
