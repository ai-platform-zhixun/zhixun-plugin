import type { Snapshot } from './source'
export const labels = {
  metrics: '指标卡',
  bar: '条形图',
  ring: '环形图',
  table: '表格',
  line: '折线图',
  heat: '热力图',
  read: '解读',
  sort: '降序',
  reset: '恢复默认',
} as const
export type Op = keyof typeof labels
const card = (tab: number, title: string, unit: string, ...modes: Op[]) => ({ tab, title, unit, modes })
export const fields = {
  education: card(1, '学历结构', '人', 'bar', 'ring', 'table'),
  ages: card(1, '年龄结构', '人', 'bar', 'ring', 'table'),
  status: card(2, '人员状态', '人', 'bar', 'ring', 'table'),
  moves: card(2, '人员变动', '人', 'bar', 'table'),
  coverage: card(3, '登记与测评人数', '人', 'bar', 'table'),
  outputs: card(3, '成果记录', '', 'metrics', 'table'),
  hours: card(4, '每日人均工时', '小时', 'line', 'heat', 'table'),
  start: card(4, '每日平均上班时间', '', 'line', 'table'),
  end: card(4, '每日平均下班时间', '', 'line', 'table'),
  compare: card(4, '同级周工时', '小时', 'table', 'bar'),
}
export type Id = keyof typeof fields
export type Plan = { id: Id; op: Op }
export const ids = Object.keys(fields) as Id[]
export function legal(id: Id, op: Op) {
  return (
    typeof id === 'string' &&
    typeof op === 'string' &&
    Object.hasOwn(fields, id) &&
    (op === 'read' ||
      op === 'reset' ||
      fields[id].modes.includes(op) ||
      (op === 'sort' && fields[id].modes.includes('bar')))
  )
}
export const blocked = (q: string) =>
  /不要|不要改|取消|删除|工资|薪酬|薪资|收入|绩效|谁|名单|员工明细|每个人|排名前|姓名|工号|个人|去年|去年同期|昨天|今天|明天|上月|上个月|明年|季度|上周|近[一二三四五六七八九十\d]+[天周月年]|\d+月|\d{4}年/.test(
    q,
  )
