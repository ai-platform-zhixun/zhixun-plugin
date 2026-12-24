import { useEffect, useState, useRef, type RefObject } from 'react'
import brand from './brand.png'
import { I } from './Charts'
import {
  answer,
  change,
  initial,
  intent,
  readTopics,
  storeTopic,
  suggestions,
  topicName,
  type Action,
  type Day,
  type Layout,
} from './hours'
import type { Menu } from './HoursCharts'
import { manager, names } from './model'

const toolbar: [string, string, Action | 'add' | 'chart'][] = [
  ['AI 总结', 'report', 'peak'],
  ['AI 作息分析', 'clock', 'both'],
  ['AI 工时对比', 'compare', 'weekly'],
  ['AI 交叉分析', 'tree', 'cross'],
  ['切换图表', 'graph', 'chart'],
  ['添加分析', 'add', 'add'],
  ['保存专题', 'save', 'save'],
]
const prompts: Partial<Record<Action, string>> = {
  peak: '解读一下工时最高的那天。',
  heat: '把每日人均工时换成热力图，按星期排列。',
  line: '把工时图切回折线图。',
  end: '保留当前图表，再加一张每天的平均下班时间趋势图。',
  start: '查看平均上班时间趋势。',
  both: '部门上下班时间有什么变化？',
  weekly: '两组人均周工时相差多少？',
  cross: '结合人员配置，比较交付组和运行组的人数与工时。',
  scope: '查看两组的统计口径',
  save: '保存当前分析为专题。',
  reset: '恢复默认画像。',
  saveReset: '保存两组对比专题，再恢复默认画像。',
  open: '重新打开刚才的专题。',
  log: '查看每日工时明细。',
  endRead: '解读下班时间趋势。',
}
type Turn = { action: Action; question: string }
export type Hours = ReturnType<typeof useHours>
export function useHours(active: boolean, canvas: RefObject<HTMLElement | null>, open: () => void) {
  const [layout, set] = useState(initial)
  const [turn, say] = useState<Turn | null>(null)
  const [picked, choose] = useState<Day | null>(null)
  const [menu, display] = useState<Menu>(null)
  const [topics, load] = useState<Layout[]>([])
  const [message, notify] = useState('')
  const [error, warn] = useState('')
  const [busy, spin] = useState(false)
  const nav = useRef<number | undefined>(undefined)
  function popup(key: Menu) {
    if (key === 'chart' && canvas.current)
      canvas.current.querySelector('.hw-chart')?.scrollIntoView({ block: 'nearest' })
    if (key === 'topics') {
      try {
        load(readTopics(window.localStorage))
      } catch {
        warn('无法读取本机专题，请检查存储权限。')
        return
      }
    }
    display(key === menu ? null : key)
  }
  useEffect(() => {
    if (!menu) return
    function dismiss(e: PointerEvent) {
      if (!(e.target instanceof Element && e.target.closest('[data-popup]'))) display(null)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') display(null)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [menu])
  useEffect(() => {
    if (!active) {
      display(null)
      notify('')
      spin(false)
    }
    return () => cancelAnimationFrame(nav.current ?? 0)
  }, [active])
  useEffect(() => {
    if (!active || !turn) return
    spin(false)
    if (
      ['peak', 'wed', 'cross', 'endRead'].includes(turn.action) &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      spin(true)
      const timer = window.setTimeout(() => spin(false), 1300)
      return () => window.clearTimeout(timer)
    }
  }, [turn, active])
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => notify(''), 3500)
    return () => window.clearTimeout(timer)
  }, [message, turn])
  function run(action: Action, question?: string, saved?: Layout) {
    let next = change(layout, action)
    let note = ''
    let target: Menu = null
    warn('')
    try {
      if (action === 'save' || action === 'saveReset') {
        load(storeTopic(window.localStorage, layout))
        note = action === 'saveReset' ? '专题已保存，已恢复默认画像' : '专题已保存'
        target = 'topics'
      }
      if (action === 'open') {
        const selected = saved ?? readTopics(window.localStorage)[0]
        if (!selected) {
          warn('还没有保存过专题。')
          return
        }
        next = selected
      }
    } catch {
      warn('无法读写本机专题，当前画布已保留。请检查存储权限后重试。')
      return
    }
    if (action === 'reset') {
      note = '已恢复默认画像'
      target = 'topics'
      try {
        load(readTopics(window.localStorage))
      } catch {
        target = null
      }
    }
    if (action === 'scope') target = 'scope'
    if (action === 'log') next = { ...next, cross: false }
    display(target)
    notify(note)
    choose(null)
    set(next)
    const afterSave = action === 'reset' && turn?.action === 'save'
    if (afterSave) notify('专题已保存，已恢复默认画像')
    const hide = ['summary', 'removeEnd', 'removeStart'].includes(action)
    say(
      hide
        ? null
        : afterSave
          ? {
              action: 'saveReset',
              question: layout.cross
                ? '保存两组对比专题，再恢复默认画像。'
                : '保存当前专题，再恢复默认画像。',
            }
          : { action, question: question ?? prompts[action] ?? '分析工时投入' },
    )
    if (!hide) open()
    cancelAnimationFrame(nav.current ?? 0)
    nav.current = requestAnimationFrame(() => {
      const area = canvas.current
      if (!area) return
      if (action === 'log') {
        const log = area.querySelector<HTMLDetailsElement>('.hr-log')
        if (log) {
          log.open = true
          log.scrollIntoView({ block: 'nearest' })
        }
      } else {
        if (action === 'reset' || action === 'saveReset') {
          const log = area.querySelector<HTMLDetailsElement>('.hr-log')
          if (log) log.open = false
        }
        area.scrollTop = 0
        const focus = area.querySelector<HTMLElement>(
          next.detail === 'peak' || next.detail === 'wed'
            ? '.hw-compare'
            : action === 'start' || action === 'both'
              ? '[data-visual=start]'
              : action === 'end' || action === 'earliest' || action === 'endRead'
                ? '[data-visual=end]'
                : '.hw-ai',
        )
        if (focus && focus.getBoundingClientRect().bottom > area.getBoundingClientRect().bottom)
          focus.scrollIntoView({ block: 'nearest' })
      }
    })
  }
  function pick(day: Day) {
    choose(picked?.date === day.date ? null : day)
    cancelAnimationFrame(nav.current ?? 0)
    nav.current = requestAnimationFrame(() =>
      canvas.current?.querySelector('.hw-day')?.scrollIntoView({ block: 'nearest' }),
    )
  }
  function dismiss() {
    warn('')
    notify('')
  }
  function clear() {
    say(null)
    spin(false)
    warn('')
    choose(null)
    display(null)
    notify('')
  }
  return { layout, turn, run, picked, pick, menu, popup, topics, message, error, warn, busy, clear, dismiss }
}
export function HoursTools({ h }: { h: Hours }) {
  const { run, turn, menu, popup, layout } = h
  return (
    <>
      {toolbar.map(([label, icon, a]) => {
        const pop = a === 'add' || (a === 'chart' && !layout.cross)
        const active =
          menu === a ||
          (a === 'chart' && turn?.action === 'heat') ||
          (a === 'add' && (turn?.action === 'end' || turn?.action === 'start')) ||
          (!pop && turn?.action === a)
        return (
          <button
            key={a}
            data-popup={pop ? '' : undefined}
            className={'rb-big hw-tool' + (active ? ' active' : '')}
            aria-pressed={active}
            aria-expanded={pop ? menu === a : undefined}
            onClick={() => (a === 'chart' && layout.cross ? run('heat') : pop ? popup(a) : run(a as Action))}
          >
            <span className="rb-big-icon">
              <I k={icon} s={23} />
            </span>
            {label}
          </button>
        )
      })}
    </>
  )
}
export function HoursDate({ h }: { h: Hours }) {
  return (
    <div className="hw-range hw-anchor" data-popup="">
      <button onClick={() => h.popup('range')} aria-expanded={h.menu === 'range'}>
        <I k="calendar" s={18} />
        2026 年 12 月 7 日至 12 月 19 日<I k="arrow" s={18} />
      </button>
      {h.menu === 'range' && (
        <div className="hw-popup">
          <b>统计范围</b>
          <p>逐日工时 · 12 月 7 日至 19 日</p>
          <p>完整周 · 12 月 7 日至 13 日</p>
          <p>出差与休假 · 本年累计</p>
        </div>
      )}
    </div>
  )
}
export function HoursMenu({ h }: { h: Hours }) {
  const { menu, popup, run } = h
  if (menu === 'scope')
    return (
      <div className="hw-scope hw-popup" data-popup="">
        <button onClick={() => popup(null)} aria-label="关闭统计口径">
          <I k="x" />
        </button>
        <b>统计口径</b>
        <p>在册人数取 12 月 19 日的组织记录。完整周只统计 12 月 7 日至 13 日排班记录齐全的 20 人。</p>
        <p>每日人均工时按有效非夜班打卡记录加权，缺卡不补零。周工时和在册人数分开统计。</p>
      </div>
    )
  if (menu !== 'add') return null
  return (
    <div className="hw-add-menu hw-popup" data-popup="">
      <button onClick={() => run('end')}>每日平均下班时间</button>
      <button onClick={() => run('start')}>每日平均上班时间</button>
      <button onClick={() => run('cross')}>结合人员配置分析</button>
    </div>
  )
}
export function HoursOrg({ h }: { h: Hours }) {
  return (
    <div className="hw-anchor hw-org" data-popup="">
      <button onClick={() => h.popup('org')} aria-expanded={h.menu === 'org'}>
        <I k="org" s={18} />
        {names.组织}
        <I k="arrow" s={18} />
      </button>
      {h.menu === 'org' && (
        <div className="hw-popup">
          <b>业务中心</b>
          <button onClick={() => h.popup(null)}>
            <I k="check" />
            {names.组织}
          </button>
          <p>部门负责人　{manager}</p>
          <button onClick={() => h.run('cross')}>
            交付组与运行组对比
            <I k="right" />
          </button>
        </div>
      )}
    </div>
  )
}
export function Topics({ h }: { h: Hours }) {
  const { layout: v, run, topics, menu, popup } = h
  const isDefault = topicName(v) === topicName(initial)
  return (
    <div className="hw-topics" data-popup="">
      {!isDefault && (
        <button onClick={() => run('reset')}>
          <I k="restore" s={17} />
          恢复默认
        </button>
      )}
      <div className="hw-anchor">
        <button className="hw-read" aria-expanded={menu === 'topics'} onClick={() => popup('topics')}>
          <I k="stack" />
          我的专题
          <I k={menu === 'topics' ? 'up' : 'arrow'} />
        </button>
        {menu === 'topics' && (
          <div className="hw-popup">
            <button aria-pressed={isDefault} onClick={() => (isDefault ? popup(null) : run('reset'))}>
              <I k="columns" />
              默认画像{isDefault && <I k="check" />}
            </button>
            <p>已保存的专题</p>
            {!topics.length && <p>暂无专题，可用上方「保存专题」添加。</p>}
            {topics.map((t) => (
              <button key={topicName(t)} className="hw-topic" onClick={() => run('open', undefined, t)}>
                <I k="pin" />
                <b>{topicName(t)}</b>
                <I k="right" s={16} />
                <span>运营支持部</span>
                <span>12 月 19 日</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
export function HoursChat({ h }: { h: Hours }) {
  const { turn, run, layout } = h
  const [title, content, which] = turn ? answer(turn.action) : (['', '', 'default'] as const)
  const list = suggestions[turn?.action === 'open' && layout.cross ? 'cross' : which]
  return (
    <>
      {turn ? (
        <div className="hw-chat" role="log">
          <p>{turn.question}</p>
          <b>
            <img width={23} src={brand} alt="" />
            智询
          </b>
          <strong>{title}</strong>
          <p>{content}</p>
          {h.busy && (
            <span role="status" className="hw-busy">
              <i />
              <i />
              <i />
              <i />
              <i />
              {layout.cross ? '正在核对两组记录' : '正在核对打卡明细'}
            </span>
          )}
          <h4>继续追问</h4>
        </div>
      ) : (
        <h3 className="hw-empty">让 AI 帮你分析工时投入</h3>
      )}
      <div className="hw-suggestions" aria-label="工时投入常用问题" role="group">
        {list.map((q) => (
          <button key={q} onClick={() => run(intent(q)!, q)}>
            {q}
          </button>
        ))}
      </div>
    </>
  )
}
export function hoursHint(h: Hours) {
  const a = h.turn?.action
  if (a === 'peak') return '追问 12 月 15 日的情况'
  if (h.layout.cross) return '继续追问两个组的情况'
  if (h.layout.end) return '继续对比工时和下班时间'
  if (h.layout.chart === 'heat') return '继续分析这张热力图'
  return '输入想了解的工时问题'
}
