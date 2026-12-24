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
    成就信息: ['今年牵头 2 个项目，参与 4 个项目', '近三年获个人服务保障奖 2 次，另有 1 项团队优秀项目奖。'],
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

// Each focused analysis points to the record or chart that supports its summary.
export type Focus = {
  visual:
    | 'team'
    | 'changes'
    | 'positions'
    | 'attendance'
    | 'experience'
    | 'backup'
    | 'info'
    | 'career'
    | 'evidence'
    | 'outcomes'
    | 'trend'
    | 'comparison'
  title: string
  detail: string
}
export type ProfileTool = { name: string; icon: string; view: View; focus?: Focus }
function analysis(
  name: string,
  icon: string,
  visual: Focus['visual'],
  question: string,
  title: string,
  detail: string,
) {
  return { name, icon, question, focus: { visual, title, detail } }
}
const actions: Record<Dimension, ReturnType<typeof analysis>[]> = {
  组织结构: [
    analysis(
      'AI 团队对比',
      'tree',
      'team',
      '两个团队的人数相差多少？',
      '运行组比交付组多 2 人',
      '运行组 13 人，占 54.2%。交付组 11 人，占 45.8%。',
    ),
    analysis(
      'AI 变动梳理',
      'trend',
      'changes',
      '今年有哪些人员变动？',
      '本年新入职 3 人，轮岗调入 2 人',
      '另有 1 人职级晋升。晋升属于职级变化，不能计入新增人数。',
    ),
  ],
  人员配置: [
    analysis(
      'AI 岗位分布',
      'people',
      'positions',
      '哪个岗位的人数最多？',
      '技术支持岗位占比最高，为 37.5%',
      '技术支持 9 人，业务分析 8 人，运行保障 7 人。人数最多和最少的岗位相差 2 人。',
    ),
    analysis(
      'AI 在岗分析',
      'user',
      'attendance',
      '目前的在岗率是多少？',
      '当前在岗率为 87.5%',
      '24 名在册员工中有 21 人在岗，另外 2 人出差、1 人休假。',
    ),
  ],
  组织能力: [
    analysis(
      'AI 经验分布',
      'layers',
      'experience',
      '哪些工作有多人具备经验？',
      '接口联调有 5 人具备经验',
      '验收核对、运行值班、应急切换分别有 4 人、3 人、1 人具备经验。同一人可能参与多项工作。',
    ),
    analysis(
      'AI 备份核查',
      'sparkle',
      'backup',
      '哪项工作需要核实替补安排？',
      '应急切换只有 1 人有记录',
      '建议先核实替补人员的演练记录。现有记录无法确认是否已安排替补。',
    ),
  ],
  工时投入: [
    analysis(
      'AI 趋势',
      'trend',
      'trend',
      '交付组哪一周的工时最高？',
      '交付组周工时在 11 月 30 日当周达到峰值',
      '交付组当周人均 46.6 小时，随后两周回落至 44.4 小时。运行组近四周稳定在 40 小时。',
    ),
    analysis(
      'AI 对比',
      'compare',
      'comparison',
      '两组人均周工时相差多少？',
      '交付组比运行组每周人均多 4.4 小时',
      '近四周交付组人均周工时为 44.4 小时，运行组为 40 小时。比较范围为连续八周记录完整的 22 人。',
    ),
  ],
  基本信息: [
    analysis(
      'AI 任职梳理',
      'work',
      'career',
      '何时转入当前团队？',
      '2024 年 9 月正式转入交付组',
      '林澈此前在业务部任职，2024 年 3 月借调运营支持部，2025 年 6 月晋升专业四级。',
    ),
    analysis(
      'AI 教育背景',
      'degree',
      'info',
      '最高学历和所学专业是什么？',
      '最高学历为硕士，专业为信息管理',
      '目前在运营支持部交付组任业务分析师，属于专业技术序列。',
    ),
  ],
  关键历练: [
    analysis(
      'AI 岗位变化',
      'trend',
      'career',
      '借调和正式转岗分别在何时？',
      '从业务部转入运营支持部',
      '2024 年 3 月借调，9 月正式转入交付组，工作内容从需求核对扩展到联调和验收。',
    ),
    analysis(
      'AI 项目经历',
      'work',
      'outcomes',
      '今年牵头了哪些上线工作？',
      '今年牵头两项上线工作',
      '3 月负责结算改造的接口联调，6 月负责对账升级的验收核对。',
    ),
  ],
  能力素质: [
    analysis(
      'AI 项目依据',
      'report',
      'evidence',
      '有哪些联调和验收材料？',
      '联调与验收有 6 份相关材料',
      '结算接口联调记录 4 份，对账升级验收报告 2 份。材料数量用于核对经历。',
    ),
    analysis(
      'AI 能力应用',
      'layers',
      'outcomes',
      '联调和验收分别用于哪些项目？',
      '联调和验收分别用于两项上线工作',
      '结算改造涉及接口联调，对账升级涉及验收核对。可结合项目交付情况进一步核实。',
    ),
  ],
  成就信息: [
    analysis(
      'AI 成果梳理',
      'report',
      'outcomes',
      '今年牵头和参与了多少项工作？',
      '今年牵头 2 项工作，参与 4 项',
      '两项牵头工作分别在 3 月和 6 月上线，涉及结算改造与对账升级。',
    ),
    analysis(
      'AI 奖项回顾',
      'medal',
      'outcomes',
      '个人奖和团队奖分别有几项？',
      '近三年获得 2 项个人奖、1 项团队奖',
      '2024 和 2025 年获得服务保障奖，2026 年随团队获得优秀项目奖。',
    ),
  ],
  工作投入: [
    analysis(
      'AI 趋势',
      'trend',
      'trend',
      '最近一周工时比上周少多少？',
      '最近一周回落至 39 小时',
      '近四周依次为 40、43、42、39 小时。最近一周比前一周减少 3 小时。',
    ),
    analysis(
      'AI 对比',
      'compare',
      'comparison',
      '个人周工时与部门均值相差多少？',
      '个人周工时比部门均值少 1 小时',
      '近四周个人平均每周工作 41 小时，部门为 42 小时。前四周两者均为 40 小时。',
    ),
  ],
}
export function toolsFor(kind: Kind, view: View): ProfileTool[] {
  const summaryTool = { name: 'AI 总结', icon: 'report', view }
  if (view !== '全部信息') return [summaryTool, ...actions[view].map((tool) => ({ ...tool, view }))]
  const hours: Dimension = kind === '员工' ? '工作投入' : '工时投入'
  const links: ProfileTool[] =
    kind === '员工'
      ? [
          { name: 'AI 历练梳理', icon: 'work', view: '关键历练' },
          { name: 'AI 成果盘点', icon: 'medal', view: '成就信息' },
          { name: 'AI 能力分析', icon: 'sparkle', view: '能力素质' },
        ]
      : [
          { name: 'AI 结构分析', icon: 'tree', view: '组织结构' },
          { name: 'AI 人员盘点', icon: 'people', view: '人员配置' },
          { name: 'AI 能力分析', icon: 'sparkle', view: '组织能力' },
        ]
  return [summaryTool, ...actions[hours].map((tool) => ({ ...tool, view: hours })), ...links]
}

export type ProfileQuestion = { question: string; view: View; focus?: Focus }

export function questionsFor(kind: Kind, view: View): ProfileQuestion[] {
  if (view === '全部信息') return dimensions[kind].map((d) => ({ question: prompts[d][0], view: d }))
  return [
    { question: prompts[view][0], view },
    ...actions[view].map(({ question, focus }) => ({ question, view, focus })),
  ]
}

const normalize = (text: string) => text.trim().replace(/[？?]$/, '')
export function resolveQuestion(kind: Kind, text: string): ProfileQuestion | undefined {
  const question = text.trim()
  const query = normalize(question)
  if (!query) return
  if (/^(全部信息|总览|概览|全景)$/.test(query)) return { question, view: '全部信息' }
  const options = dimensions[kind]
  // Check exact prompts before broad keywords such as 项目 or 工时.
  for (const view of options) {
    const match = questionsFor(kind, view).find((item) => normalize(item.question) === query)
    if (match) return { ...match, question }
  }
  const view = [...options].reverse().find((d) => prompts[d][1].test(query))
  if (view) return { question, view }
}
export function matchQuestion(kind: Kind, text: string): View | undefined {
  return resolveQuestion(kind, text)?.view
}
