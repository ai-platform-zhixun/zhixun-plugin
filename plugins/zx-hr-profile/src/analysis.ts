import { catalog, type Key, type Mode, type Plan } from './studio.ts'
import { answerFor, percent } from './canvas.ts'
import type { Snapshot, Point } from './source'
type V = number | string | null
type RecordRow = Record<string, V>
type Domain = Record<string, V | RecordRow | RecordRow[]>
export type Peer = Snapshot['units'][number] & {
  start?: string
  dailyEnd?: string
  weekdays: (number | null)[]
  box?: number[]
  trips: number
  leave: number
  qualified: number
  reviews: number | null
  present: number
}
export type Data = Snapshot & import("./layered-cache").Extension & {
  structure?: import('./directory-tree').Department[][]
  rollups?: {label:string;count:number;index:number}[]
  board?: import('./leadership').BoardFacts
  months?: RecordRow[]
  org?: Domain[]
  person?: Record<string, Domain>
  scope?: string
  tags: number[]
}
export const peers = (x: Data) => (x.path.length ? x.depts : x.units) as Peer[]
export type Grid = { name: string; cols: string[]; rows: V[][]; unit: string }
export const fmt = (n: V | undefined, u = '') => (n == null ? '—' : n + u)
export const clock = (n: number | null) =>
  n == null ? '—' : String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
