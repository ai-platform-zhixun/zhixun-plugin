import { ReadingBody } from './ReadingBody'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Selection, Result } from './generation'
import { catalog, styles, standard, type Key } from './studio'
import { insight, type Data } from './analysis'
import { evidence } from './evidence'
import { methodLabel } from './methods'
import { proofLines } from './reading'
import { specTitle } from './explore'
import { I } from './Charts'
const id = (m: Selection) => JSON.stringify([m.provider, m.model])
export function useDirectory(portrait = false) {
  const [choices, set] = useState<Selection[]>(),
    [picked, choose] = useState<string>(),
    [attempt, refresh] = useState(0)
  useEffect(() => {
    const c = new AbortController()
    const timer = setTimeout(() => c.abort(), 12000)
    let alive = true
    fetch('api/zx-hr-profile/v1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(portrait ? { op: 'models', scope: 'portrait' } : { op: 'models' }),
      signal: c.signal,
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((v) => {
        if (alive) set(Array.isArray(v) ? v : [])
      })
      .catch(() => {
        if (alive) set([])
      })
      .finally(() => clearTimeout(timer))
    return () => {
      alive = false
      c.abort()
      clearTimeout(timer)
    }
  }, [attempt, portrait])
  const selected = choices?.find((m) => (picked === undefined ? m.primary : id(m) === picked))
  return {
    choices,
    selected,
    choose,
    reload: () => {
      set(undefined)
      refresh((n) => n + 1)
    },
  }
}
const Models = createContext<ReturnType<typeof useDirectory> | null>(null)
export function ModelProvider({ children }: { children: ReactNode }) {
  const value = useDirectory()
  return <Models.Provider value={value}>{children}</Models.Provider>
}
export const useModels = () => useContext(Models)!
export function ModelPicker({ reset, directory }: { reset: () => void; directory?: ReturnType<typeof useDirectory> }) {
  const defaults = useModels()
  const { choices, selected, choose, reload } = directory ?? defaults
  if (choices && !choices.length) return <span className="px-model" title="仅使用当前画像的本地数据和预设问题">本地演示</span>
  if (!choices)
    return (
      <span className="px-model">读取分析设置中</span>
    )
  return (
    <select
      className="px-model"
      aria-label="选择画像模型"
      title={selected?.group ?? '请选择模型'}
      value={selected ? id(selected) : ''}
      onChange={(e) => {
        reset()
        if (e.target.value === 'reload') reload()
        else choose(e.target.value)
      }}
    >
      <option value="">本地统计</option>
      {choices.map((m) => (
        <option key={id(m)} value={id(m)}>
          {m.label}
          {choices.some((n) => n.label === m.label && n.provider !== m.provider) ? ' · ' + m.group : ''}
        </option>
      ))}
      <option value="reload">刷新模型目录</option>
    </select>
  )
}
export function Generated({
  result,
  label,
  apply,
  applied,
  summaryOnly,
  compare,
  local,
  topic,
  evidenceFor,
  x,
}: {
  x: Data
  result: Result
  label: string
  apply: () => void
  summaryOnly?: boolean
  compare: () => void
  local?: () => void
  topic?: () => void
  evidenceFor: (id: Key) => void
  applied: boolean
}) {
  return (
    <div className="px-result" data-generated={label}>
      <strong>
        <I k="spark" />
        AI 解读
      </strong>
      {result.skills.length ? <ReadingBody result={result} /> : (
        <>
      <h2>
        {result.strength && x.person?.基本信息.姓名 ? String(x.person.基本信息.姓名) + ' · ' : ''}
        {result.title}
      </h2>
      {result.analysis
        .split(/\n+/)
        .filter(Boolean)
        .map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      <div className="vp-advice" aria-label="管理建议">
        <b>管理建议</b>
        <div>
          {result.advice
            .split(/\n+|(?<=。)\s*(?=由|建议由|主管|人力资源部|部门负责人|直属主管|业务负责人|接收部门)/)
            .filter(Boolean)
            .map((step, i) => (
              <p key={i}>{step}</p>
            ))}
        </div>
      </div>
        </>
      )}
      <div className="px-source">
        <details>
          <summary>查看依据 · {result.sources.length} 项</summary>
          {result.sources.map((id) => (
            <button key={id} onClick={() => evidenceFor(id)}>
              {catalog[id].title}明细
            </button>
          ))}
      {(
        [
          ['经历优势', result.strength],
          ['发展建议', result.development],
        ] as const
      ).map(
        ([label, item]) =>
          item && (
            <details className="es-observation" key={label}>
              <summary>
                <b>{label}</b>　{item.text}
                <span>查看依据</span>
              </summary>
              <div>
                {catalog[item.id].title}　
                {Object.entries(evidence(x, item.id).数据 ?? {})
                  .filter(([, v]) => typeof v === 'number' || typeof v === 'string')
                  .map(([k, v]) => k + ' ' + v)
                  .join('　')}
                {proofLines(x, item.id).map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
                <button type="button" onClick={() => evidenceFor(item.id)}>
                  查看原始统计
                </button>
              </div>
            </details>
          ),
      )}
          <p>问题要点　{result.terms.join('、')}</p>
          {result.queries
            ? result.queries.map((spec, i) => <p key={i}>{specTitle(spec)} · 图下可展开数据明细</p>)
            : result.sources.map((k) => (
                <p key={k}>
                  <b>{catalog[k].title}　</b>
                  {insight(x, k, standard(x.person ? 'person' : 'org', catalog[k].tab))[0]}　{catalog[k].basis}
                </p>
              ))}
          {result.skills.length > 0 && (
            <p>解读技能　{result.skills.map((k) => methodLabel(k) ?? '画像分析').join('、')}</p>
          )}
        </details>
        {!summaryOnly && (
          <button disabled={applied} onClick={apply}>
            {applied ? '已应用到画布' : '应用到画布'}
          </button>
        )}
        {!summaryOnly && !applied && (
          <>
            <button onClick={compare}>对比前后</button>
            {local && <button onClick={local}>仅更新本区</button>}
            {topic && <button onClick={topic}>生成专题</button>}
          </>
        )}
        {!summaryOnly &&
          result.cards.map((c) => (
            <span key={c.id}>
              {catalog[c.id].title} · {styles[c.mode]}
            </span>
          ))}
      </div>
    </div>
  )
}
