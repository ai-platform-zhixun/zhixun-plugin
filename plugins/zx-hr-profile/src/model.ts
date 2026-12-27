import { hoursSummary } from './attendance.ts'
export const manager = '周岚'
export const dimensions = {
  组织: ['组织结构', '人员配置', '组织能力', '工时投入'],
  员工: ['基本信息', '关键历练', '360评价', '成就信息', '工作投入'],
} as const
export type Kind = keyof typeof dimensions
export type Dimension = (typeof dimensions)[Kind][number]
export type View = Dimension | '概览' | '全部信息'
export const names = { 组织: '运营支持部', 员工: '林澈' }
export const prompts: Record<Dimension, [string, RegExp]> = {
  组织结构: ['部门下设哪些团队？', /结构|团队|下设|组别|几个组|部门人数|多少人/],
  人员配置: ['目前有多少人在岗？', /在岗|岗位|配置|入职|调入|出差|休假|年限/],
  组织能力: ['有多少人登记了专业资格？', /能力|资格|测评|绩效/],
  工时投入: ['部门上下班时间有什么变化？', /工时|上班|下班|打卡|考勤|时长|投入|加班|小时|工作时间/],
  基本信息: ['目前是什么岗位？', /基本|学历|职级|专业|岗位|部门|工龄|上级|主管/],
  关键历练: ['有哪些转岗和晋升经历？', /转岗|轮岗|调动|借调|晋升|经历|履历|历练|职责/],
  '360评价': ['360评价中哪些表现得到认可？', /360|评价|能力|素质|测评|资格|技能/],
  成就信息: ['近三年获得过哪些奖项？', /成就|成果|绩效|获奖|奖项|项目/],
  工作投入: ['最近上下班时间有变化吗？', /工时|上班|下班|打卡|考勤|投入|时长|工作时间|小时|加班/],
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
export function summary(view: View, kind: Kind): [string, string] {
  const data: Record<Dimension, [string, string]> = {
    组织结构: [
      '运行组 13 人，比交付组多 2 人',
      '运行组占部门人数的 54.2%。两个团队中，集团工龄满 5 年的共有 10 人，占 41.7%。',
    ],
    人员配置: [
      '在岗 21 人，另有 2 人出差、1 人休假',
      '在岗率为 87.5%。技术支持岗位有 9 人，比运行保障岗位多 2 人。',
    ],
    组织能力: [
      '16 人登记了专业资格，20 人有测评记录',
      '系统集成资格登记最多，共 8 人。另有 4 人暂无测评记录。',
    ],
    工时投入: hoursSummary(false),
    基本信息: [
      '信息管理专业硕士，现任业务分析师',
      '在运营支持部交付组任职 2 年 3 个月，现为专业四级，直属上级为' + manager + '。',
    ],
    关键历练: [
      '从业务部借调半年后正式转岗',
      '2024 年 3 月借调运营支持部，9 月转入交付组，次年 6 月晋升专业四级。',
    ],
    '360评价': [
      '2025 年需求分析得分从上年的 4.4 升至 4.6',
      '沟通协作从 4.2 升至 4.3。两年分别收到 6 份和 8 份评价，评价人可能不同。',
    ],
    成就信息: [
      '连续两年考核优秀，近三年获奖 3 次',
      '2024、2025 年均获个人服务保障奖，2026 年获团队优秀项目奖。',
    ],
    工作投入: hoursSummary(true),
  }
  if (view !== '概览' && view !== '全部信息') return data[view]
  return kind === '员工'
    ? [
        '林澈转入交付组后晋升专业四级',
        '入职以来先后在两个部门任职。最近两次年度考核均为优秀，近三年获得两项个人奖和一项团队奖。',
      ]
    : [
        '两个团队共 24 人，当前在岗率 87.5%',
        '运行组比交付组多 2 人，技术支持是人数最多的岗位。12 月 7 日至 13 日，交付组人均工时比运行组多 1.2 小时。',
      ]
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

export const ratings: [string, string][] = [
  ['2023 年', '良好'],
  ['2024 年', '优秀'],
  ['2025 年', '优秀'],
]
export const reviews = [
  ['2024', '6 份', '4.4', '4.2', '良好'],
  ['2025', '8 份', '4.6', '4.3', '优秀'],
]
export const coverage = [
  ['资格登记', 16],
  ['测评覆盖', 20],
] as const
export const careerSteps = [
  ['2021.09', '入职业务部', '入职'],
  ['2024.03', '借调运营支持部', '借调'],
  ['2024.09', '正式转入交付组', '转岗'],
  ['2025.06', '晋升专业四级', '晋升'],
] as const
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
function timeActions(emp: boolean) {
  return [
    analysis('AI 趋势', 'trend', 'trend', '哪天的下班打卡最晚？', ...hoursSummary(emp, true)),
    analysis(
      'AI 对比',
      'compare',
      'comparison',
      emp ? '个人周工时和部门均值相差多少？' : '两组人均周工时相差多少？',
      emp ? '个人周工时与部门均值持平' : '交付组人均多 1.2 小时',
      emp
        ? '12 月 7 日至 13 日，个人工时和部门人均工时均为 40 小时。'
        : '12 月 7 日至 13 日，交付组人均 40.6 小时，运行组 39.4 小时。',
    ),
  ]
}
const actions: Record<Dimension, ReturnType<typeof analysis>[]> = {
  组织结构: [
    analysis(
      'AI 团队对比',
      'tree',
      'team',
      '两个团队的人数相差多少？',
      '运行组比交付组多 2 人',
      '运行组占 54.2%，交付组占 45.8%。',
    ),
    analysis(
      'AI 变动梳理',
      'trend',
      'changes',
      '今年有哪些人员变动？',
      '本年新入职 3 人，轮岗调入 2 人',
      '另有 1 人职级晋升。晋升不计入新增人数。',
    ),
  ],
  人员配置: [
    analysis(
      'AI 岗位分布',
      'people',
      'positions',
      '哪个岗位的人数最多？',
      '技术支持岗位占比最高，为 37.5%',
      '技术支持 9 人，业务分析 8 人，运行保障 7 人。',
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
      'AI 资格分布',
      'layers',
      'experience',
      '哪个类别的资格登记人数最多？',
      '系统集成资格有 8 人登记',
      '同一人可能登记多项资格，人数按类别分别统计。',
    ),
    analysis(
      'AI 测评覆盖',
      'sparkle',
      'backup',
      '多少人缺少测评记录？',
      '4 人暂无测评记录',
      '20 人有测评记录，覆盖率为 83.3%。',
    ),
  ],
  工时投入: timeActions(false),
  基本信息: [
    analysis(
      'AI 任职梳理',
      'work',
      'career',
      '何时转入当前团队？',
      '2024 年 9 月正式转入交付组',
      '此前在业务部任职，2024 年 3 月借调运营支持部。',
    ),
    analysis(
      'AI 教育背景',
      'degree',
      'info',
      '最高学历和所学专业是什么？',
      '最高学历为硕士，专业为信息管理',
      '现任业务分析师，属于专业技术序列。',
    ),
  ],
  关键历练: [
    analysis(
      'AI 岗位变化',
      'trend',
      'career',
      '借调和正式转岗分别在何时？',
      '从业务部转入运营支持部',
      '2024 年 3 月借调，9 月正式转入交付组。',
    ),
    analysis(
      'AI 晋升回顾',
      'work',
      'career',
      '上次晋升在什么时候？',
      '转岗九个月后晋升',
      '2025 年 6 月晋升专业四级。',
    ),
  ],
  '360评价': [
    analysis(
      'AI 测评解读',
      'report',
      'evidence',
      '测评各分项得分如何？',
      '需求分析得分为 4.6 分',
      '沟通协作 4.3 分，均按 5 分制统计。',
    ),
    analysis(
      'AI 资格梳理',
      'layers',
      'info',
      '登记了哪些专业资格？',
      '系统集成与数据分析各一项',
      '登记年份分别为 2023 和 2025 年，当前有效期需查验证书。',
    ),
  ],
  成就信息: [
    analysis(
      'AI 绩效回顾',
      'report',
      'outcomes',
      '最近三次绩效考核结果如何？',
      '绩效从良好提升至优秀',
      '2023 年考核良好，2024、2025 年均为优秀。',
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
  工作投入: timeActions(true),
}
export function toolsFor(kind: Kind, view: View): ProfileTool[] {
  const summaryTool = { name: 'AI 总结', icon: 'report', view }
  if (view !== '全部信息' && view !== '概览')
    return [summaryTool, ...actions[view].map((tool) => ({ ...tool, view }))]
  const hours: Dimension = kind === '员工' ? '工作投入' : '工时投入'
  const links: ProfileTool[] =
    kind === '员工'
      ? [
          { name: 'AI 历练梳理', icon: 'work', view: '关键历练' },
          { name: 'AI 成果盘点', icon: 'medal', view: '成就信息' },
          { name: 'AI 360评价分析', icon: 'sparkle', view: '360评价' },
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
  if (view === '全部信息' || view === '概览')
    return dimensions[kind].map((d) => ({ question: prompts[d][0], view: d }))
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
  if (/^(总览|概览|全景)$/.test(query)) return { question, view: '概览' }
  if (query === '全部信息') return { question, view: '全部信息' }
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
