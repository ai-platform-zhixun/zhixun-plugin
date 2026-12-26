import { useEffect, useState } from 'react'
import { request } from './Scope'
import { catalog, trial, type EngineData } from './engine'

const modules = [
  ['数据集管理', 'M3 6a9 3 0 1 0 18 0a9 3 0 1 0-18 0v12a9 3 0 0 0 18 0V6M3 12a9 3 0 0 0 18 0'],
  ['指标管理', 'M4 4v16h16M9 15v-4m5 4V5m5 10V8'],
  ['标签管理', 'M3 4h9l9 9-8 8-10-10ZM8 8h.1'],
  ['洞察管理', 'M10 18c0-3-5-4-5-9a7 7 0 0 1 14 0c0 5-5 6-5 9ZM10 21h4'],
  ['任务中心', 'M9 4H4v17h16V4h-5M9 3h6v4H9zM8 14l3 3 5-6'],
]
const num = (n: number) => n.toLocaleString('zh-CN')
const pct = (n: number, total: number) => total ? (100 * n / total).toFixed(1) + '%' : '暂无分母'
type Task = { name: string; detail: string; version: string; time: string; failed: boolean }
function record(name: string, detail: string, data?: EngineData): Task {
  return { name, detail, version: data ? data.revision.slice(0, 8) : '—',
    time: new Date().toLocaleTimeString('zh-CN', { hour12: false }), failed: !data }
}
function Fields({ source }: { source: EngineData['sources'][number] }) {
  return <div className="ae-fields">
    <b>{source.name}</b>
    <div>{source.fields.map(([field, kind]) => <code key={field}>{field} <small>{kind}</small></code>)}</div>
  </div>
}

function Datasets({ data }: { data: EngineData }) {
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
          {title} <small>{[catalog.length,data.sources.length,audits.length][i]}</small>
        </button>)}</div>
      {tab !== 2 && <input type="search" aria-label="搜索目录" value={query} onChange={e => search(e.target.value)}
        placeholder={tab ? '搜索表名、字段或用途' : '搜索数据集或来源表'} />}
    </div>
    <div className="ae-panel">
      {tab === 0 && <>
        <div className="ae-line ae-head"><span>数据集 / 记录粒度</span><span>统计范围</span><span>记录数</span><span>覆盖人数</span></div>
        {items.map(([key,title,grain,period,names,note]) => <details key={key}>
          <summary className="ae-line">
            <span><b>{title}</b><small>{grain}</small></span><span>{period}</span>
            <span>{num(data.datasets[key][0])}</span><span>{num(data.datasets[key][1])}</span>
          </summary>
          <div className="ae-body"><p>{note}</p>
            {data.sources.filter(s => names.split(' ').includes(s.name)).map(s => <Fields key={s.name} source={s}/>)}
          </div>
        </details>)}
      </>}
      {tab === 1 && sources.map(s => <details key={s.name}>
        <summary className="ae-source"><span><b>{s.name}</b><small>{s.note}</small></span>
          <span>{s.usage}</span><span>{num(s.rows)} 行 · {s.fields.length} 字段</span></summary>
        <div className="ae-body"><Fields source={s}/></div>
      </details>)}
      {tab === 2 && audits.map(([name,count,unit,note]) => <div key={name} className="ae-row">
        <div><b>{name}</b><small>{note}</small></div><strong className={count ? 'ae-warn' : ''}>{count ? num(count) + ' ' + unit : '核对通过'}</strong>
      </div>)}
      {((tab === 0 && !items.length) || (tab === 1 && !sources.length)) &&
        <div className="ae-body">没有匹配结果。<button onClick={() => search('')}>清空搜索</button></div>}
    </div>
    <p className="ae-note">{['点击数据集查看统计口径和来源字段。覆盖人数按在册工号去重。','表行数包含范围外记录，业务数据集会按人员范围与期间重新筛选。','检查结果仅供核对，原始文件保持只读。'][tab]}</p>
  </>
}

