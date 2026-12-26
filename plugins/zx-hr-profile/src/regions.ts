import { catalog, forKind, locate, tabs, type Kind, type Key, type Plan, type Mode } from './studio.ts'
import { currentGrid, insight, mode, type Data } from './analysis.ts'
export type Action = { label: string; icon: string; id: Key; mode: Mode; part: number }
const action = (name: string, icon: string, id: Key, mode: Mode, part = 0): Action => ({
  label: 'AI ' + name,
  icon,
  id,
  mode,
  part,
})
const toolbox: Record<Kind, Action[][]> = {
  org: [
    [
      action('人员盘点', 'people', 'status', 'bar'),
      action('资格覆盖', 'medal', 'coverage', 'bar'),
      action('工时对比', 'compare', 'compare', 'bar'),
    ],
    [
      action('岗位分布', 'work', 'posts', 'bar'),
      action('年龄分析', 'people', 'ages', 'bar'),
      action('专业分布', 'degree', 'education', 'bar', 2),
    ],
    [
      action('在岗盘点', 'people', 'status', 'bar'),
      action('异动分析', 'trend', 'moves', 'bar'),
      action('轮岗核对', 'calendar', 'rotation', 'metrics'),
    ],
    [
      action('资格分类', 'medal', 'coverage', 'table', 1),
      action('测评分析', 'chart', 'reviews', 'bar'),
      action('成果盘点', 'report', 'outputs', 'metrics'),
    ],
    [
      action('工时对比', 'compare', 'compare', 'bar'),
      action('作息分析', 'clock', 'start', 'line'),
      action('每日趋势', 'trend', 'hours', 'line'),
    ],
  ],
  person: [
    [
      action('任职轨迹', 'work', 'history', 'timeline'),
      action('成果梳理', 'medal', 'results', 'metrics'),
      action('作息变化', 'clock', 'duty', 'line', 3),
    ],
    [
      action('档案核对', 'user', 'identity', 'table'),
      action('年限对照', 'compare', 'service', 'bar'),
      action('教育经历', 'degree', 'school', 'table'),
    ],
    [
      action('履历梳理', 'work', 'history', 'timeline'),
      action('经历归纳', 'layers', 'experience', 'metrics'),
      action('任职变化', 'trend', 'changes', 'table'),
    ],
    [action('资格核对', 'medal', 'cert', 'list'), action('测评分项', 'chart', 'assessment', 'table')],
    [
      action('成果归纳', 'report', 'results', 'metrics'),
      action('考核梳理', 'calendar', 'grades', 'table'),
      action('奖惩核对', 'medal', 'rewards', 'table'),
    ],
    [
      action('工时变化', 'trend', 'duty', 'line'),
      action('下班走势', 'clock', 'duty', 'line', 3),
      action('差旅休假', 'calendar', 'trip', 'metrics'),
    ],
  ],
}
export function actions(kind: Kind, tab: number) {
  return toolbox[kind][tab] ?? toolbox[kind][0]
}
type Definition = [string, ...Key[]]
const sections: Definition[] = [
  ['岗位与资历', 'posts', 'tenure'],
  ['年龄与人员构成', 'ages', 'mix'],
  ['教育背景', 'education', 'majors'],
  ['到岗与异动', 'status', 'moves'],
  ['轮岗与退休计划', 'rotation', 'retirement'],
  ['资格与测评', 'coverage', 'reviews'],
  ['任务与研究成果', 'outputs'],
  ['工时与作息', 'weekly', 'hours', 'start', 'end'],
  ['同级组织比较', 'compare'],
  ['出差与休假', 'travel'],
  ['身份与任职年限', 'identity', 'service'],
  ['教育与计划', 'school'],
  ['任职轨迹', 'history'],
  ['岗位变动与经历', 'changes', 'experience'],
  ['资格记录', 'cert'],
  ['测评记录', 'assessment'],
  ['工作成果', 'results'],
  ['考核与奖惩', 'grades', 'rewards'],
  ['工时与打卡', 'duty'],
  ['差旅与休假', 'trip'],
]
export type Area = { name: string; ids: Key[] }
export function areas(kind: Kind, p: Plan): Area[] {
  const result = new Map<string, Area>()
  for (const id of p.order) {
    const dim = catalog[id].tab
    const name =
      p.tab === tabs[kind].length - 1 || p.topic
        ? tabs[kind][dim]
        : (sections.find(([, ...ids]) => ids.includes(id))?.[0] ?? catalog[id].title)
    if (!result.has(name)) result.set(name, { name, ids: [] })
    result.get(name)!.ids.push(id)
  }
  return [...result.values()]
}
export function tableArea(p: Plan, area: Area): Plan {
  const mode = { ...p.mode }
  for (const k of area.ids) mode[k] = 'table'
  return { ...p, mode }
}
const normalize = (q: string) => q.replace(/[\s。？?！!]/g, '')
export function resolveCard(text: string, kind: Kind, tab: number): Key | undefined {
  const q = normalize(text)
  const ids = forKind(kind)
  const exact = ids.find((k) => normalize(catalog[k].ask) === q || q.includes(catalog[k].title))
  if (exact) return exact
  if (kind === 'org') {
    if (/专业资格|资质|持证/.test(q)) return 'coverage'
    if (/同级|部门.*(对比|差异|比较)|单位.*(对比|差异|比较)/.test(q) && /工时|星期|箱线|热图|热力|同级/.test(q))
      return 'compare'
    if (/上班/.test(q)) return 'start'
    if (/下班|晚走/.test(q)) return 'end'
    if (/轮岗.*(累计|计划)|计划.*轮岗/.test(q)) return 'rotation'
    if (/现岗.*(年|时长)|司龄/.test(q)) return 'tenure'
    if (/出差|休假/.test(q))
      return /当前|目前|今天|当日|多少人|人数/.test(q) || (tab === 2 && !/年内|全年|次数|天数/.test(q))
        ? 'status'
        : 'travel'
    if (/年度考核|测评|360/.test(q)) return 'reviews'
    if (/每天|逐日|每日/.test(q) && /工时|时长/.test(q)) return 'hours'
  } else {
    if (/异动|岗位变动|调岗|转岗|任职变化/.test(q)) return 'changes'
    if (/不同岗位|多少.*岗位|岗位数|晋升次数|轮岗次数/.test(q)) return 'experience'
    if (/教育|院校|学历|学位|毕业|计划轮岗|轮岗计划|预计退休/.test(q)) return 'school'
    if (/司龄|现岗.*(多久|年|月)|到岗|加入公司/.test(q)) return 'service'
    if (/材料|研究报告/.test(q)) return 'results'
    if (/任职|履历/.test(q)) return 'history'
    if (/岗位/.test(q) && tab === 1) return 'identity'
  }
  return locate(q, kind)
}
export function partFor(id: Key, q: string): number | undefined {
  if (normalize(catalog[id].ask) === normalize(q)) return 0
  const patterns: Partial<Record<Key, RegExp[]>> = {
    posts: [/岗位/, /职级/, /业务序列/],
    education: [/学历|本科|硕士|博士/, /学位/, /专业/],
    ages: [/在册|年龄段/, /中层/],
    tenure: [/司龄|工龄/, /现岗/],
    mix: [/男女|性别/, /党群/, /民族/],
    status: [/在岗|出差|休假|未打卡/, /抽调/],
    moves: [/人数|入职|晋升/, /事件数|轮岗次数/],
    coverage: [/登记人数|多少人/, /类别|分类/],
    reviews: [/测评|360/, /考核/],
    school: [/教育|学校|院校/, /退休|计划/],
    service: [/司龄|整月|年限/, /日期|哪天/],
    results: [/材料|成果|文稿|签报/, /任务/],
    duty: [/工时|日班/, /完整周|有效打卡/, /上班/, /下班/],
  }
  const rules = patterns[id] ?? []
  for (let i = rules.length - 1; i >= 0; i--) if (rules[i].test(q)) return i
  return undefined
}
// Read only the displayed variant. A change in one area must not describe a hidden series.
export function guidance(x: Data, p: Plan, id: Key) {
  const grid = currentGrid(x, id, p)
  const advice = catalog[id].check
  if (!grid.rows.length) return '当前没有' + catalog[id].title + '记录，请核对登记范围和日期。'
  const part = p.part[id] ?? 0
  if (!part && id === 'ages' && x.age != null) {
    const n = Number(x.org![0].年龄有效人数)
    if (n < x.count) return '先补核 ' + (x.count - n) + ' 人的年龄记录，再比较分布。'
  }
  if (id === 'coverage' && !part && x.qualified != null && x.qualified < x.count)
    return '核对 ' + (x.count - x.qualified) + ' 名没有资格登记的在册人员是否存在漏登。未登记不等于未取得资格。'
  if (id === 'rotation') {
    const missing = Number(x.org![1].无计划日期人数)
    if (missing > 0) return '先核对 ' + missing + ' 人缺失的轮岗日期，区分未安排和未登记。'
  }
  if (id === 'weekly' && x.weeks < x.count)
    return '完整周记录少于在册人数，请核对缺卡和排班。只有一个完整周，暂不判断长期趋势。'
  if (id === 'duty' || id === 'hours') {
    const missing = x.days.filter((d) => d.start == null || d.end == null).length
    if (missing) return '先核查 ' + missing + ' 个记录日缺少的首卡或末卡，避免将缺卡视为零工时。'
  }
  if (id === 'rewards') {
    const n = grid.rows.reduce((s, r) => s + Number(r[2] ?? 0), 0)
    if (n > 0) return '有 ' + n + ' 条撤销记录，使用前核实生效状态。'
  }
  return advice
}
export function areaFacts(x: Data, p: Plan, area: Area) {
  const facts = area.ids.map((id) => {
    const grid = currentGrid(x, id, p)
    if (!grid.rows.length) return catalog[id].title + '暂无登记'
    const part = p.part[id] ?? 0
    if (id === 'status' && !part)
      return '当日在岗 ' + (x.status.在岗 ?? '—') + ' 人，出差 ' + (x.status.出差 ?? '—') + ' 人'
    if (id === 'rotation') return '未来至明年底计划轮岗 ' + (x.org![1].快照次日至次年末计划轮岗人数 ?? '—') + ' 人'
    if (id === 'weekly') return '完整周人均 ' + (x.hours ?? '—') + ' 小时'
    if (id === 'reviews' && !part) return x.reviews == null ? '未登记 360 测评' : '有 360 测评记录 ' + x.reviews + ' 人'
    if (id === 'coverage' && !part) return '有资格登记 ' + x.qualified + ' 人'
    if (id === 'history')
      return (
        '任职记录 ' +
        grid.rows.length +
        ' 段，内部主任职去重 ' +
        (x.person!.关键历练.内部主任职累计天数 ?? '—') +
        ' 天'
      )
    if (id === 'changes') return '最近异动 ' + (grid.rows[0][0] ?? '日期未登记')
    if (id === 'experience')
      return '内部主任职涉及 ' + (x.person!.关键历练.内部主任职不同岗位名称数 ?? '—') + ' 个岗位'
    if (id === 'cert') return '登记资格 ' + grid.rows.length + ' 条'
    if (id === 'assessment')
      return '测评涉及 ' + new Set(grid.rows.map((row) => row[1]).filter(Boolean)).size + ' 种类型'
    if (id === 'school' && !part) return '教育记录 ' + grid.rows.length + ' 段'
    if (id === 'identity') return String(x.person!.基本信息.登记岗位 ?? '岗位未登记')
    if (id === 'results' && !part)
      return (
        '本年签报 ' +
        (x.person!.成就信息.本年关联签报份数 ?? '—') +
        ' 份，研究文稿 ' +
        (x.person!.成就信息.本年关联研究文稿份数 ?? '—') +
        ' 份'
      )
    if (id === 'outputs') return '任务登记 ' + x.tasks + ' 条，涉及 ' + (x.org![2].任务登记人数 ?? '—') + ' 人'
    if (id === 'travel') return '年内出差 ' + (x.trips ?? '—') + ' 次，人均休假 ' + (x.leave ?? '—') + ' 天'
    return insight(x, id, p)[0]
  })
  return {
    brief: facts.slice(0, 2).join('，'),
    detail: facts.join('。'),
    basis: area.ids
      .map(
        (id) =>
          currentGrid(x, id, p).name +
          ' · ' +
          (id === 'compare' && mode(p, id) === 'box' ? '至少 4 个有效人周才显示分布。' : catalog[id].basis),
      )
      .join(' '),
    advice: [...new Set(area.ids.map((id) => guidance(x, p, id)))].join(' '),
  }
}
