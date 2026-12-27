import {SourceFields,type SourceProps} from './SourceFields'
import { useState } from 'react'
import { catalog, trial, type EngineData } from './engine'
const num = (n: number) => n.toLocaleString('zh-CN')
function Fields({ source }: { source: EngineData['sources'][number] }) {
  return <div className="ae-fields">
    <b>{source.name}</b>
    <div>{source.fields.map(([field, kind]) => <code key={field}>{field} {kind}</code>)}</div>
  </div>
}

export function Datasets(props:SourceProps & {data:EngineData}) {
  const {data}=props
  const [tab, change] = useState(1)
  const [query, search] = useState('')
  const match = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase())
  const items = catalog.filter(row => match(row.join(' ')))
  const c = data.checks
  const result = trial(data.datasets.staff[1], data.histogram, 2)
  const audits = [
    ['组织归属', c.missingOrg, '人部门待核', num(c.departments) + ' 个部门名称对应 ' + num(c.pairs) + ' 个不同的归属编号。跨单位同名部门按编号区分，待核人员计入单位。'],
    ['考核完整性', result.unknown, '人资料不足', '三年均有唯一有效记录的员工共 ' + num(result.eligible) + ' 人。存在重复年度或空等级的共 ' + num(c.invalid) + ' 人。'],
    ['项目工时', c.monthDiff, '个人月待核', '按员工与月份对比项目明细合计和月表登记的项目工时。'],
    ['基础关系', c.issues, '条异常', '核对主岗、行政归属、借调、职责重叠及期间冲突。'],
    ['资料覆盖', c.emptyTables, '张业务表暂无记录', '仅统计核心业务表。空表表示尚无对应资料，不能推断员工不符合条件。'],
  ] as const
  return <>
    <div className="ae-tools">
      <div className="ae-tabs">{[1,0,2,3].map(i =>
        <button key={i} aria-pressed={tab === i} onClick={() => { change(i); search('') }}>
          {['业务数据集','业务库','质量检查','标签库'][i]} {[catalog.length,data.sources.length,audits.length,data.profile.length][i]}
        </button>)}</div>
      {tab < 2 && <input type="search" aria-label={tab?"搜索来源表":"搜索目录"} value={query} onChange={e => search(e.target.value)}
        placeholder={tab ? '搜索表名、字段或语义' : '搜索数据集或来源表'} />}
    </div>
    {tab===1?<SourceFields {...props} query={query} resetSearch={()=>search('')}/>:<div className="ae-panel">
      {tab === 3 && <>
        <div className="ae-line"><b>标签库　{data.profileFile}</b><span>语义、规则、结果与洞察</span></div>
        {data.profile.map(t=><div className="ae-row" key={t.name}><div><b>{t.note}</b>
          <span className="ae-detail">{t.name}</span></div><strong>{num(t.rows)} 条</strong></div>)}
      </>}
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
      {tab === 2 && audits.map(([name,count,unit,note]) => <div key={name} className="ae-row">
        <div><b>{name}</b><span className="ae-detail">{note}</span></div><strong className={count ? 'ae-warn' : ''}>{count ? num(count) + ' ' + unit : '核对通过'}</strong>
      </div>)}
      {(tab === 0 && !items.length) &&
        <div className="ae-body">没有匹配结果。<button onClick={() => search('')}>清空搜索</button></div>}
    </div>}
  </>
}
