import { useState } from 'react'
import { catalog, trial, type EngineData } from './engine'
const num = (n: number) => n.toLocaleString('zh-CN')
function Fields({ source }: { source: EngineData['sources'][number] }) {
  return <div className="ae-fields">
    <b>{source.name}</b>
    <div>{source.fields.map(([field, kind]) => <code key={field}>{field} {kind}</code>)}</div>
  </div>
}

export function Datasets({ data }: { data: EngineData }) {
  const [tab, change] = useState(0)
  const [query, search] = useState('')
  const match = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase())
  const items = catalog.filter(row => match(row.join(' ')))
  const sources = data.sources.filter(s => match([s.name,s.usage,s.note,...s.fields.flat()].join(' ')))
  const c = data.checks
  const result = trial(data.datasets.staff[1], data.histogram, 2)
  const audits = [
    ['组织归属', c.missingOrg, '人缺少归属', num(c.departments) + ' 个部门名称对应 ' + num(c.pairs) + ' 个单位与部门组合。汇总时需同时保留所属单位。'],
    ['考核完整性', result.unknown, '人资料不足', '三年均有唯一有效记录的员工共 ' + num(result.eligible) + ' 人。存在重复年度或空等级的共 ' + num(c.invalid) + ' 人。'],
    ['项目工时', c.monthDiff, '个人月待核', '按员工与月份对比项目明细合计和月表登记的项目工时。'],
    ['出差次数', c.tripMismatch, '人不一致', '按人核对年内已完成的出差次数与月表累计次数。'],
    ['预存出差标签', c.legacyDiff, '人不一致', '原标签覆盖 ' + num(c.legacyCount) + ' 人，按行程重算覆盖 ' + num(data.datasets.trips[1]) + ' 人。差异按人员逐一比对，不直接覆盖原标签。'],
  ] as const
  return <>
    <div className="ae-tools">
      <div className="ae-tabs">{['业务数据集','来源表','质量检查'].map((title,i) =>
        <button key={title} aria-pressed={tab === i} onClick={() => { change(i); search('') }}>
          {title} {[catalog.length,data.sources.length,audits.length][i]}
        </button>)}</div>
      {tab !== 2 && <input type="search" aria-label="搜索目录" value={query} onChange={e => search(e.target.value)}
        placeholder={tab ? '搜索表名、字段或用途' : '搜索数据集或来源表'} />}
    </div>
    <div className="ae-panel">
      {tab === 0 && <>
        <div className="ae-line ae-head"><span>数据集 / 记录粒度</span><span>统计范围</span><span>记录数</span><span>覆盖人数</span></div>
        {items.map(([key,title,grain,period,names,note]) => <details key={key}>
          <summary className="ae-line">
            <span><b>{title}</b><span className="ae-detail">{grain}</span></span><span>{period}</span>
            <span>{num(data.datasets[key][0])}</span><span>{num(data.datasets[key][1])}</span>
          </summary>
          <div className="ae-body"><p>{note}</p>
            {data.sources.filter(s => names.split(' ').includes(s.name)).map(s => <Fields key={s.name} source={s}/>)}
          </div>
        </details>)}
      </>}
      {tab === 1 && sources.map(s => <details key={s.name}>
        <summary className="ae-source"><span><b>{s.name}</b><span className="ae-detail">{s.note}</span></span>
          <span>{s.usage}</span><span>{num(s.rows)} 行 · {s.fields.length} 字段</span></summary>
        <div className="ae-body"><Fields source={s}/></div>
      </details>)}
      {tab === 2 && audits.map(([name,count,unit,note]) => <div key={name} className="ae-row">
        <div><b>{name}</b><span className="ae-detail">{note}</span></div><strong className={count ? 'ae-warn' : ''}>{count ? num(count) + ' ' + unit : '核对通过'}</strong>
      </div>)}
      {((tab === 0 && !items.length) || (tab === 1 && !sources.length)) &&
        <div className="ae-body">没有匹配结果。<button onClick={() => search('')}>清空搜索</button></div>}
    </div>
  </>
}