export const identityFields = '姓名 工号 单位 部门 登记岗位 职级 周岁 最高学历 最高学位'
export function sheet(x: Data, id: Key): Grid[] {
  const grids: Grid[] = []
  const add = (name: string, cols: string[], rows: V[][], unit = '') => grids.push({ name, cols, rows, unit })
  const pairs = (title: string, obj: Record<string, V>, unit = '人') =>
    add(
      title,
      ['项目', unit === '人' ? '人数' : '数值'],
      Object.entries(obj).filter((r) => r[1] != null),
      unit,
    )
  const detail = (d: Domain, k: string, cols: string, title = k) => {
    const keys = cols.split(' ')
    add(
      title,
      keys,
      ((d[k] as RecordRow[] | null) ?? []).map((r) => keys.map((c) => r[c] ?? null)),
    )
  }
  const read = (d: Domain, k: string) => d[k] as V
  const entries = (d: Domain, cols: string, title: string) =>
    pairs(title, Object.fromEntries(cols.split(' ').map((k) => [k, read(d, k)])), '')
  const days = (name: string) =>
    add(
      name,
      ['日期', '记录人数', '登记小时', '上班', '下班'],
      x.days.map((d) => [d.date, d.n, d.hours, clock(d.start), clock(d.end)]),
    )
  if (x.person) {
    const { 基本信息: b, 关键历练: h, 能力素质: c, 成就信息: t, 工作投入: w } = x.person
    switch (id) {
      case 'identity':
        entries(b, identityFields, '主档')
        break
      case 'service':
        pairs('整月', { 司龄: read(b, '司龄整月'), 现岗: read(b, '现岗整月'), 现职级: read(b, '现职级整月') }, ' 个月')
        entries(b, '参加工作日期 加入公司日期', '日期')
        break
      case 'school':
        detail(b, '教育经历', '学校 专业 学历 学位 起始 截至')
        entries(b, '最高学历院校 专业 最高学历 最高学位 计划轮岗日 预计退休日', '教育与计划')
        break
      case 'history':
        detail(h, '任职段', '开始 计至 岗位 任职类型 变动')
        break
      case 'experience':
        entries(h, '内部主任职不同岗位名称数 内部主任职累计天数 晋升事件数 轮岗事件数 外派履历条数', '经历')
        break
      case 'changes':
        detail(h, '异动', '生效日 原因 原岗位 新岗位')
        break
      case 'cert':
        detail(c, '资格', '资格名称 资格等级 颁发日期')
        break
      case 'assessment':
        detail(c.测评登记 as Domain, '分项', '起始年 类型 分项 分数条数 分项均分 等级')
        break
      case 'grades':
        detail(t, '历年考核登记', '年度 登记等级 条数')
        break
      case 'results':
        entries(t, '关联签报份数 本年关联签报份数 关联研究文稿份数 本年关联研究文稿份数', '材料')
        detail(t, '任务登记', '任务名称')
        break
      case 'rewards':
        detail(t, '奖惩', '记录类型 登记条数 已撤销 日期缺失')
        break
      case 'trip':
        entries(w, '年内已完成出差次数 休假天数', '年内')
        break
      case 'duty':
        days('日班')
        entries(w, '完整周 完整周合计小时 平均下班时间 有效打卡条数', '完整周与打卡')
        days('上班时间')
        days('下班时间')
        break
    }
  } else {
    const [s, p, a, h] = x.org!
    const freq = (k: string, name = k) => pairs(name, (s[k] ?? {}) as RecordRow)
    switch (id) {
      case 'posts':
        freq('岗位人数前十', '岗位前十')
        freq('职级分类', '职级')
        freq('业务序列内职级', '业务序列')
        break
      case 'education':
        freq('学历分类', '学历')
        freq('学位登记', '学位')
        pairs('专业前十', Object.fromEntries((s.专业名称前十 as RecordRow[]).map((r) => [r.专业, r.人数])))
        break
      case 'majors':
        pairs('专业前十', Object.fromEntries((s.专业名称前十 as RecordRow[]).map((r) => [r.专业, r.人数])))
        break
      case 'mix':
        for (const key of ['性别', '党群分类', '民族分类']) freq(key)
        break
      case 'tenure':
        freq('司龄')
        freq('现岗连续年限', '现岗年限')
        break
      case 'ages':
        freq('基本年龄段', '在册')
        freq('中层六档年龄（按总监及副总监）', '中层六档')
        break
      case 'status':
        pairs('状态', x.status)
        pairs('单列', { 当前抽调: read(p, '当前抽调人数') })
        break
      case 'moves':
        pairs('人数', {
          本年新入职: x.hired,
          年内已轮岗: x.transfers,
          年内晋升: x.promotions,
          年内转任: read(p, '年内转任人数'),
        })
        pairs('事件', { 轮岗事件: read(p, '年内轮岗事件数') }, ' 次')
        break
      case 'rotation':
        pairs('计划人数', {
          '未来至 2027 年底': read(p, '快照次日至次年末计划轮岗人数'),
          '累计至 2026 年底': read(p, '截至本年末计划轮岗人数'),
          '累计至 2027 年底': read(p, '截至次年末计划轮岗人数'),
          计划日期缺失: read(p, '无计划日期人数'),
        })
        break
      case 'retirement':
        pairs('预计退休', p.未来三年预计退休分年 as RecordRow)
        break
      case 'coverage':
        pairs('人数', { 有资格登记: x.qualified, 同时有360测评: read(a, '资格与360交集') })
        detail(a, '资格类别', '类型 人数 记录数')
        for (const row of grids[1].rows) {
          const group = row[0]
          if (group === 'OCCUPATION') row[0] = '职业资格'
          if (group === 'OTHER_CERT') row[0] = '其他证书'
          if (group === 'LANGUAGE') row[0] = '语言类'
        }
        break
      case 'reviews':
        add(
          '测评年度',
          ['起始年及类型', '人数', '记录数'],
          (a.测评登记 as RecordRow[]).map((r) => [[r.起始年 ?? '年度未登记', r.类型].filter(Boolean).join(' · '), r.人数, r.记录数]),
        )
        detail(a, '有明确年度的考核登记', '年度 登记等级 人数 条数', '考核年度')
        break
      case 'outputs':
        entries(a, '任务登记条数 任务登记人数 关联人数 关联签报份数 关联研究文稿份数', '任务及材料')
        break
      case 'weekly':
        entries(h, '完整周合计小时 有效人周 平均周工时 平均下班时间 有效打卡条数', '12 月 7 日至 13 日')
        break
      case 'travel':
        pairs(
          '年内',
          {
            已完成出差: fmt(x.trips, ' 次'),
            ...(x.facts?.year?.length ? { 休假合计:fmt(x.facts.year[0].休假, ' 天') } : {}),
            人均休假: fmt(x.leave, ' 天'),
            休假有效人数: fmt(read(h, '休假有效人数'), ' 人'),
          },
          '',
        )
        break
      case 'compare':
        add(
          '同级对比',
          [
            '组织',
            '人均周工时',
            '在册',
            '有效人周',
            '日班上班',
            '日班下班',
            '在岗',
            '出差次数',
            '人均休假天',
            '资格人数',
            '测评人数',
          ],
          peers(x).map((g) =>
            [
              g.label ?? '未登记',
              g.hours,
              g.count,
              g.weeks,
              g.start ?? null,
              g.dailyEnd ?? null,
              g.present,
              g.trips,
              g.leave,
              g.qualified,
              g.reviews,
            ].map((v) => v ?? null),
          ),
          ' 小时',
        )
        break
      default:
        days('记录日')
    }
  }
  return grids
}
import { intervalOrder } from './display.ts'
export function currentGrid(x: Data, id: Key, p: Plan) {
  const variants = sheet(x, id)
  const g = variants[p.part[id] ?? 0] ?? variants[0]
  if (['ages', 'tenure', 'retirement'].includes(id))
    g.rows.sort((a, b) => intervalOrder(String(a[0])) - intervalOrder(String(b[0])))
  if (p.sort.includes(id)) g.rows.sort((a, b) => Number(b[1] ?? -1) - Number(a[1] ?? -1))
  return g
}
export function modes(id: Key, i = 0): Mode[] {
  if (i === 0) return catalog[id].modes
  if (id === 'ages' || id === 'tenure') return ['column', 'bar', 'table']
  if (id === 'duty' && (i === 2 || i === 3)) return ['line', 'table']
  if (id === 'education' && i === 2) return ['bar', 'table']
  if (['posts', 'mix', 'education', 'moves'].includes(id)) return ['bar', 'table']
  return ['table', 'list']
}
export function mode(p: Plan, id: Key) {
  const options = modes(id, p.part[id])
  return options.includes(p.mode[id]!) ? p.mode[id]! : options[0]
}
export function insight(x: Data, id: Key, p: Plan, q = ''): string[] {
  const d = catalog[id],
    g = currentGrid(x, id, p),
    i = p.part[id] ?? 0
  const top = [...g.rows].filter((r) => typeof r[1] === 'number').sort((l, r) => Number(r[1]) - Number(l[1]))[0]
  const first = g.rows[0]
  const show = (r: V[]) => r.filter((v) => v != null).join(' · ')
  const a = x.org?.[2]
  const b = x.person?.基本信息
  if (!first) return [d.title + '暂无登记', '当前范围缺少该项有效记录。']
  if (id === 'rotation') {
    const future = g.rows.find((r) => r[0] === '未来至 2027 年底')?.[1],
      total = g.rows.find((r) => r[0] === '累计至 2027 年底')?.[1]
    const gap =
      typeof total === 'number' && typeof future === 'number' ? '，累计与未来相差 ' + (total - future) + ' 人' : ''
    return [
      g.rows
        .slice(0, 3)
        .map(([k, v]) => k + ' ' + (v ?? '—') + ' 人')
        .join('，') + gap,
      d.basis,
    ]
  }
  if (id === 'moves' && !i)
    return [
      '年内轮岗 ' +
        x.transfers +
        ' 人，共 ' +
        x.org![1].年内轮岗事件数 +
        ' 次。新入职 ' +
        x.hired +
        ' 人，晋升 ' +
        x.promotions +
        ' 人',
      d.basis,
    ]
  if (id === 'coverage' && !i)
    return [
      '资格登记 ' + x.qualified + ' 人，共 ' + x.certificates + ' 条，与 360 测评交集 ' + fmt(a!.资格与360交集 as V, ' 人'),
      d.basis,
    ]
  if (id === 'reviews' && !i)
    return x.reviews == null ? ['未登记 360 测评', '专项测评未标明评价来源。'] : ['历史 360 测评覆盖 ' + x.reviews + ' 人，占 ' + percent(x.reviews, x.count), d.basis]
  if (id === 'retirement')
    return [
      '未来三年预计退休 ' + fmt(x.retire, ' 人') + (top ? '，' + top[0] + ' 年最多，' + top[1] + ' 人' : ''),
      '预计日期缺失 ' + x.org![1].预计退休日期缺失人数 + ' 人。' + d.basis,
    ]
  if (id === 'compare' && mode(p, id) === 'heat') {
    const points = peers(x)
      .filter((g) => g.count)
      .flatMap((g) =>
        g.weekdays.flatMap((n, j) =>
          n == null ? [] : [{ name: g.label ?? '未登记', day: '周' + '一二三四五'[j], n }],
        ),
      )
      .sort((a, b) => b.n - a.n)
    const high = points[0],
      low = points.at(-1)
    if (!high || !low) return ['暂无有效工作日记录', '未登记的工时不按零计算。']
    return [
      high.name +
        ' ' +
        high.day +
        '日班人均 ' +
        high.n +
        ' 小时，' +
        low.name +
        ' ' +
        low.day +
        '为 ' +
        low.n +
        ' 小时',
      '按星期一至星期五的有效日班记录汇总。最大差值 ' + (high.n - low.n).toFixed(2) + ' 小时，不代表周工时变化。',
    ]
  }
  if (id === 'compare' && mode(p, id) === 'box') {
    const valid = peers(x)
      .filter((g) => g.count && g.weeks >= 4 && g.box?.length === 5)
      .sort((a, b) => b.box![2] - a.box![2])
    const high = valid[0],
      low = valid.at(-1)
    if (!high || !low) return ['暂无满足样本要求的组织', '至少 4 个有效人周才展示箱线。']
    return [
      high.label +
        ' 周工时中位数 ' +
        high.box![2].toFixed(2) +
        ' 小时' +
        (low === high ? '' : '，' + low.label + ' 为 ' + low.box![2].toFixed(2) + ' 小时'),
      '共 ' + valid.length + ' 个组织满足至少 4 个有效人周的要求。箱体表示中间一半样本的范围。',
    ]
  }
  if (id === 'compare') {
    const rows = peers(x)
      .filter((r) => r.hours != null)
      .sort((a, b) => b.hours! - a.hours!)
    if (rows.length < 2) return ['同级有效组织少于两个', '暂不比较差异。']
    const hi = rows[0],
      lo = rows.at(-1)!
    return [
      hi.label +
        ' ' +
        hi.hours +
        ' 小时，' +
        lo.label +
        ' ' +
        lo.hours +
        ' 小时，周均相差 ' +
        (hi.hours! - lo.hours!).toFixed(2) +
        ' 小时',
      '按 ' + hi.weeks + ' 和 ' + lo.weeks + ' 个有效人周比较。只有一个完整周，不作长期或因果推断。',
    ]
  }
  if (id === 'duty' && (i === 2 || i === 3)) return answerFor(x, i === 2 ? 'start' : 'end', q)
  if (id === 'reviews' && i)
    return ['考核登记 ' + g.rows.length + ' 组，按年度和等级列示', show(first) + '。同年不同等级不合并为最终结论。']
  if (id === 'coverage' && i)
    return ['登记资格共 ' + g.rows.length + ' 类' + (top ? '，' + top[0] + ' ' + top[1] + ' 人' : ''), d.basis]
  if (id === 'grades') {
    const last = g.rows.filter((r) => r[0] != null).sort((a, b) => Number(b[0]) - Number(a[0]))[0]
    if (!last) return ['暂无明确考核年度', d.basis]
    return [
      '最近登记年度 ' +
        last[0] +
        ' 年，' +
        g.rows
          .filter((r) => r[0] === last[0])
          .map((r) => fmt(r[1]) + ' ' + fmt(r[2], ' 条'))
          .join('、'),
      d.basis,
    ]
  }
  if (id === 'results' && i) return ['任务登记 ' + g.rows.length + ' 条', g.rows.slice(0, 3).map(show).join('、')]
  if (id === 'results' && !i && /本年|今年|年内/.test(q))
    return [
      g.rows
        .filter((r) => String(r[0]).includes('本年'))
        .map(show)
        .join('，'),
      d.basis,
    ]
  if (id === 'experience')
    return [
      '内部主任职涉及 ' + fmt(x.person!.关键历练.内部主任职不同岗位名称数 as V, ' 个岗位'),
      g.rows.slice(2).map(show).join('，') + '。' + d.basis,
    ]
  if (id === 'school' && i)
    return [
      g.rows
        .filter((r) => /退休|轮岗/.test(String(r[0])))
        .map(show)
        .join('，') || '未来日期未登记',
      d.basis,
    ]
  if (['hours', 'start', 'end', 'duty'].includes(id) && !i)
    return answerFor(
      x,
      id === 'duty' ? (/下班/.test(q) ? 'end' : /上班/.test(q) ? 'start' : 'hours') : (id as 'hours'),
      q,
    )
  if (!i && (id === 'education' || id === 'ages' || id === 'status' || id === 'outputs')) return answerFor(x, id, q)
  if (id === 'identity') return [[b!.姓名, b!.单位, b!.部门, b!.登记岗位, b!.职级].filter(Boolean).join(' · '), d.basis]
  if (id === 'service' && !i && b!.司龄整月 != null && b!.现岗整月 != null)
    return ['司龄与现岗相差 ' + Math.abs(Number(b!.司龄整月) - Number(b!.现岗整月)) + ' 个月', d.basis]
  if (id === 'history')
    return [
      '最近任职 · ' + show([...g.rows].sort((a, b) => String(b[0]).localeCompare(String(a[0])))[0]),
      '内部主任职去重 ' + fmt(x.person!.关键历练.内部主任职累计天数 as V, ' 天') + '。',
    ]
  if (id === 'rewards')
    return [
      '登记 ' +
        g.rows.reduce((s, r) => s + Number(r[1]), 0) +
        ' 条，其中撤销 ' +
        g.rows.reduce((s, r) => s + Number(r[2]), 0) +
        ' 条',
      d.basis,
    ]
  if (id === 'assessment') return ['测评类型 · ' + [...new Set(g.rows.map((r) => r[1]))].join('、'), d.basis]
  if (id === 'cert') return ['资格登记 ' + g.rows.length + ' 条，' + show(first), d.basis]
  if (id === 'weekly')
    return [
      fmt(x.org![3].完整周合计小时 as V, ' 小时') + '，' + x.weeks + ' 个有效人周，人均 ' + fmt(x.hours, ' 小时'),
      d.basis,
    ]
  if (id === 'majors' || (id === 'education' && i === 2))
    return [
      show(first) + ' 人',
      '专业可列 ' + x.org![0].专业名称可列人数 + ' 人，缺失或占位 ' + x.org![0].专业缺失或占位人数 + ' 人。',
    ]
  if (id === 'mix' && /未登记/.test(q))
    return [g.name + '未登记 ' + fmt(g.rows.find((r) => r[0] === '未登记')?.[1], ' 人'), d.basis]
  if (g.unit && top && /最少|最低/.test(q)) {
    const low = g.rows.filter((r) => typeof r[1] === 'number').sort((a, b) => Number(a[1]) - Number(b[1]))[0]
    return [g.name + ' · ' + low[0] + ' ' + low[1] + g.unit, d.basis]
  }
  if (g.unit && top) return [g.name + ' · ' + top[0] + ' ' + top[1] + g.unit, d.basis]
  return [
    g.cols[0] === '项目'
      ? g.rows
          .slice(0, 4)
          .map((r) => r.join(' '))
          .join('，')
      : show(first),
    d.basis,
  ]
}
