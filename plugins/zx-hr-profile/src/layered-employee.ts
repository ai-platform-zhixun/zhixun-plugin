import type { Data } from './analysis'
import type { Packet, Row } from './layered-cache'
import { chart as c, facts as f, section as s, hours, show, rows, group, sum, type Page } from './layered-model'
export function employeePage(x: Data, tab: number, full: boolean, hr: boolean, d: Packet): Page {
  const p = x.person!,
    b = p.基本信息 as Row,
    k = p.关键历练,
    a = p.能力素质,
    r = p.成就信息,
    w = p.工作投入 as Row
  const core = x.facts ?? {},
    profile = core.profile?.[0] ?? {},
    annual = core.annual ?? [],
    courses = core.courses ?? []
  const school = rows(b.教育经历),
    roles = rows(k.任职详情).slice().reverse(),
    internal = roles.filter((v) => v.任职类型 === '主要任职')
  const projects = rows(r.项目经历),
    tasks = rows(r.任务登记).filter((v) => String(v.完成日).startsWith(x.date.slice(0, 4)))
  const cert = rows(a.资格),
    last = annual.at(-1),
    prior = annual.at(-2),
    hour = hours(x, d, hr)
  const months = Number(b.司龄整月)
  const duration = b.司龄整月 == null ? null : Math.floor(months / 12) + '年' + (months % 12) + '个月'
  const year = x.date.slice(0, 4),
    progress = courses.filter((v) => Number(v.级别) >= 2)
  const main = internal.filter((v, i) => !i || v.部门 !== internal[i - 1].部门)
  const route = main
    .map((v) => v.部门)
    .filter(Boolean)
    .join(' → ')
  const post = show(b.登记岗位).startsWith(show(b.部门))
    ? show(b.登记岗位)
    : show(b.部门) + ' · ' + show(b.登记岗位)
  const service =
    '司龄 ' + show(duration) + '，现岗 ' + show(b.现岗整月) + ' 个月，现职级 ' + show(b.现职级整月) + ' 个月。'
  const learning =
    '近三年 ' +
    courses.length +
    ' 次培训，共 ' +
    sum(courses, '学时') +
    ' 学时。' +
    (progress.length ? '最近的进阶主题为' + show(progress.at(-1)?.主题) + '。' : '暂无进阶记录。')
  const work = projects.length + ' 个项目累计投入 ' + sum(projects, '小时') + ' 小时。'
  const performance = last
    ? String(last.年度) + ' 年考核为' + show(last.等级) + '，分数 ' + show(last.分数) + '。'
    : '暂无年度考核记录。'
  const practical = hr
    ? '请结合最近一次课程和同期任务，记录实际应用环节与下一次回访日期。'
    : '请选一项近期任务，了解本人承担的判断和最终交付。'
  const contact = hr ? '可在下次面谈核对岗位支持需求，记录回访时间。' : '在下次工作回顾中了解过往经验在现岗的应用。'
  const job = f(
    '当前任职',
    { 单位: b.单位, 部门: b.部门, 岗位: b.登记岗位, 职级: b.职级, 现岗月数: b.现岗整月, 直属上级: null },
    1,
  )
  const edu = f(
    '教育与专业',
    { 院校: b.最高学历院校, 专业: b.专业, 学历: b.最高学历, 学位: b.最高学位, 毕业: school[0]?.截至 },
    1,
  )
  const life: Row[] = [
    ...school.map((v) => ({ 时间: v.截至, 节点: '教育 · ' + show(v.学校) })),
    { 时间: b.参加工作日期, 节点: '参加工作' },
    { 时间: b.加入公司日期, 节点: '加入公司' },
    ...roles.map((v) => ({ 时间: v.开始, 节点: [v.部门 || v.单位, v.岗位, v.变动].filter(Boolean).join(' · ') })),
  ]
    .filter((v) => v.时间)
    .sort((l, r) => String(l.时间).localeCompare(String(r.时间)))
  const timeline = c('从毕业到今天', life, '时间 节点', 'timeline', 2)
  const direction = c('职业方向变化', main, '开始 部门 岗位', 'timeline', 2)
  const training = c(
    '各年度培训学时',
    group(
      courses.map((v) => ({ ...v, 年度: String(v.日期).slice(0, 4) })),
      '年度',
      '学时',
    ),
    '分类 合计',
    'bar',
    3,
  )
  const advanced = c('进阶课程', progress, '日期 课程 级别 分数', 'table', 3)
  const credentials = c('专业资格', cert, '资格名称 资格等级 颁发日期', 'table', 3)
  const scores = (limit: number) => {
    const end = Number(last?.年度),
      begin = Math.max(end - limit + 1, Number(annual[0]?.年度))
    const data: Row[] = []
    for (let y = begin; y <= end; y++)
      data.push(annual.find((v) => Number(v.年度) === y) ?? { 年度: y, 分数: null })
    return c(limit === 7 ? '近七年考核 · 分' : '历年考核分数', data, '年度 分数', 'line', 4)
  }
  const projectTime = c('项目投入 · 近三年', projects, '项目 小时', 'bar', 2)
  const projectList = c('项目经历', projects, '项目 角色 起始 截至 阶段 小时', 'table', 2)
  const projectAxis = c(
    '项目与岗位变化',
    [
      ...life.filter((v) => String(v.时间) >= '2024'),
      ...projects.map((v) => ({ 时间: v.起始, 节点: [v.项目, v.角色, v.阶段].join(' · ') })),
    ].sort((l, r) => String(l.时间).localeCompare(String(r.时间))),
    '时间 节点',
    'timeline',
    2,
  )
  const task = c('本年完成的任务', tasks, '任务名称 角色 分配日 完成日 状态', 'table', 4)
  const care = f(
    '重要日期',
    {
      生日: profile.生日,
      入职周年: String(b.加入公司日期 ?? '').slice(5),
      计划轮岗: b.计划轮岗日,
      预计退休: b.预计退休日,
    },
    1,
  )
  const travel = f(
    '出勤、休假与差旅',
    { 年内完成出差: w.年内已完成出差次数, 休假天数: w.休假天数, 完整周小时: w.完整周合计小时 },
    5,
  )
  const closing = String(projects.at(-1)?.截至 ?? '').slice(0, 7)
  const monthIndex = (v: string) => Number(v.slice(0, 4)) * 12 + Number(v.slice(5, 7))
  const around = hour.complete.filter((v) => Math.abs(monthIndex(String(v.月份)) - monthIndex(closing)) <= 2)
  const detail = [hour.trend, hour.annual]
  switch (tab) {
    case 0:
      return {
        title: post,
        metrics: {
          公司工龄: duration,
          近三年项目: projects.length,
          培训学时: sum(courses, '学时'),
          最近考核: last?.等级,
          上月有效工时: hour.last.工时,
        },
        lead: '知悉',
        note: service + (hr ? learning : work) + performance,
        action: contact,
        sections: [
          s('任职与经历', route || service, job, direction, advanced),
          s('工作表现与投入', hour.insight, scores(7), hour.current.cards[0], projectTime),
          ...(full
            ? [
                s('职业发展全景', service, timeline),
                s('教育、能力与资格', learning, edu, credentials, training),
                s('近三年项目与成果', work + '项目阶段与本人职责分别核对。', projectAxis, task),
                s('时间安排与近期关怀', contact, travel, hour.current.cards[1], care),
              ]
            : []),
        ],
      }
    case 1:
      return {
        title: post,
        metrics: {
          年龄: b.周岁,
          参加工作: b.参加工作日期,
          加入公司: b.加入公司日期,
          现职级起始: profile.职级起始,
          现岗起始: profile.现岗起始,
        },
        lead:
          '计划轮岗日' in b && b.计划轮岗日 && String(b.计划轮岗日) > x.date && String(b.计划轮岗日) <= '2027-01-19'
            ? '跟进'
            : '知悉',
        note: service + (hr ? '可结合岗位起始日安排阶段交流。' : '现职级与现岗按各自生效日期计算。'),
        action: contact,
        sections: [
          s(
            '个人档案',
            service,
            f('个人信息', {
              姓名: b.姓名,
              性别: profile.性别,
              周岁: b.周岁,
              党群: profile.党群,
              民族: profile.民族,
              出生地: profile.出生地,
            }),
            edu,
            job,
          ),
          s('工作节点', route || '按有明确日期的记录排列。', timeline),
          ...(full
            ? [
                s(
                  '任职时间与汇报关系',
                  '所属团队按登记岗位汇总。直属和分管关系尚未登记。',
                  c(
                    '不同经历的累计月数',
                    [
                      { 类别: '公司', 月数: b.司龄整月 },
                      { 类别: '现岗', 月数: b.现岗整月 },
                      { 类别: '现职级', 月数: b.现职级整月 },
                    ],
                    '类别 月数',
                    'bar',
                  ),
                  c('所属团队', d.team ?? [], '岗位 人数'),
                  credentials,
                ),
                s('近期发展与关怀', hr ? contact : performance, scores(7), advanced, care),
                s(
                  '教育经历',
                  '学历与学位按原记录分别展示。',
                  c('历次教育', school, '学校 专业 学历 学位 起始 截至'),
                ),
              ]
            : []),
        ],
      }
    case 2: {
      const pivot = String(profile.现岗起始 ?? main.at(-1)?.开始 ?? '').slice(0, 7)
      const index = (v: string) => Number(v.slice(0, 4)) * 12 + Number(v.slice(5, 7))
      const compare = hour.complete.filter((v) => {
        const offset = Math.abs(index(String(v.月份)) - index(pivot))
        return offset > 0 && offset <= 3
      })
      return {
        title: route || '任职经历与工作转折',
        metrics: {
          历任部门: new Set(internal.map((v) => v.部门).filter(Boolean)).size,
          内部主职: internal.length,
          轮岗: k.轮岗事件数 as number,
          晋升: k.晋升事件数 as number,
          项目小时: sum(projects, '小时'),
        },
        lead: '知悉',
        note:
          work +
          (hr
            ? service
            : '最近项目为' + show(projects.at(-1)?.项目) + '，登记角色为' + show(projects.at(-1)?.角色) + '。'),
        action: contact,
        sections: [
          s('主要转折', service, direction),
          s('近三年重点经历', work, projectTime, projectList),
          ...(full
            ? [
                s('职业发展路线图', '依据有日期的学习与任职记录排列。', timeline),
                s(
                  '毕业后至入职前',
                  '入司前资料不完整时不能推断工作空档。',
                  c(
                    '入司前履历',
                    roles.filter((v) => v.任职类型 === '入职前'),
                    '开始 计至 单位 岗位',
                  ),
                ),
                s(
                  '公司内任职',
                  '主职与兼任分别展示，阶段按相邻主职部门合并。',
                  c(
                    '任职记录',
                    roles.filter((v) => v.任职类型 !== '入职前'),
                    '开始 计至 任职类型 部门 岗位',
                  ),
                  c('工作阶段', main, '开始 部门 岗位 变动', 'timeline'),
                ),
                s('近三年项目', '项目角色以记录为准。', projectAxis, projectList),
                s(
                  (pivot || '现岗') + ' 转岗前后',
                  '排除转岗当月，前后各取三个完整月范围内的可用记录。',
                  c('前后三个完整月', compare, '月份 工作日 工时 日均 项目'),
                  c('项目投入 · 小时', compare, '月份 项目', 'bar'),
                ),
              ]
            : []),
        ],
      }
    }
    case 3:
      return {
        title: progress.length ? '近期进阶方向 · ' + show(progress.at(-1)?.主题) : '学习与专业实践',
        metrics: {
          培训次数: courses.length,
          培训学时: sum(courses, '学时'),
          学习主题: new Set(courses.map((v) => v.主题)).size,
          本年二级课程: courses.filter((v) => Number(v.级别) === 2 && String(v.日期).startsWith(year)).length,
          专业资格: cert.length,
        },
        lead: '知悉',
        note: learning + (hr ? '可从同月项目寻找课程应用样本。' : '判断是否独立掌握，还需要具体工作成果。'),
        action: practical,
        sections: [
          s('学习与专业基础', learning, training, advanced, credentials),
          s('学习与工作经历', work, c('学习方向的变化', courses, '日期 主题 级别', 'timeline'), projectAxis),
          ...(full
            ? [
                s(
                  '学习重心与进阶',
                  '分数按原课程和级别核对。',
                  c('各主题累计学时', group(courses, '主题', '学时'), '分类 合计', 'bar'),
                  c(
                    '同一主题结课分数',
                    [...courses].sort((a, b) => String(a.主题).localeCompare(String(b.主题))),
                    '主题 日期 级别 分数',
                  ),
                ),
                s(
                  '课程与任务时间对照',
                  '同月只说明时间重合，实际应用有待从任务样本确认。',
                  c('学习与项目', d.practice ?? [], '日期 课程 同月项目 角色'),
                  task,
                ),
                s(
                  '三年课程表',
                  practical,
                  ...[2024, 2025, 2026].map((y) =>
                    c(
                      y + ' 年',
                      courses.filter((v) => String(v.日期).startsWith(String(y))),
                      '日期 课程 学时 级别 分数',
                    ),
                  ),
                ),
                s(
                  '技能与测评',
                  '自述与正式评价分别读取。',
                  c('自述技能', rows(a.模拟自述技能), '技能 自述程度'),
                  c('测评分项', rows(a.测评指标), '起始 截至 分项 指标 均分'),
                ),
              ]
            : []),
        ],
      }
    case 4:
      return {
        title: performance,
        metrics: {
          最近考核: last?.等级,
          年度得分: last?.分数,
          较上年:
            last?.分数 != null && prior?.分数 != null && Number(last.年度) - Number(prior.年度) === 1
              ? Number((Number(last.分数) - Number(prior.分数)).toFixed(2))
              : null,
          本年完成任务: tasks.length,
          关联签报: r.关联签报份数 as number,
        },
        lead: '知悉',
        note:
          work +
          (hr
            ? '任务与考核按实际年份核对，不能用后续项目解释既往考核。'
            : '本年有 ' + tasks.length + ' 项任务记录了完成日期。请区分项目参与和成果采纳。'),
        action: practical,
        sections: [
          s('近期表现', performance, scores(7), task, c('历年考核等级', annual.slice(-7), '年度 等级')),
          s(
            '本年研究项目',
            work,
            c(
              '项目经历',
              projects.filter((v) => String(v.截至) >= year),
              '项目 角色 阶段 小时',
            ),
          ),
          ...(full
            ? [
                s('考核成绩与等级', '缺分年份断开显示，等级不换算成分数。', scores(100)),
                s(
                  '历年考核',
                  performance,
                  c('较早年度', annual.slice(0, -7), '年度 等级 分数'),
                  c('近七次登记', annual.slice(-7), '年度 等级 分数'),
                ),
                s(
                  '个人参与和集体成果',
                  '关联材料不代表本人主笔，奖励需核对归属和撤销状态。',
                  c('历年关联材料', rows(r.年度材料), '年度 签报 研究文稿', 'bar'),
                  c('个人与集体奖惩 · 按登记', rows(r.奖惩明细), '日期 类型 名称 等级 撤销'),
                ),
                s(
                  '从参与到收尾',
                  '阶段记录不含交付验收与采用证明。',
                  c('项目过程', d.stages ?? [], '月份 项目 角色 阶段 小时'),
                  c('完成与在办任务', rows(r.任务登记), '任务名称 角色 分配日 完成日 状态'),
                ),
              ]
            : []),
        ],
      }
    default:
      return {
        title: hour.text,
        metrics: hour.metrics,
        lead: '知悉',
        note: hour.insight,
        action: hr
          ? '对照本月与上月的假勤和项目日期，记录需要衔接的事项。'
          : '抽取最近两个完整月的任务清单，了解项目以外的工作变化。',
        sections: [
          hour.current,
          s('出勤与时间分配', hour.insight, hour.annual.cards[1], travel),
          ...(full
            ? [
                s(
                  '休假与差旅',
                  '项目收尾月份与出行按日期对照。',
                  hour.away,
                  c('最近项目截至月 ' + (closing || '—') + ' 前后', around, '月份 工时 项目', 'bar'),
                  c('登记日作息', rows(w.日班登记), '日期 上班 下班 登记小时'),
                ),
                ...detail,
                s(
                  '月度明细',
                  '累计工时已包含各分类。',
                  c('近三年记录', hour.months, '月份 工时 工作日 日均 标准 饱和度 项目 学习 差旅'),
                ),
              ]
            : []),
        ],
      }
  }
}
