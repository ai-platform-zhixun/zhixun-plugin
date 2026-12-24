import type { Data } from './analysis'
import type { Member } from './portrait'
import type { Key } from './studio'
const groups = { day: '逐日', weekday: '按星期', member: '部门成员', peer: '下属组织' }
const metrics = { hours: '工时', start: '上班时间', end: '下班时间', n: '记录人数' }
const calcs = { value: '', delta: '较前一记录日变化', medianGap: '与中位数之差', meanGap: '与均值之差' }
export const charts = { bar: '条形图', line: '折线图', heat: '热力图', table: '表格' }
export type Spec = {
  by: keyof typeof groups
  metric: keyof typeof metrics
  calc: keyof typeof calcs
  order: 'natural' | 'desc' | 'asc'
  limit: number
  chart: keyof typeof charts
}
export function validSpec(s: unknown): s is Spec {
  if (!s || typeof s !== 'object') return false
  const r = s as Spec
  const has = (obj: object, k: unknown) => typeof k === 'string' && Object.hasOwn(obj, k)
  return (
    Object.keys(r).length === 6 &&
    has(groups, r.by) &&
    has(metrics, r.metric) &&
    has(calcs, r.calc) &&
    has(charts, r.chart) &&
    ['natural', 'desc', 'asc'].includes(r.order) &&
    Number.isInteger(r.limit) &&
    r.limit >= 0 &&
    r.limit <= 50 &&
    (r.by === 'day' || r.calc !== 'delta') &&
    (!['member', 'peer'].includes(r.by) || r.metric === 'hours') &&
    (r.chart !== 'line' || (r.order === 'natural' && ['day', 'weekday'].includes(r.by)))
  )
}
export function validSet(v: unknown, person: boolean) {
  return (
    Array.isArray(v) &&
    v.length <= 6 &&
    v.every((s) => validSpec(s) && (!person || (['day', 'weekday'].includes(s.by) && s.metric !== 'n')))
  )
}
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
function series(x: Data, by: Spec['by'], metric: Spec['metric'], members?: Member[]) {
  if (by === 'member')
    return !x.person && x.path.length === 2
      ? (members ?? []).flatMap((r, i) =>
          finite(r.hours) ? [{ label: r.name || '成员 ' + (i + 1), raw: r.hours, n: 1, key: i }] : [],
        )
      : []
  if (by === 'peer')
    return !x.person && x.path.length < 2
      ? ((x.path.length ? x.depts : x.units) ?? []).flatMap((r, i) =>
          r.count && r.weeks && finite(r.hours)
            ? [{ label: r.label || '未登记', raw: r.hours, n: r.weeks, key: i }]
            : [],
        )
      : []
  if (x.person && metric === 'n') return []
  const days = [...(x.days ?? [])]
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((d) => {
      const raw = d[metric]
      return finite(raw) && d.n > 0
        ? [
            {
              label: d.date.slice(5).replace('-', '/'),
              raw,
              n: metric === 'start' ? d.ins : metric === 'end' ? d.outs : d.n,
              key: Date.parse(d.date),
            },
          ]
        : []
    })
  if (by === 'day') return days
  return [...'一二三四五六日'].flatMap((label, i) => {
    const set = days.filter((d) => new Date(d.key).getUTCDay() === (i + 1) % 7)
    return set.length ? [{ label: '周' + label, raw: avg(set.map((d) => d.raw)), n: set.length, key: i }] : []
  })
}
export function available(x: Data, members?: Member[]) {
  return (Object.keys(groups) as Spec['by'][]).flatMap((by) =>
    (Object.keys(metrics) as Spec['metric'][]).flatMap((metric) => {
      if (['member', 'peer'].includes(by) && metric !== 'hours') return []
      const count = series(x, by, metric, members).length
      return count ? [{ by, metric, count }] : []
    }),
  )
}
export const round = (n: number) => Number(n.toFixed(2))
export function specTitle(s: Spec) {
  const weekly = s.by === 'member' || s.by === 'peer'
  return groups[s.by] + ' · ' + (weekly ? (s.by === 'peer' ? '人均周' : '周') : '') + metrics[s.metric] + calcs[s.calc]
}
export function compute(x: Data, s: Spec, members?: Member[]) {
  if (!validSpec(s)) throw Error('plan')
  const data = series(x, s.by, s.metric, members)
  if (!data.length || ((s.calc !== 'value' || s.chart === 'line') && data.length < 2)) throw Error('insufficient')
  const sorted = data.map((d) => d.raw).sort((a, b) => a - b),
    n = sorted.length
  const middle = (sorted[Math.floor(n / 2)] + sorted[Math.floor((n - 1) / 2)]) / 2
  const baseline = s.calc === 'medianGap' ? middle : s.calc === 'meanGap' ? avg(sorted) : null
  const points = data.flatMap((d, i) => {
    if (s.calc === 'delta' && !i) return []
    const prev = s.calc === 'delta' ? data[i - 1] : null,
      base = prev?.raw ?? baseline
    return [
      {
        label: d.label,
        n: d.n,
        raw: round(d.raw),
        base: base == null ? null : round(base),
        previous: prev?.label,
        value: round(d.raw - (base ?? 0)),
      },
    ]
  })
  if (s.order !== 'natural') points.sort((a, b) => (s.order === 'desc' ? b.value - a.value : a.value - b.value))
  const rows = points.slice(0, s.limit || points.length)
  if (s.chart === 'line' && rows.length < 2) throw Error('insufficient')
  const time = s.metric === 'start' || s.metric === 'end',
    unit = s.metric === 'hours' ? '小时' : time ? '分钟' : '人'
  const id: Key = x.person
    ? 'duty'
    : s.by === 'peer'
      ? 'compare'
      : s.by === 'member'
        ? 'weekly'
        : time
          ? s.metric === 'start'
            ? 'start'
            : 'end'
          : 'hours'
  const note =
    s.by === 'weekday'
      ? '同星期各记录日等权平均'
      : s.by === 'day'
        ? '按有效记录日'
        : s.by === 'peer'
          ? '12/07–12/13 · 各组织有效人周均值'
          : '12/07–12/13 · 有效个人周工时'
  return { spec: s, id, rows, time, unit, note, total: data.length, title: specTitle(s) }
}
export type Exploration = ReturnType<typeof compute>
// Neither organization labels nor employee identifiers belong in model evidence.
export function expose(r: Exploration) {
  const values = r.rows.map((row) => row.value)
  const common = {
    指标: r.title,
    口径: r.note,
    有效组数: r.total,
    展示组数: r.rows.length,
    排列: r.spec.order === 'desc' ? '降序' : r.spec.order === 'asc' ? '升序' : '自然顺序',
  }
  if (r.time && r.spec.calc === 'value') {
    return {
      ...common,
      项目_对应时刻_样本: r.rows
        .slice(0, 50)
        .map((d) => [
          d.label,
          String(Math.floor(Math.round(d.value) / 60)).padStart(2, '0') +
            ':' +
            String(Math.round(d.value) % 60).padStart(2, '0'),
          d.n,
        ]),
    }
  }
  return {
    ...common,
    单位: r.unit,
    最高: Math.max(...values),
    最低: Math.min(...values),
    ...(r.spec.by === 'member'
      ? {
          处理情况: '已逐人计算并按要求排序，以下为当前展示范围内的统计。',
          ...(r.rows[0].base != null
            ? {
                比较基准小时: r.rows[0].base,
                高于基准人数: values.filter((v) => v > 0).length,
                等于基准人数: values.filter((v) => v === 0).length,
                低于基准人数: values.filter((v) => v < 0).length,
              }
            : {}),
        }
      : {
          项目_原值_基准_结果_样本: r.rows
            .slice(0, 50)
            .map((v, i) => [r.spec.by === 'peer' ? '分组' + (i + 1) : v.label, v.raw, v.base, v.value, v.n]),
        }),
  }
}