const targets: [Id, RegExp][] = [
  ['start', /上班|到岗时间/],
  ['end', /下班|离岗时间|晚走/],
  ['compare', /同级|单位对比|周工时/],
  ['hours', /每日工时|工时|工作时长|打卡时间/],
  ['ages', /年龄|岁/],
  ['education', /学历|硕士|博士|本科|专科|硕博/],
  ['status', /在岗|休假|出差|人员状态|未打卡/],
  ['moves', /轮岗|退休|晋升|入职|人员变动/],
  ['coverage', /资格|资质|测评|证书/],
  ['outputs', /任务|文稿|成果|研究报告/],
]
export function parse(q: string, current?: Id): Plan | undefined {
  q = q.replace(/\s/g, '')
  if (blocked(q)) return
  const target = targets.find(([, r]) => r.test(q))?.[0]
  const op: Op | undefined = /恢复默认|还原/.test(q)
    ? 'reset'
    : /指标卡/.test(q)
      ? 'metrics'
      : /表格|列表|明细|数据表/.test(q)
        ? 'table'
        : /环形|圆环|饼图|环图/.test(q)
          ? 'ring'
          : /条形|柱状|柱图|横条/.test(q)
            ? 'bar'
            : /排序|从多到少|从高到低|降序/.test(q)
              ? 'sort'
              : /折线|趋势/.test(q)
                ? 'line'
                : /热力|热图|按星期/.test(q)
                  ? 'heat'
                  : undefined
  const id = target ?? current ?? (op === 'heat' ? 'hours' : undefined)
  if (!id || (!target && !op && !/解读|总结|最多|最少|占比|分析一下/.test(q))) return
  return { id, op: op ?? 'read' }
}
export type Row = [string, number | null]
export function displayRows(x: Snapshot, id: Id): Row[] {
  switch (id) {
    case 'education':
    case 'ages':
    case 'status':
      return Object.entries(x[id])
    case 'moves':
      return [
        ['本年新入职', x.hired],
        ['年内已轮岗', x.transfers],
        ['年内晋升', x.promotions],
        ['未来三年预计退休', x.retire],
      ]
    case 'coverage':
      return [
        ['资格登记', x.qualified],
        ['历史 360 测评', x.reviews],
      ]
    case 'outputs':
      return [
        ['任务登记（条）', x.tasks],
        ['关联研究文稿（份）', x.reports],
      ]
    case 'compare':
      return (x.path.length ? x.depts : x.units).map((g) => [g.label ?? '未登记', g.hours])
    default:
      return x.days.map((d) => [d.date, d[id]])
  }
}
export const percent = (n: number, count: number) => (count > 0 ? ((100 * n) / count).toFixed(2) + '%' : '—')
export const descending = (a: Row, b: Row) => (b[1] ?? -Infinity) - (a[1] ?? -Infinity)
export function answerFor(x: Snapshot, id: Id, q: string): string[] {
  const rows = displayRows(x, id).filter((r): r is [string, number] => r[1] != null)
  const share = (n: number) => n + ' 人，占在册人数的 ' + percent(n, x.count)
  const [top] = rows.sort(descending)
  if (!top) return ['当前范围暂无有效记录', '没有记录的日期或分类不计为零。']
  const picked = rows.find(([label]) => q.includes(label)) ?? (/最少|最低/.test(q) ? rows.at(-1)! : top)
  const [label, n] = picked
  switch (id) {
    case 'education':
      if (/硕士(及|和)?以上|硕博/.test(q))
        return ['硕士及以上 ' + share(x.masters), '按当前组织在册 ' + x.count + ' 人计算。']
      const degree = q.match(/博士|硕士|本科|专科/)?.[0]
      if (degree && !rows.some(([s]) => s === degree)) return [degree + '未单独列出', '可查看当前学历分类。']
      if (!/博士|硕士|本科|专科|最多|最少/.test(q))
        return ['硕士及以上 ' + share(x.masters), '按当前组织在册 ' + x.count + ' 人计算。']
      return [label + ' ' + share(n), '按登记学历分类统计。']
    case 'ages':
      if (/平均/.test(q))
        return [
          x.age == null ? '平均年龄暂无记录' : '平均年龄 ' + x.age + ' 岁',
          '人数最多的年龄段为 ' + top[0] + '，共 ' + top[1] + ' 人。',
        ]
      if (/\d/.test(q) && !q.includes(label)) return ['当前只提供已汇总的年龄段', '请按图中年龄分组提问。']
      return [label + ' ' + share(n), x.age == null ? '平均年龄暂无记录。' : '当前组织平均年龄 ' + x.age + ' 岁。']
    case 'status': {
      const key = q.match(/在岗|出差|休假|未打卡/)?.[0]
      if (key && x.status[key] == null) return [key + '无单独记录', '请查看当日人员状态。']
      return [label + ' ' + share(n), '按 ' + x.date + ' 当日状态统计，未打卡不等于缺勤。']
    }
    case 'moves': {
      const match = rows.find(([s]) => q.includes(s.slice(-2)))
      if (q.includes('退休') && x.retire == null) return ['暂无预计退休数据', '未提供的数值不计为零。']
      const [title, value] = match ?? rows.find(([s]) => s.includes('入职')) ?? picked
      return [title + ' ' + value + ' 人', '各项可能涉及同一人，预计退休与年内变动分列。']
    }
    case 'coverage':
      return [
        /测评/.test(q) ? x.reviews == null ? '未登记 360 测评' : '历史 360 测评覆盖 ' + share(x.reviews) : '有资格登记 ' + share(x.qualified),
        '资格共登记 ' + x.certificates + ' 条，登记条数与人数分开统计。',
      ]
    case 'outputs':
      return ['任务登记 ' + x.tasks + ' 条，关联研究文稿' + (x.reports == null ? '未登记' : ' ' + x.reports + ' 份'), '记录数量不代表绩效评价。']
    case 'compare':
      if (/周工时/.test(q) && !/对比|比较|同级|最高|最低|最多|最少/.test(q))
        return [
          x.hours == null ? '暂无完整周记录' : '当前人均周工时 ' + x.hours + ' 小时',
          '按 ' + x.weeks + ' 个有效人周统计。',
        ]
      return [label + ' 人均周工时 ' + n + ' 小时', '按完整周的有效人周比较，未计入缺失值。']
    default: {
      const weekday = q.match(/(?:周|星期)([一二三四五六日天])/)
      const selected = x.days.filter(
        (d) =>
          d[id] != null &&
          (!weekday ||
            new Date(d.date + 'T00:00:00Z').getUTCDay() === ('一二三四五六日天'.indexOf(weekday[1]) + 1) % 7),
      )
      const format = (n: number) =>
        id === 'hours'
          ? n.toFixed(2) + ' 小时'
          : [Math.floor(Math.round(n) / 60), Math.round(n) % 60].map((k) => String(k).padStart(2, '0')).join(':')
      const text = selected.map((d) => d.date.slice(-5) + ' ' + format(d[id]!))
      if (!weekday && id === 'end' && /平均下班/.test(q) && !/最早|最晚|趋势/.test(q))
        return [x.end ? '平均下班时间 ' + x.end : '暂无有效下班记录', '按 ' + x.punches + ' 次有效打卡加权。']
      if (weekday)
        return [
          text.join('，') || '暂无对应记录',
          selected.length === 2
            ? '两天相差约 ' +
              Math.round(Math.abs(selected[1][id]! - selected[0][id]!) * (id === 'hours' ? 60 : 1)) +
              ' 分钟。'
            : '仅列出有记录的日期。',
        ]
      const low = /最早|最低|最短/.test(q)
      const [date, value] = low ? rows.at(-1)! : top
      return [
        date.slice(-5) +
          ' ' +
          fields[id].title +
          (id === 'hours' ? (low ? '最短' : '最长') : low ? '最早' : '最晚') +
          '，' +
          format(value),
        '共 ' + rows.length + ' 个有效记录日。首日 ' + text[0] + '，末日 ' + text.at(-1) + '。',
      ]
    }
  }
}
// Never send free text, numbers, or snapshot values to the model.
const vocabulary = [
  '受教育程度',
  '文凭',
  '学历',
  '年龄',
  '岁数',
  '人员状态',
  '出勤情况',
  '人员变动',
  '入职',
  '资格登记',
  '测评',
  '研究文稿',
  '工时',
  '上班',
  '下班',
  '同级',
  '钟点',
  '离开办公室',
  '到办公室',
  '每天',
  '甜甜圈',
  '圆形占比',
  '横着排',
  '用长条',
  '逐行列出',
  '一行一个',
  '排行',
  '高低顺序',
  '画条线',
  '走势',
  '颜色深浅',
  '矩阵',
  '这张图',
  '占比',
  '概括',
]
export function safeWords(q: string) {
  return vocabulary.filter((w) => q.includes(w)).slice(0, 8)
}
export function validWords(words: unknown): words is string[] {
  return (
    Array.isArray(words) &&
    words.length > 0 &&
    words.length <= 8 &&
    words.every((w) => vocabulary.includes(w)) &&
    new Set(words).size === words.length
  )
}
// The same closed vocabulary remains usable when the host has no model.
export function localAlias(q: string, current?: Id) {
  const normalized = q
    .replace(/受教育程度|文凭/g, '学历')
    .replace(/岁数/g, '年龄')
    .replace(/出勤情况/g, '人员状态')
    .replace(/离开办公室/g, '下班')
    .replace(/到办公室/g, '上班')
    .replace(/甜甜圈|圆形占比/g, '环形图')
    .replace(/逐行列出|一行一个/g, '表格')
    .replace(/画条线|走势/g, '折线图')
    .replace(/横着排|用长条/g, '条形图')
    .replace(/排行|高低顺序/g, '降序')
    .replace(/颜色深浅|矩阵/g, '热力图')
  return parse(normalized, current)
}
export function modelPlan(raw: string): Plan | undefined {
  try {
    const p = JSON.parse(raw)
    if (!p || typeof p !== 'object' || Array.isArray(p)) return
    const keys = Object.keys(p)
    if (keys.length === 1) {
      const id = keys[0] as Id
      if (legal(id, p[id]) && p[id] !== 'reset') return { id, op: p[id] as Op }
    }
    if (p && Object.keys(p).length === 2 && legal(p.id, p.op) && p.op !== 'reset') return { id: p.id, op: p.op }
  } catch {}
}
