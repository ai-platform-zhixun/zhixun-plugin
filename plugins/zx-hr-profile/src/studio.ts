import { validSet, type Spec } from './explore.ts'
export type Kind = 'org' | 'person'
export const tabs = {
  org: ['概览', '组织结构', '人员配置', '组织能力', '工时投入', '全部信息'],
  person: ['概览', '基本信息', '关键历练', '360评价', '成就信息', '工作投入', '全部信息'],
}
export const tags = [
  '入司满10年',
  '现岗满5年',
  '有多岗经历',
  '有晋升记录',
  '有轮岗记录',
  '当前抽调',
  '至明年底有轮岗计划',
  '未来三年预计退休',
  '有资格登记',
  '有360测评',
  '有签报关联',
  '有研究文稿关联',
  '有历史奖励表彰记录',
  '年内有已完成出差',
]
export const styles = {
  column: '柱状图',
  matrix: '交叉矩阵',
  band: '作息时间带',
  bar: '条形图',
  ring: '环形图',
  table: '表格',
  metrics: '指标卡',
  line: '折线图',
  heat: '热力图',
  box: '箱线图',
  timeline: '时间轴',
  list: '清单',
}
export type Mode = keyof typeof styles
const typeMap: Record<string, Mode[]> = {
  col: ['column', 'bar', 'table'],
  age: ['column', 'bar', 'ring', 'table'],
  composition: ['ring', 'bar', 'column', 'table'],
  cross: ['matrix', 'bar', 'table'],
  schedule: ['line', 'band', 'table'],
  duration: ['line', 'heat', 'band', 'table'],
  b: ['bar', 'column', 'table'],
  r: ['bar', 'ring', 'column', 'table'],
  m: ['metrics', 'table'],
  t: ['table', 'list'],
  l: ['timeline', 'table'],
  d: ['line', 'heat', 'table'],
  c: ['bar', 'table', 'heat', 'box'],
  s: ['line', 'table'],
}
function card(
  tab: number,
  title: string,
  form: string,
  match: RegExp,
  ask: string,
  basis: string,
  check: string,
  extra = false,
) {
  return {
    tab: Math.abs(tab),
    kind: tab > 0 ? 'org' : 'person',
    title,
    modes: typeMap[form],
    match,
    ask,
    basis,
    check,
    extra,
  }
}
export const catalog = {
  rotation: card(
    2,
    '轮岗计划',
    'm',
    /计划轮岗|轮岗计划|待轮岗|明年.*轮岗|轮岗.*明年/,
    '未来和累计轮岗计划差多少？',
    '未来从快照次日起算，累计包含更早计划。',
    '按计划日期核对实际执行记录，不把累计数当作逾期数。',
  ),
  retirement: card(
    2,
    '预计退休',
    'col',
    /退休/,
    '未来三年哪年预计退休人数最多？',
    '截至 2029 年 12 月 19 日。',
    '先核对预计日期缺失，再按年份安排交接。',
  ),
  majors: card(
    1,
    '专业分布',
    'b',
    /专业(?!资格|资质)/,
    '登记人数最多的专业是什么？',
    '按专业原名列前十。',
    '核查专业缺失和占位值，再比较专业集中度。',
    true,
  ),
  posts: card(
    1,
    '岗位与职级',
    'b',
    /岗位|职级|序列/,
    '哪些岗位人数最多？',
    '岗位列前十，职级单列未登记。',
    '核对职级登记覆盖，再查看业务序列。',
  ),
  education: card(
    1,
    '学历结构',
    'composition',
    /学历|硕士|本科|博士|学位|硕博/,
    '硕士及以上有多少人？',
    '按在册人数计算，学位另列。',
    '区分最高学历与学位登记，核查未登记人数。',
  ),
  ages: card(
    1,
    '年龄结构',
    'age',
    /年龄|岁|中层/,
    '哪个年龄段人数最多？',
    '平均年龄仅计算有记录者。',
    '检查年龄缺失，单独查看中层分组分母。',
  ),
  mix: card(
    1,
    '人员构成',
    'r',
    /性别|男女|民族|党群|人员构成/,
    '人员构成有多少未登记？',
    '性别、民族、党群分别汇总。',
    '仅核对各分类登记完整性，不据此作人事判断。',
  ),
  tenure: card(
    1,
    '年限分布',
    'age',
    /司龄|工龄|年限|现岗/,
    '司龄主要集中在哪一档？',
    '司龄从加入公司起算，现岗从连续任职起算。',
    '分别核查两个起点，不从边际分布推算交集。',
  ),
  status: card(
    2,
    '人员状态',
    'composition',
    /在岗|人员状态|未打卡|抽调|目前.*出差|目前.*休假/,
    '目前有多少人在岗？',
    '当日状态互斥，抽调单列。',
    '核对未打卡记录和排班，不能直接判为缺勤。',
  ),
  moves: card(
    2,
    '人员变动',
    'col',
    /轮岗|入职|晋升|异动|人员变动/,
    '轮岗人数和事件数有什么区别？',
    '年内生效且当前在册。',
    '逐项核查人数和事件次数，避免重复相加。',
  ),
  coverage: card(
    3,
    '资格登记',
    'cross',
    /资格|资质|持证/,
    '多少人登记了专业资格？',
    '同一人可有多条登记。',
    '先核对有效期和岗位需要，不以持证推定胜任。',
  ),
  reviews: card(
    3,
    '测评与考核',
    'b',
    /测评|考核|360/,
    '360 测评覆盖多少人？',
    '按起始年分组，考核另列明确年度。',
    '按同一年份和类型核查覆盖，不跨年相加。',
  ),
  outputs: card(
    3,
    '成果记录',
    'm',
    /任务|成果|文稿|签报/,
    '查看任务和研究文稿',
    '人数、任务条数与材料份数分开。',
    '核对参与角色和验收情况，不按份数判断绩效。',
  ),
  compare: card(
    4,
    '同级周工时',
    'c',
    /部门.*(对比|工时|差异)|单位.*(工时|对比)|同级|工时.*差异|箱线/,
    '同级组织周工时差多少？',
    '周均按有效人周。热图按记录日及星期汇总。',
    '优先核对样本量、请假和轮值安排。',
    true,
  ),
  start: card(
    4,
    '每日平均上班时间',
    'schedule',
    /上班/,
    '哪天上班最早？',
    '仅统计有效上班记录。',
    '检查排班差异与缺卡日期。',
    true,
  ),
  end: card(
    4,
    '每日平均下班时间',
    's',
    /下班|晚走/,
    '哪天下班最晚？',
    '仅统计有效下班记录。',
    '结合当日记录人数复核异常时刻。',
    true,
  ),
  travel: card(
    4,
    '出差与休假',
    'm',
    /出差|休假|差旅/,
    '年内完成多少次出差？',
    '出差按已完成次数，休假按有效人数求均。',
    '核对差旅日期和工时覆盖是否一致。',
    true,
  ),
  weekly: card(
    4,
    '完整周工时',
    'm',
    /完整周|周工时|人周/,
    '完整周总工时是多少？',
    '12 月 7 日至 13 日为唯一完整周。',
    '补齐可比周后再判断趋势。',
  ),
  hours: card(
    4,
    '每日人均工时',
    'duration',
    /工时|工作时长|日班|打卡/,
    '哪一天的工时最长？',
    '日班记录按有记录人日统计。',
    '核对峰值日排班与有效人数，不推断工作效率。',
  ),
  identity: card(
    -1,
    '身份信息',
    'm',
    /身份|工号|职级|部门|岗位信息/,
    '当前登记的岗位和职级是什么？',
    '取当前在册主档。',
    '同名人员务必先核对完整工号。',
  ),
  service: card(
    -1,
    '年限对照',
    'b',
    /工作日期|入司|到岗|司龄|年限|多久/,
    '司龄与现岗相差几个月？',
    '三个起点均按整月计算。',
    '核对到岗日期与职级生效日。',
  ),
  school: card(
    -1,
    '教育与日期',
    'l',
    /教育|学校|专业|学历|学位|退休|计划轮岗|轮岗计划/,
    '有哪些教育经历？',
    '各段教育与计划日期分列。',
    '核验教育起止日期，计划日期不代表已执行。',
  ),
  history: card(
    -2,
    '任职履历',
    'l',
    /履历|历任|任职|做过|经历梳理/,
    '最近一段任职是什么？',
    '按起始日排列，内部主任职天数去重。',
    '核对交叠区间，不直接相加任职时长。',
  ),
  changes: card(
    -2,
    '生效异动',
    'l',
    /异动|变动|转岗|转换/,
    '最近一次岗位异动是什么？',
    '按生效日倒序。',
    '核对原岗、新岗和生效时间。',
  ),
  experience: card(
    -2,
    '经历统计',
    'm',
    /岗位|经历|晋升|外派|轮岗/,
    '历任多少个不同岗位？',
    '内部主要任职按岗位名去重。',
    '轮岗次数和岗位数分别核查。',
  ),
  cert: card(
    -3,
    '资格清单',
    't',
    /资格|证书|持证/,
    '登记了哪些资格？',
    '按资格登记记录列示。',
    '核对颁发日期、等级和有效性。',
  ),
  assessment: card(
    -3,
    '测评分项',
    't',
    /测评|分项|360/,
    '参加过哪些类型的测评？',
    '按起始年、类型和分项汇总。',
    '分数和文字等级分列，仅比较同口径项目。',
  ),
  grades: card(
    -4,
    '年度考核',
    't',
    /考核|绩效/,
    '最近有登记的考核年度是哪年？',
    '同年度多条登记并列。',
    '回看同年全部登记，不认定最终等级。',
  ),
  results: card(
    -4,
    '成果与任务',
    'm',
    /成果|文稿|签报|任务/,
    '本年关联了多少份材料？',
    '签报、文稿按编号去重。',
    '结合任务名称核实实际职责，避免按数量定性。',
  ),
  rewards: card(
    -4,
    '奖惩记录',
    't',
    /奖|惩|表彰|撤销/,
    '奖惩登记中有哪些已撤销？',
    '按类型分别列登记和撤销。',
    '先核验撤销状态与日期，再使用记录。',
  ),
  trip: card(
    -5,
    '出差休假',
    'm',
    /出差|休假|差旅/,
    '年内出差和休假各是多少？',
    '截至快照日的已完成出差与休假。',
    '复核差旅与休假起止日，不按时长评价员工。',
  ),
  duty: card(
    -5,
    '工时与作息',
    'duration',
    /工时|工作时长|打卡|上班|下班|作息/,
    '哪天登记工时最长？',
    '逐日首末卡与登记小时分列。',
    '有缺卡先核查，只有一个完整周。',
  ),
}
export type Key = keyof typeof catalog
export const keys = Object.keys(catalog) as Key[]
export const forKind = (k: Kind) => keys.filter((id) => catalog[id].kind === k)
export const groups = (k: Kind) =>
  tabs[k].slice(1, -1).map((_, i) => forKind(k).filter((id) => !catalog[id].extra && catalog[id].tab === i + 1))
