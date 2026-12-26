import { useState } from 'react'
import { sourceKey } from './field-dictionary'
import {
  comparisons, sourceOps, sourceOption, type Binding, type Config, type SourceOp,
  type SourceRule, type Subject,
} from './tag-model'

type Props = { c: Config; bindings: Binding[]; change: (value: Partial<Config>) => void }
const number = new Intl.NumberFormat('zh-CN')
const denominator = 'core.work_month.hours'
const operations = (field: Binding, subject: Subject) =>
  (field.rule?.ops ?? []).filter(op => subject === 'person' || !['raw','number','years'].includes(op))

export function selectSource(field: Binding, subject: Subject): SourceRule {
  const options = operations(field,subject)
  const op = options.includes('percent') ? 'percent' : options[0]
  return { path: sourceKey(field), op, period: field.rule?.periods[0] ?? '',
    other: op === 'percent' ? denominator : '', cmp: '', value: '' }
}

export function DirectoryPicker({ c, bindings, change }: Props) {
  const [query, search] = useState('')
  const [table, select] = useState('')
  const [only, filter] = useState(false)
  const [page, turn] = useState(0)
  const tables = new Map(bindings.map(b => [b.source,b.tableName]))
  const terms = query.trim().toLowerCase().split(/\s+/)
  const usable = (b: Binding) => b.valid && operations(b,c.subject).length > 0
  const rows = bindings.filter(b => {
    if ((only && !usable(b)) || (table && table !== b.source)) return false
    const text = [b.label,b.tableName,sourceKey(b)].join(' ').toLowerCase()
    return terms.every(t => text.includes(t))
  }).sort((a,b) => Number(usable(b)) - Number(usable(a)))
  const current = bindings.find(b => sourceKey(b) === sourceOption(c).path)
  const size = 30
  const last = Math.max(0, Math.ceil(rows.length/size)-1)
  const index = Math.min(page,last)
  return <section className="fr-directory" aria-label="完整字段目录">
    <div className="fr-heading">
      <h3>选择业务字段</h3>
      <span>{tables.size} 张表和视图 · {bindings.length} 个字段</span>
      <label><input type="checkbox" checked={only} onChange={e => {filter(e.target.checked);turn(0)}}/>仅看可计算</label>
    </div>
    <div className="fr-search">
      <input type="search" aria-label="搜索业务字段" placeholder="搜索业务名称、表名或字段名" value={query}
        onChange={e => {search(e.target.value);turn(0)}}/>
      <select aria-label="筛选来源表" value={table} onChange={e => {select(e.target.value);turn(0)}}>
        <option value="">全部来源表</option>
        {[...tables].map(([k,label]) => <option key={k} value={k}>{label} · {k}</option>)}
      </select>
    </div>
    {current && <div className="fr-choice">已选　<b>{current.label}</b>　{sourceKey(current)}</div>}
    <div className="fr-list" key={[table,query,page,only,c.subject].join('|')}>
      {rows.slice(index*size,index*size+size).map(b => {
        const key = sourceKey(b)
        const active = current?.id === b.id
        return <button key={b.id} type="button" disabled={!usable(b)} aria-pressed={active}
          title={b.note} onClick={() => { if(!active) change({option:selectSource(b,c.subject)}) }}>
          <span><b>{b.label}</b>{b.unit && '（'+b.unit+'）'}<span className="fr-origin">{b.tableName} · {key}</span></span>
          <span>{number.format(b.rule?.count ?? 0)} 行有值</span>
          <span>{active?'已选择':usable(b)?'选择':b.rule?.reason||'当前对象不可用'}</span>
        </button>
      })}
      {!rows.length && <p>没有匹配字段。<button type="button" className="tg-link"
        onClick={() => {search('');select('');filter(false);turn(0)}}>清空筛选</button></p>}
    </div>
    <div className="fr-pages">
      <span>匹配 {rows.length} 个 · 可计算 {rows.filter(usable).length} 个</span>
      {last>0 && <><button type="button" disabled={!index} onClick={() => turn(index-1)}>上一页</button>
        <span>{index+1} / {last+1}</span>
        <button type="button" disabled={index===last} onClick={() => turn(index+1)}>下一页</button></>}
    </div>
  </section>
}