export function respectRequest(text: string, plan: Spec[]): Spec[] {
  const forms = [
    ...new Set(
      (text.match(/热力图|热图|条形图|柱状图|折线图|表格/g) ?? []).map((word): Spec['chart'] =>
        word.startsWith('热') ? 'heat' : word === '折线图' ? 'line' : word === '表格' ? 'table' : 'bar',
      ),
    ),
  ]
  const needs: Spec['metric'][] = []
  if (/上班|上下班/.test(text)) needs.push('start')
  if (/下班/.test(text)) needs.push('end')
  if (/工时|工作时长/.test(text)) needs.push('hours')
  if (/记录人数|打卡人数/.test(text)) needs.push('n')
  const queries = plan.filter((r) => !needs.length || needs.includes(r.metric))
  if (needs.some((k) => !queries.some((s) => s.metric === k))) throw Error('plan')
  const count = text.match(/前(50|[1-4]\d|[1-9])(?!\d)/)
  return queries.map((r) => {
    if (/按星期|星期几/.test(text) && r.by !== 'weekday') throw Error('plan')
    if (/增量|较前一|较上一|增加最多/.test(text) && r.calc !== 'delta') throw Error('plan')
    const result = { ...r, chart: forms.length === 1 ? forms[0] : r.chart, limit: count ? Number(count[1]) : r.limit }
    if (/降序|从高到低|增加最多|增量最大/.test(text)) result.order = 'desc'
    if (/升序|从低到高/.test(text)) result.order = 'asc'
    // A clock trend plots times. Only an explicit comparison should plot differences.
    if (
      /上班|下班/.test(text) &&
      !/较前|较上|前一个|上一记录|前一记录|变化量|增量|差值|相差|差异|基准|提前|推迟|均值之差|中位数|偏离|分钟|比上/.test(text)
    ) {
      result.calc = 'value'
      if (/按日|每日|逐日|走势|趋势/.test(text) && !/星期|按周/.test(text)) result.by = 'day'
      if (result.chart === 'line') result.order = 'natural'
    }
    if (!validSpec(result)) throw Error('plan')
    return result
  })
}