export const locate = (q: string, k: Kind) =>
  forKind(k).find((id) => catalog[id].title === q) ?? forKind(k).find((id) => catalog[id].match.test(q))
export const suggest = (id: Key) => [
  catalog[id].ask,
  '解读' + catalog[id].title,
  '查看' + catalog[id].title + '明细',
  '根据' + catalog[id].title + '提出管理建议',
]
export const allowed = (id: Key, m: Mode) => Object.hasOwn(catalog, id) && catalog[id].modes.includes(m)
import {detailKeys} from './layered-cache.ts'
export function requestOK(body: Record<string, unknown>):boolean {
  if(body && typeof body === 'object' && 'detail' in body){
    const {detail,...scope}=body
    const keys = 'employee' in scope ? detailKeys.person : 'path' in scope && !('roster' in scope) ? detailKeys.org : []
    return typeof detail==='string' && keys.includes(detail) && requestOK(scope)
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false
  const n = Object.keys(body).length
  if (n === 1 && typeof body.find === 'string') return body.find.length <= 40
  if (n === 1 && typeof body.employee === 'string') return body.employee.trim().length > 0 && body.employee.length <= 32
  if (
    !Array.isArray(body.path) ||
    body.path.length > 2 ||
    !body.path.every((i) => Number.isInteger(i) && i >= 0 && i < 512)
  )
    return false
  return (
    n === 1 ||
    ((n === 2 || (n === 3 && body.roster === true && body.path.length === 2)) &&
      Array.isArray(body.tags) &&
      body.tags.length <= tags.length &&
      body.tags.every((i) => Number.isInteger(i) && i >= 0 && i < tags.length) &&
      new Set(body.tags).size === body.tags.length)
  )
}
export type Plan = {
  peerMetric?: number
  queries?: Spec[]
  tab: number
  order: Key[]
  mode: Partial<Record<Key, Mode>>
  part: Partial<Record<Key, number>>
  sort: Key[]
  topic: boolean
  single: boolean
}
export function standard(kind: Kind, tab: number): Plan {
  const contents = groups(kind)
  const order =
    tab === 0
      ? kind === 'org'
        ? (['education', 'status', 'coverage', 'hours'] as Key[])
        : contents.map((group) => group[0])
      : (contents[tab - 1] ?? contents.flat())
  if (kind === 'org' && order.includes('hours'))
    order.push(
      ...(tab === 4
        ? (['start', 'end', 'travel', 'compare'] as Key[])
        : tab
          ? (['travel', 'compare'] as Key[])
          : (['compare'] as Key[])),
    )
  return {
    tab,
    order: kind === 'org' && tab === 4 ? ['compare', ...order.filter(k=>k!=='compare')] : order,
    mode: {},
    part: {},
    sort: [],
    topic: false,
    single: false,
  }
}
export function restore(p: Plan, k: Kind): Plan | undefined {
  const valid = (id: Key) => forKind(k).includes(id)
  if (
    !p ||
    !Number.isInteger(p.tab) ||
    !tabs[k][p.tab] ||
    (p.queries !== undefined &&
      (!validSet(p.queries, k === 'person') ||
        (!p.topic &&
          p.tab !== 0 &&
          p.tab !== tabs[k].length - 1 &&
          p.tab !== (k === 'org' ? 4 : 5) &&
          p.queries.some((s) => s.by !== 'field')))) ||
    !Array.isArray(p.order) ||
    !p.order.length ||
    p.order.some((id) => !valid(id)) ||
    new Set(p.order).size !== p.order.length ||
    !Array.isArray(p.sort) ||
    !p.sort.every(valid) ||
    !p.mode ||
    !p.part
  )
    return
  const plan = standard(k, p.tab)
  for (const id of forKind(k)) {
    const m = p.mode[id],
      i = p.part[id]
    if (m && allowed(id, m)) plan.mode[id] = m
    if (typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < 10) plan.part[id] = i
  }
  return {
    ...plan,
    ...(p.queries ? { queries: p.queries } : {}),
    ...(k==='org' && Number.isInteger(p.peerMetric) && p.peerMetric!>0 && p.peerMetric!<7 ? {peerMetric:p.peerMetric} : {}),
    order: p.order,
    sort: p.sort,
    topic: p.topic === true,
    single: p.single === true,
  }
}
