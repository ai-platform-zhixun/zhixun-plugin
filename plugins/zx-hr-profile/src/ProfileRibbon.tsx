import { InsightLogo } from './InsightLogo'
import type { ReactNode } from 'react'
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
  dimensionLabels?: string[]
}

// Saved plans refer to the original dimension numbers, even after removing the two summary tabs.
export function ProfileRibbon({ kind, active, insights, navigate, children, chat, tools, dimensionLabels }: Props) {
  const labels = ['智询洞察', ...(dimensionLabels ?? tabs[kind].slice(1, -1))]
  const symbols = dimensionLabels && kind === 'person'
    ? ['user', 'work', 'medal', 'compare', 'degree', 'clock', 'trend'] : icons[kind]
  return (
    <header className="profile-ribbon">
      <div className="pr-controls">{children}</div>
      <nav aria-label="画像维度" className="pr-dimensions">
        {chat && <button type="button" aria-label={chat.open ? '收起智询面板' : '展开智询'}
          aria-expanded={chat.open} onClick={chat.toggle}>
          <img src={brand} alt="" width={25} height={25}/>智询
        </button>}
        {labels.map((label, i) => (insights || i > 0) && (
          <button type="button" key={label} aria-pressed={active === i} onClick={() => navigate(i)}>
            {i === 0 ? <InsightLogo size={25}/> : <I k={symbols[i - 1]} s={25} />}
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {tools && <div className="pr-actions">{tools}</div>}
    </header>
  )
}