export function FieldRuleEditor({ c, bindings, change }: Props) {
  const rule = sourceOption(c)
  const field = bindings.find(b => sourceKey(b)===rule.path)
  if (!field?.valid || !field.rule || !operations(field,c.subject).includes(rule.op))
    return <div role="alert" className="tg-error">字段已失效，请返回上一步重新选择。</div>
  const set = (patch: Partial<SourceRule>) => change({option:{...rule,...patch}})
  const text = rule.op === 'raw'
  const base = bindings.find(b => sourceKey(b)===rule.other)
  const periods = field.rule.periods
  const choices = text && field.column==='sex_code' ? ['女','男'] :
    text && field.kind==='BOOLEAN' ? ['是','否'] : []
  return <div className="tg-columns fr-rules">
    <div className="tg-block">
      <h3>引用字段</h3>
      {[field,base].map(b => b && <div key={b.id} className="fr-fact">
        <strong>{b.label}</strong><span>{b.tableName}</span><code>{sourceKey(b)}</code>
        <span>{b.unit || b.kind} · {number.format(b.rule?.count ?? 0)} 行有值</span>
        <p>{b.note}</p>
      </div>)}
    </div>
    <div className="tg-block">
      <h3>规则配置</h3>
      <div className="tg-grid">
        <label>取值方式<select value={rule.op} onChange={e => {
          const op = e.target.value as SourceOp
          set({op, other:op==='percent'?denominator:'', cmp:'', value:''})
        }}>{operations(field,c.subject).map(op => <option key={op} value={op}>{sourceOps[op]}</option>)}</select></label>
        {!!periods.length && <label>统计期间<select value={rule.period} onChange={e => set({period:e.target.value})}>
          {periods.map(p => <option key={p}>{p}</option>)}</select></label>}
      </div>
      <div className="tg-formula">
        {rule.op==='percent' ? field.label+'合计 ÷ '+base?.label+'合计 × 100%' :
          rule.op==='years' ? '从'+field.label+'至基准日的完整年数' : field.label+' · '+sourceOps[rule.op]}
      </div>
      {rule.op==='percent' && <p>只使用同人同月的已结算工时。分母无效、数据重复或分子超出实际工时均列为资料不足。</p>}
      {c.subject!=='person' && <p>按基准日在册归属汇总有效记录。验证时可查看覆盖人数和排除原因。</p>}
      <div className="tg-grid">
        <label>结果形式<select value={rule.cmp} onChange={e => set({cmp:e.target.value,value:''})}>
          <option value="">保留{text?'字段值':'计算值'}</option>
          {Object.entries(comparisons).filter(([key]) => !text || ['eq','ne'].includes(key)).map(([key,label]) =>
            <option key={key} value={key}>判定 · {label}</option>)}
        </select></label>
        {rule.cmp && <label>比较值{rule.op==='percent'?'（%）':''}
          {choices.length ? <select aria-label="比较值" value={rule.value} onChange={e => set({value:e.target.value})}>
            <option value="">请选择</option>{choices.map(v => <option key={v}>{v}</option>)}
          </select> : <input aria-label="比较值" type={text?'text':'number'} step="any" maxLength={100}
            placeholder={rule.op==='percent'?'例如 20 表示 20%':'输入比较值'} value={rule.value}
            onChange={e => set({value:e.target.value})}/>}
        </label>}
      </div>
      {rule.cmp && <p>满足条件记为命中，不满足记为未命中。缺少有效记录时保留资料不足。</p>}
    </div>
  </div>
}
