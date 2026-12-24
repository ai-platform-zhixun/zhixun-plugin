import { identityFields, sheet, type Data, type Grid } from './analysis.ts'
import { catalog, type Key } from './studio.ts'
import type { HourSpec } from './explore.ts'

type Rule = 'numbers' | 'frequency' | 'year' | 'filled' | 'rotation' | 'covered' | 'grouped'
type Field = {
  id: Key
  name: string
  unit: string
  part: number
  col: number
  rule: Rule
  scope: boolean
  timeline: boolean
  note: string
}
const f = (id: Key, name: string, opts: Partial<Omit<Field, 'id' | 'name'>> = {}): Field => ({
  id,
  name,
  unit: '人',
  part: 0,
  col: 1,
  rule: 'numbers',
  scope: false,
  timeline: false,
  note: '',
  ...opts,
})
const freq = (id: Key, name: string, col: number, unit = '条', rule: Rule = 'frequency') =>
  f(id, name, { col, rule, unit, timeline: rule === 'year' })
export const fields = {
  jobs: f('posts', '岗位人数', { scope: true, note: '前十岗位 · 占比按全部在册' }),
  levels: f('posts', '职级人数', { scope: true, part: 1 }),
  sequence: f('posts', '业务序列内职级', { scope: true, part: 2 }),
  schooling: f('education', '学历人数', { scope: true }),
  degrees: f('education', '学位人数', { scope: true, part: 1 }),
  majors: f('majors', '专业人数', { scope: true, note: '前十专业 · 占比按全部在册' }),
  ages: f('ages', '年龄段人数', { scope: true }),
  managers: f('ages', '中层年龄段', { part: 1, note: '总监及副总监' }),
  tenure: f('tenure', '司龄分布', { scope: true }),
  postYears: f('tenure', '现岗年限分布', { scope: true, part: 1 }),
  gender: f('mix', '性别登记', { scope: true }),
  parties: f('mix', '党群类别', { scope: true, part: 1 }),
  ethnic: f('mix', '民族登记', { scope: true, part: 2 }),
  status: f('status', '人员状态', { scope: true, note: '快照日在册口径' }),
  moves: f('moves', '年内异动人数', { scope: true, note: '按事项分别去重 · 不合计' }),
  rotation: f('rotation', '轮岗计划人数', { scope: true, note: '累计与未来区间重叠 · 不合计' }),
  rotationGap: f('rotation', '累计与未来计划差额', {
    rule: 'rotation',
    note: '截至次年末累计减去快照次日至次年末计划',
  }),
  retirement: f('retirement', '分年预计退休人数', { timeline: true, scope: true }),
  coverage: f('coverage', '资格和测评覆盖', { scope: true, rule: 'covered', note: '历史登记 · 交集单列' }),
  certificates: f('coverage', '资格类别人数', { scope: true, part: 1, note: '同一人可有多类资格' }),
  certEntries: f('coverage', '资格类别记录数', { unit: '条', part: 1, col: 2 }),
  reviews: f('reviews', '测评登记人数', { scope: true, note: '起始年和类型分别统计' }),
  reviewEntries: f('reviews', '测评记录数', { unit: '条', col: 2 }),
  orgGrades: f('reviews', '年度分等级考核人数', { part: 1, col: 2, scope: true }),
  outputs: f('outputs', '任务与材料关联人数', { scope: true, rule: 'grouped' }),
  documents: f('outputs', '签报与文稿份数', { unit: '份', rule: 'grouped' }),
  identity: f('identity', '主档字段登记情况', { rule: 'filled', unit: '项', note: '按当前可见的主档字段核对' }),
  serviceGap: f('service', '司龄与现岗时间差', { unit: '个月' }),
  service: f('service', '司龄与任职时间', { unit: '个月', note: '截至快照日的整月数' }),
  school: freq('school', '按学历统计教育经历', 2, '段'),
  roles: freq('history', '按任职类型统计经历', 3, '段'),
  roleYears: freq('history', '分年新增任职段', 0, '段', 'year'),
  experience: f('experience', '晋升与轮岗事件', { rule: 'grouped', unit: '次' }),
  changes: freq('changes', '按异动原因统计', 1),
  changeYears: freq('changes', '分年异动次数', 0, '次', 'year'),
  cert: freq('cert', '按等级统计资格', 1),
  certYears: freq('cert', '分年颁发资格', 2, '条', 'year'),
  assessments: freq('assessment', '各类型测评分项数', 1, '项'),
  assessmentYears: freq('assessment', '分年测评分项数', 0, '项', 'year'),
  gradeYears: f('grades', '历年考核登记条数', {
    rule: 'grouped',
    unit: '条',
    timeline: true,
    note: '同年各等级条数相加 · 不折算分值',
  }),
  results: f('results', '累计关联材料', { rule: 'grouped', unit: '份' }),
  resultsYear: f('results', '本年关联材料', { rule: 'grouped', unit: '份' }),
  rewards: f('rewards', '分类奖惩登记', { unit: '条', note: '包含已撤销记录' }),
  revoked: f('rewards', '分类撤销记录', { unit: '条', col: 2 }),
} as const
export type Metric = keyof typeof fields
export type FieldSpec = Omit<HourSpec, 'by' | 'metric' | 'calc'> & {
  by: 'field'
  metric: Metric
  calc: HourSpec['calc'] | 'share'
}
type Pair = [string, number]
function pairs(x: Data, metric: Metric, g: Grid): Pair[] {
  const { rule, col } = fields[metric]
  const out = new Map<string, number>()
  const number = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
  const year = (v: unknown) => String(v ?? '').match(/^\d{4}/)?.[0]
  if (rule === 'filled') {
    const n = g.rows.filter((r) => String(r[1] ?? '').trim()).length
    return n
      ? [
          ['已登记', n],
          ['待补充', identityFields.split(' ').length - n],
        ]
      : []
  }
  if (metric === 'serviceGap') {
    const tenure = g.rows.find((r) => r[0] === '司龄')?.[1],
      current = g.rows.find((r) => r[0] === '现岗')?.[1]
    return number(tenure) && number(current) ? [['司龄减现岗', tenure - current]] : []
  }
  if (rule === 'rotation') {
    const total = g.rows.find((r) => r[0] === '累计至 2027 年底')?.[1]
    const future = g.rows.find((r) => r[0] === '未来至 2027 年底')?.[1]
    return number(total) && number(future) && total >= future ? [['累计与未来差额', total - future]] : []
  }
  for (const row of g.rows) {
    let name = String(row[0] ?? '').trim() || '未登记',
      v = row[col]
    if (rule === 'frequency' || rule === 'year') {
      const label = rule === 'year' ? year(v) : String(v ?? '').trim() || '未登记'
      if (label) out.set(label, (out.get(label) ?? 0) + 1)
      continue
    }
    if (metric === 'orgGrades') name += ' · ' + (row[1] ?? '未登记')
    if (metric === 'gradeYears') {
      const y = year(row[0])
      if (y && number(row[2])) out.set(y, (out.get(y) ?? 0) + row[2])
      continue
    }
    if (!number(v)) continue
    if (metric === 'outputs' && !name.endsWith('人数')) continue
    if (metric === 'documents' && !name.endsWith('份数')) continue
    if (metric === 'results' && name.startsWith('本年')) continue
    if (metric === 'resultsYear' && !name.startsWith('本年')) continue
    if (metric === 'experience' && !name.endsWith('事件数')) continue
    out.set(name, v)
  }
  if (rule === 'covered' && number(x.reviews)) out.set('有测评登记', x.reviews)
  return Array.from(out)
}
export function fieldRows(x: Data, k: Metric) {
  const meta = fields[k]
  if (!meta || catalog[meta.id].kind !== (x.person ? 'person' : 'org')) throw Error('scope')
  const g = sheet(x, meta.id)[meta.part]
  const rows = pairs(x, k, g)
  if (meta.timeline) rows.sort(([a], [b]) => a.localeCompare(b, 'zh-CN', { numeric: true }))
  return rows.map(([label, raw], key) => ({ label, raw, n: 1, key }))
}
export function offered(x: Data) {
  const items = []
  for (const metric of Object.keys(fields) as Metric[]) {
    const f = fields[metric]
    if (catalog[f.id].kind !== (x.person ? 'person' : 'org')) continue
    // Some snapshots omit a whole factual section. Never synthesize a value for it.
    let count = 0
    try {
      count = fieldRows(x, metric).length
    } catch {
      continue
    }
    if (count)
      items.push({
        by: 'field' as const,
        metric,
        name: f.name,
        count,
        share: f.scope && x.count > 0,
        timeline: f.timeline,
        source: f.id,
        tab: catalog[f.id].tab,
      })
  }
  return items
}
export function validField(s: FieldSpec) {
  if (typeof s.metric !== 'string' || !Object.hasOwn(fields, s.metric)) return false
  const f = fields[s.metric]
  return (
    (s.calc === 'value' ||
      s.calc === 'meanGap' ||
      s.calc === 'medianGap' ||
      (s.calc === 'share' && f.scope) ||
      (s.calc === 'delta' && f.timeline)) &&
    (s.chart !== 'line' || (f.timeline && s.order === 'natural'))
  )
}
export const prompts: Record<'org' | 'person', string[][]> = {
  org: [
    [],
    ['各学历占在册人数的比例', '人数最多的三个岗位', '现岗年限分布与均值相差多少？', '按年龄段列出人数'],
    ['当前人员状态占比', '累计与未来轮岗计划相差多少人？', '年内异动人数从高到低排列', '分年展示预计退休人数'],
    ['资格和测评覆盖率对比', '按资格类别统计记录数', '各年度测评登记人数', '签报与文稿各有多少份？'],
  ],
  person: [
    [],
    ['司龄和现岗时间相差多少个月？', '用条形图对比司龄和任职时间', '按学历统计教育经历', '主档还有多少字段待补充？'],
    ['按任职类型统计经历', '分年展示异动次数', '晋升和轮岗事件对比', '按异动原因统计'],
    ['按等级统计资格', '分年展示颁发资格数量', '按类型对比测评分项数', '分年统计测评分项'],
    ['比较本年签报和研究文稿份数', '分年展示考核登记条数', '奖惩登记和撤销记录各有多少？', '对比本年与累计关联材料'],
  ],
}
