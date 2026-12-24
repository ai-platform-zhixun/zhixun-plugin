export const manager = '周岚'
export const dimensions = {
  组织: ['组织结构', '人员配置', '组织能力', '工时投入'],
  员工: ['基本信息', '关键历练', '能力素质', '成就信息', '工作投入'],
} as const
export type Kind = keyof typeof dimensions
export type Dimension = (typeof dimensions)[Kind][number]
export type View = Dimension | '全部信息'
export const names = { 组织: '运营支持部', 员工: '林澈' }
export const prompts: Record<Dimension, [string, RegExp]> = {
  组织结构: ['部门下设哪些团队？', /结构|团队|下设|组别|几个组|部门人数|多少人/],
  人员配置: ['目前有多少人在岗？', /在岗|岗位|配置|入职|调入|出差|休假|年限/],
  组织能力: ['哪些工作只有一人做过？', /能力|只有|一人|经验|备份|应急|联调|重点工作/],
  工时投入: ['哪个组的工时增加了？', /工时|时长|投入|加班|小时|工作时间/],
  基本信息: ['目前是什么岗位？', /基本|学历|职级|专业|岗位|部门|工龄|上级|主管/],
  关键历练: ['转岗后承担了哪些新职责？', /转岗|轮岗|调动|借调|晋升|经历|履历|历练|职责/],
  能力素质: ['哪些项目体现了联调能力？', /能力|素质|联调|技能|验收|材料/],
  成就信息: ['近三年获得过哪些奖项？', /成就|成果|牵头|获奖|奖项|项目/],
  工作投入: ['最近的工作时长有变化吗？', /工时|投入|时长|工作时间|小时|加班/],
}
export function matchQuestion(kind: Kind, text: string): View | undefined {
  const query = text.trim()
  if (!query) return
  if (/^(全部信息|总览|概览|全景)$/.test(query)) return '全部信息'
  const options = dimensions[kind]
  return (
    options.find((d) => prompts[d][0] === query) ??
    [...options].reverse().find((d) => prompts[d][1].test(query))
  )
}
export const samples = {
  组织: { name: names.组织, description: '业务中心 · 24 人' },
  员工: { name: names.员工, description: '运营支持部 · 业务分析师' },
}
export type Metric = readonly [string, string, string]
export type Row = readonly [string, number, number]
export const staff: Row[] = [
  ['交付组', 11, 0],
  ['运行组', 13, 1],
]
export const jobs: Row[] = [
  ['技术支持', 9, 2],
  ['业务分析', 8, 1],
  ['运行保障', 7, 3],
]
export const status: Row[] = [
  ['在岗', 21, 2],
  ['出差', 2, 4],
  ['休假', 1, 3],
]
export const work: Row[] = [
  ['接口联调', 5, 2],
  ['验收核对', 4, 0],
  ['运行值班', 3, 1],
  ['应急切换', 1, 3],
]
export const tenure: Row[] = [
  ['5 年以上', 10, 2],
  ['3 年至不足 5 年', 8, 3],
  ['不足 3 年', 6, 0],
]
export const moves: Row[] = [
  ['新入职', 3, 3],
  ['轮岗调入', 2, 0],
  ['职级晋升', 1, 4],
]
export const weeks = ['10/26', '11/2', '11/9', '11/16', '11/23', '11/30', '12/7', '12/14']
export const days = [
  [7, 7, 9, 8, 8],
  [8, 9, 8, 8, 8],
  [8, 7, 9, 9, 7],
  [7, 8, 8, 9, 8],
  [8, 9, 8, 8, 8],
  [8, 9, 11, 8, 7],
  [7, 9, 10, 9, 7],
  [8, 9, 9, 8, 8],
]
export const weekly = days.map((d) => d.reduce((a, b) => a + b, 0))
export const person = [38, 40, 42, 40, 40, 43, 42, 39]
export const delivery = [39, 40.4, 40, 40.6, 42.2, 46.6, 44.4, 44.4],
  operations = [39, 41.5, 40, 39.5, 40, 40, 40, 40]
export const average = (a: number[]) => Number((a.reduce((s, n) => s + n, 0) / a.length).toFixed(1))
export function summary(view: View, kind: Kind) {
  const data: Record<Dimension, [string, string]> = {
    组织结构: ['两个团队共 24 人', '运行组 13 人，占 54.2%。交付组 11 人，占 45.8%。'],
    人员配置: ['24 人中有 21 人在岗', '另有 2 人出差、1 人休假。技术支持岗位人数最多，共 9 人。'],
    组织能力: [
      '应急切换仅 1 人有实操记录',
      '接口联调有 5 人具备经验，验收核对有 4 人。建议核对备用人员的演练记录。',
    ],
    工时投入: [
      '人均周工时增加 2 小时，增量来自交付组',
      '交付组从 40 增至 44.4 小时，运行组保持 40 小时。按连续八周记录完整的 22 人统计。',
    ],
    基本信息: [
      '林澈 · 业务分析师',
      '2021 年 9 月入职，现任运营支持部交付组业务分析师，职级为专业四级，直属上级为' + manager + '。',
    ],
    关键历练: [
      '从需求分析到项目交付',
      '2024 年 3 月借调运营支持部，9 月转入交付组，随后负责接口联调与上线验收。',
    ],
    能力素质: [
      '项目记录覆盖需求分析、联调与验收',
      '结算改造有接口联调记录，对账升级有验收报告。材料数量仅用于核对经历。',
    ],
    成就信息: ['今年牵头 2 个项目，参与 4 个项目', '近三年获个人服务保障奖 2 次，另有 1 项团队奖。'],
    工作投入: [
      '近四周平均每周工作 41 小时',
      '比前四周增加 1 小时，低于部门同期均值 1 小时。最近一周为 39 小时。',
    ],
  }
  if (view !== '全部信息') return data[view]
  return kind === '组织'
    ? [
        '两个团队共 24 人，工时增量集中在交付组',
        '在岗 21 人。四项重点工作中，接口联调有 5 人具备经验，应急切换仅有 1 人有实操记录。',
      ]
    : ['从核对需求到负责联调与验收', '林澈入职 5 年，转入交付组后负责结算改造的接口联调和对账升级的验收。']
}

export const positionTrack = ['岗位序列', '专业技术'] as const
export const education = [
  ['最高学历', '硕士'],
  ['所学专业', '信息管理'],
] as const
export const employmentDates = [
  ['入职时间', '2021 年 9 月'],
  ['转岗时间', '2024 年 9 月'],
  ['上次晋升', '2025 年 6 月'],
] as const

export const employeeDetails = [positionTrack, ...education, ...employmentDates] as const