function Review({ data, page, limit, run, go }: {
  data: EngineData; page: number; limit: number; run: (n: number) => void; go: (page: number) => void
}) {
  const [draft, edit] = useState(limit)
  const total = data.datasets.staff[1]
  const { eligible, unknown, hit, miss } = trial(total, data.histogram, limit)
  const metrics = [
    ['集团在册人数', num(total) + ' 人', '基准日在册，按工号去重'],
    ['考核有记录人数', num(data.datasets.reviews[1]) + ' 人', '2023—2025 年至少出现一个考核年度'],
    ['三年资料完整率', pct(eligible,total), num(eligible) + ' 人资料完整 ÷ ' + num(total) + ' 人在册'],
    ['优秀达标占比', pct(hit,eligible), num(hit) + ' 人至少 ' + limit + ' 次优秀 ÷ ' + num(eligible) + ' 人资料完整'],
  ]
  return <>
    {page === 1 && <div className="ae-panel">{metrics.map(([title,value,text]) =>
      <div className="ae-row" key={title}><div><b>{title}</b><small>{text}</small></div><strong>{value}</strong></div>)}</div>}
    {page === 2 && <div className="ae-panel ae-body">
      <h3>三年考核优秀次数</h3>
      <p>只评估三个年度各有一条有效考核记录的在册员工。选择命中条件后试算。</p>
      <div className="ae-tools"><div className="ae-tabs">{[1,2,3].map(n =>
        <button key={n} aria-pressed={draft === n} onClick={() => edit(n)}>至少 {n} 次</button>)}</div>
        <button className="ae-primary" onClick={() => run(draft)}>运行试算</button></div>
      <b aria-live="polite">当前结果 · 至少 {limit} 次优秀{draft !== limit && '（新条件尚未试算）'}</b>
      <div className="ae-stats">{[['命中',hit],['未命中',miss],['资料不足',unknown]].map(([name,n]) =>
        <div key={name}>{name}<strong>{num(Number(n))} 人</strong></div>)}</div>
      <button className="ae-link" onClick={() => go(3)}>查看这次试算的集团解读 →</button>
    </div>}
    {page === 3 && <div className="ae-panel ae-body">
      <b className="ae-eyebrow">集团 · 规则解读</b>
      <h3>{eligible ? '三年内至少 ' + limit + ' 次优秀的员工占可评估人员的 ' + pct(hit,eligible) : '目前没有可评估人员'}</h3>
      <p>在册 {num(total)} 人中，有 {num(eligible)} 人三年资料完整，其中 {num(hit)} 人达到当前条件。
        {unknown > 0 && '另有 ' + num(unknown) + ' 人资料不足，单独列示。'}</p>
      <p>这项比例只描述考核记录完整的人群。比较不同单位前，先核对各单位资料覆盖率和考核标准。</p>
      <button className="ae-link" onClick={() => go(2)}>调整标签条件 →</button>
    </div>}
    <div className="ae-panel ae-body">
      <h3>2023—2025 年优秀次数分布</h3>
      <p>来源于员工年度考核 · 共 {num(eligible)} 名可评估员工</p>
      {data.histogram.map((n,i) => <div className="ae-bar" key={i}><span>{i} 次</span>
        <div><i style={{ width: (eligible ? 100*n/eligible : 0) + '%', background: i >= limit ? 'var(--jade)' : 'var(--secondary)' }}/></div>
        <b>{num(n)} 人</b></div>)}
    </div>
  </>
}

export function AnalysisEngine({ back }: { back: () => void }) {
  const [page, go] = useState(0)
  const [batch, reload] = useState(0)
  const [limit, setLimit] = useState(2)
  const [data, set] = useState<EngineData>()
  const [failed, fail] = useState(false)
  const [tasks, log] = useState<Task[]>([])
  const loading = !data && !failed
  function refresh() { set(undefined); fail(false); reload(n => n+1) }
  useEffect(() => {
    const controller = new AbortController()
    const action = batch ? '重新读取' : '载入分析数据'
    request({ op: 'analysis' }, controller.signal).then((d: EngineData) => {
      if (controller.signal.aborted) return
      const initial = trial(d.datasets.staff[1], d.histogram, 2)
      const task = record(action, d.sources.length + ' 张来源表 · 默认至少 2 次优秀，命中 ' + num(initial.hit) + ' 人', d)
      setLimit(2)
      set(d)
      log(list => [task,...list])
    }).catch(() => {
      if (controller.signal.aborted) return
      fail(true)
      log(list => [record(action, '读取失败，请检查本地数据文件及版本'),...list])
    })
    return () => controller.abort()
  }, [batch])
  function run(n: number) {
    if (!data) return
    const result = trial(data.datasets.staff[1], data.histogram, n)
    const task = record('三年考核试算', '至少 ' + n + ' 次优秀，命中 ' + num(result.hit) + ' 人', data)
    log(list => [task,...list])
    setLimit(n)
  }
  return <div className="ae">
    <header><button onClick={back}>← 工作台首页</button><b>AI 分析引擎</b>
      <span>{data ? (data.edition === 'simulation' ? '模拟数据 · ' : '本地数据 · ') : ''}只读试算</span>
    </header>
    <div className="ae-shell">
      <nav aria-label="分析模块">{modules.map(([title,path], i) =>
        <button key={title} aria-label={title} aria-current={page === i ? 'page' : undefined} onClick={() => go(i)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path}/></svg>
          <span>{title}</span><span className="ae-short">{title.replace(/管理|中心$/, '')}</span>
        </button>)}</nav>
      <main key={page}>
        <section>
          <div className="ae-tools"><div><h2>{modules[page][0]}</h2>
            <small>{data ? '集团全体在册 · ' + data.date + ' · ' + data.version : '本地 DuckDB'}</small>
          </div><button className="ae-refresh" disabled={loading} onClick={refresh}>{loading ? '读取中' : '重新读取'}</button></div>
          {page === 4 ? <>
            <div className="ae-panel">
              {loading && <div className="ae-body" role="status">正在读取本地数据…</div>}
              {tasks.map((task,i) => <div key={i} className="ae-row"><div><b>{task.name}</b>
                <small>{task.time} · 批次 {task.version} · {task.detail}</small></div>
                <strong className={task.failed ? 'ae-warn' : ''}>{task.failed ? '失败' : '完成'}</strong></div>)}
            </div><p className="ae-note">只记录本次进入分析引擎后的操作。重新读取将恢复默认条件，返回工作台首页后清空记录。</p>
          </> : data ? page === 0 ? <Datasets data={data}/> :
            <Review page={page} data={data} limit={limit} run={run} go={go}/> :
            <div className="ae-panel ae-body" role="status">{failed ? <>
              <h3>未能读取分析数据</h3><p>请检查插件 data 目录中的数据文件、版本与本地运行环境，再重新读取。</p>
            </> : '正在检查数据来源与统计范围…'}</div>}
        </section>
      </main>
    </div>
  </div>
}
