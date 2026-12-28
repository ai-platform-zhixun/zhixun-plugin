import type { ReactNode } from 'react'
import { I } from './Charts'
import { tabs, type Kind } from './studio'

const icons = {
  org: ['sparkle', 'tree', 'people', 'medal', 'clock'],
  person: ['sparkle', 'user', 'work', 'medal', 'degree', 'clock'],
}

interface Props {
  kind: Kind
  active: number
  insights: boolean
  navigate: (index: number) => void
  children?: ReactNode
}

// Saved plans refer to the original dimension numbers, even after removing the two summary tabs.
export function ProfileRibbon({ kind, active, insights, navigate, children }: Props) {
  const labels = ['智询洞察', ...tabs[kind].slice(1, -1)]
  return (
    <header className="profile-ribbon">
      <div className="pr-controls">{children}</div>
      <nav aria-label="画像维度" className="pr-dimensions">
        {labels.map((label, i) => (insights || i > 0) && (
          <button type="button" key={label} aria-pressed={active === i} onClick={() => navigate(i)}>
            <I k={icons[kind][i]} s={25} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </header>
  )
}
