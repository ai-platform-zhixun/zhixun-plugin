import type { Data } from './analysis'
import type { Counts } from './source'

function rate(row: Counts) {
  return row.known ? (row.hits * 100 / row.known).toFixed(1) + '%' : '暂无比例'
}

export function TagAnalysis({ x, enter, employee, selected, choose }: {
  selected: string
  choose: (id: string) => void
  x: Data
  enter: (path: number[]) => void
  employee: (code: string) => void
}) {
  const tags = x.tagAnalysis ?? []
  const tag = tags.find(t => t.id === selected) ?? tags[0]
  const children = x.path.length ? x.depts : x.units
  if (!tag) return null
  return (
    <section className="ix-tags" aria-label="员工标签分析">
      <header>
        <strong>员工标签分析</strong>
        <select aria-label="选择已发布标签" value={tag.id} onChange={e => choose(e.target.value)}>
          {tags.map(t => <option key={t.id} value={t.id}>{t.label} · v{t.version}</option>)}
        </select>
      </header>
      <p>{tag.description}</p>
      <strong>{rate(tag)}　命中 {tag.hits} 人 / 可判断 {tag.known} 人</strong>
      <p>共 {tag.total} 人　资料不足 {tag.unknown} 人　未覆盖 {tag.uncovered} 人</p>
      <div>
        {tag.groups.map(g => {
          const index = children.findIndex(c => c.label === g.label)
          return <button key={g.label} disabled={index < 0} onClick={() => enter([...x.path, index])}>
            <b>{g.label}</b>
            <span>{rate(g)}　{g.hits} / {g.known} 人</span>
            <span>资料不足 {g.unknown}　未覆盖 {g.uncovered}</span>
          </button>
        })}
        {tag.people.map(p => <button key={p.code} onClick={() => employee(p.code)}>
          <b>{p.name}</b><span>{p.status}</span>
        </button>)}
      </div>
    </section>
  )
}
