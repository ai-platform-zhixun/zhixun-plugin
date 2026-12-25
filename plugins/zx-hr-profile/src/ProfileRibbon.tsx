import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { I } from './Charts'

const categories = ['员工', '组织'] as const
type Category = (typeof categories)[number]
const commands = {
  员工: [
    ['标签找人', 'tag'],
    ['以岗找人', 'work'],
    ['以人找人', 'people'],
    ['以事找人', 'calendar'],
    ['人才对比', 'compare'],
    ['绩效分析', 'trend'],
    ['人才盘点', 'table'],
  ],
  组织: [
    ['人力资源规划', 'org'],
    ['人员结构优化', 'tree'],
    ['团队智能组建', 'people'],
    ['工作负荷诊断', 'heat'],
  ],
} as const

export function ProfileRibbon({ initial, children }: { initial: Category; children: ReactNode }) {
  const [category, select] = useState(initial)
  const id = useId()
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const { key, currentTarget } = event
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(key)) return
    event.preventDefault()
    const next = key === 'Home' ? 0 : key === 'End' ? 1 : 1 - categories.indexOf(category)
    select(categories[next])
    currentTarget.querySelectorAll('button')[next].focus()
  }

  return (
    <header className="hr-ribbon profile-ribbon">
      <div className="ribbon-tabs">
        {children}
        <div role="tablist" aria-label="画像功能" onKeyDown={navigate}>
          {categories.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={id + name}
              aria-controls={id}
              aria-selected={category === name}
              tabIndex={category === name ? 0 : -1}
              className={'ribbon-tab' + (category === name ? ' active' : '')}
              onClick={() => select(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div key={category} id={id} role="tabpanel" aria-labelledby={id + category} className="ribbon-body" tabIndex={0}>
        <div className="ribbon-group">
          <div className="ribbon-group-items">
            {commands[category].map(([label, icon]) => (
              <button key={label} type="button" className="rb-big" disabled title={label + '暂未开放'}>
                <span className="rb-big-icon">
                  <I k={icon} s={22} />
                </span>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </header>
  )
}
