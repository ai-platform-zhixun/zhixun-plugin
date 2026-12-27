import { review360, axes } from './review360.ts'
import { employeeEvidence } from './employee-evidence.ts'
import type { Data } from './analysis'
import type { Packet, Row } from './layered-cache'
import {
  chart as c,
  facts as f,
  section as s,
  hours,
  show,
  rows,
  group,
  sum,
  distribution,
  type Page,
} from './layered-model.ts'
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
  // 两张表都可能引用同一份员工自填记录。仅改展示中的署名，保留原始材料和引文。
  const withAuthor = (items: Row[], key: '个人贡献' | '贡献') => items.map(item => {
    const detail = item[key]
    return b.姓名 && typeof detail === 'string' && /^本人(?:主持|负责|提出|承担|参与)/.test(detail)
      ? { ...item, [key]: String(b.姓名) + detail.slice(2) } : item
  })
  const contributions = withAuthor(rows(r.个人贡献), '个人贡献')
  const school = rows(b.教育经历),
    roles = rows(k.任职详情).slice().reverse(),
    internal = roles.filter((v) => v.任职类型 === '主要任职')
  const projects = rows(r.项目经历),
    tasks = rows(r.任务登记).filter((v) => String(v.完成日).startsWith(x.date.slice(0, 4)))
  const cert = rows(a.资格),
    last = annual.at(-1),
    review = employeeEvidence(x).performance,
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
  const performance = review.summary.replaceAll('*','')
  const practical = hr
    ? '培训后是否独立承担过相关任务，是判断技能能否用于实际工作的关键。'
    : '近期任务中独立作出的判断和实际交付，可作为下一次分工的依据。'
  const contact = hr ? '可以围绕当前岗位选择一项具体练习。' : '在下次工作回顾中了解过往经验在现岗的应用。'
  const position = core.position?.[0] ?? {}
  const skills = core.skills ?? []
  const skillTable = c('岗位专业技能及等级', skills, '类别 技能 等级 条数')
  const appraisal=tab===3?review360(x):undefined
  const reviewRows:Row[]=appraisal?axes.map((name,i)=>({
    来源:'360评价',起始:'2026-11-01',截至:'2026-11-30',分项:name,指标:name,均分:appraisal.scores[i],指标数:1,
  })):[]
  const evaluations=[...reviewRows,...(core.evaluation??[])]
  const assessment = c('评价分项与变化', evaluations, '来源 起始 截至 分项 均分 等级 指标数')
  const assignments = c('抽调与借调经历', core.secondments ?? [], '开始 结束 事项 部门')
  const rolesCount = rows(r.任务角色)
  const awards = rows(r.奖惩明细).filter((v) => v.撤销 === 'N')
  const recentAwards = awards.filter((v) => v.日期 && Number(String(v.日期).slice(0, 4)) >= Number(year) - 2)
  const roleCounts = f('任务分工 · 按登记角色', {
    牵头: rolesCount.find((v) => v.角色 === '牵头人')?.件数 ?? '无明确标识',
    参与: rolesCount.find((v) => v.角色 === '参与人')?.件数 ?? 0,
    经办: rolesCount.find((v) => v.角色 === '经办人')?.件数 ?? 0,
    协调: rolesCount.find((v) => v.角色 === '协调人')?.件数 ?? 0,
    协办: rolesCount.find((v) => v.角色 === '协办人')?.件数 ?? 0,
  })
  const prizes = f('奖惩登记 · 排除撤销', {
    累计奖励表彰: awards.filter((v) => v.类型 !== '惩戒').length,
    累计惩戒: awards.filter((v) => v.类型 === '惩戒').length,
    近三年奖励表彰: recentAwards.filter((v) => v.类型 !== '惩戒').length,
    近三年惩戒: recentAwards.filter((v) => v.类型 === '惩戒').length,
    个人与集体归属: '未明确区分',
  })
  const focus = f('任职与专业标签', {
    性别: profile.性别,
    政治面貌: profile.党群,
    学历: b.最高学历,
    业务序列: position.业务序列,
    登记专长: position.登记专长,
    技能等级: skills[0] ? [skills[0].技能, skills[0].等级].filter(Boolean).join(' · ') : null,
  })
  const outcomes = c('本年主要项目及成果', core.projects ?? [], '项目 分工 进度 评审 采用')
  const quota = d.quota?.[0]?.参考额度
  const used = core.year?.[0]?.年假
  const job = f(
    '当前任职',
    {
      单位: b.单位,
      部门: b.部门,
      岗位: b.登记岗位,
      职级: b.职级,
      现部门起始: position.现部门起始,
      现部门月数: position.现部门月数,
      现岗月数: b.现岗整月,
      直属上级: position.直属上级,
      工作组: position.工作组,
    },
    1,
  )
  const edu = f(
    '教育与专业',
    { 院校: b.最高学历院校, 专业: b.专业, 学历: b.最高学历, 学位: b.最高学位, 毕业: school.slice().reverse().find(v => (b.最高学位 && v.学位 === b.最高学位) ||
      (!b.最高学位 && v.学历 === b.最高学历))?.截至 },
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
    for (let y = begin; y <= end; y++) {
      const year = annual.filter(v => Number(v.年度) === y)
      data.push(year.length === 1 ? year[0] : { 年度: y, 分数: null })
    }
    return c(limit === 7 ? '近七年考核 · 分' : '历年考核分数', data, '年度 分数', 'line', 4)
  }
  const projectTime = c('项目投入 · 近三年', projects, '项目 小时', 'bar', 2)
  const projectKinds = c('项目类型与占比', distribution(projects.filter(r => r.类型), '类型', '类型', '项目数'), '类型 项目数 占比', 'table', 2)
  const projectRoles = c(
    '项目角色与占比',
    distribution(projects, '角色', '分工', '项目数'),
    '分工 项目数',
    'ring',
    2,
  )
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
    {
      年内完成出差: w.年内已完成出差次数,
      休假天数: w.休假天数,
      完整周小时: w.完整周合计小时,
      平均下班: w.平均下班时间,
    },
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
          现部门任职: position.现部门月数 == null ? null : show(position.现部门月数) + ' 个月',
          近三年项目: projects.length,
          近三年培训学时: sum(courses, '学时'),
          最近考核: last?.等级,
          上月有效工时: hour.last.工时 == null ? null : show(hour.last.工时) + ' 小时',
        },
        lead: '知悉',
        note: service + (hr ? learning : work) + performance,
        action: contact,
        sections: [
          s('任职与经历', route || service, job, focus, direction, advanced),
          s(
            '工作表现与投入',
            hour.insight,
            scores(7),
            c('有效工时 · 本月截至 ' + x.date.slice(8) + ' 日', hour.recent.slice(-6), '月份 工时', 'bar', 5),
            projectRoles,
            projectTime,
          ),
          ...(full
            ? [
                s('职业发展全景', service, timeline, prizes, roleCounts, outcomes),
                s('教育、能力与资格', learning, edu, credentials, training),
                s('近三年项目与成果', work + '项目进度和个人分工分开列出。', projectAxis, task, projectKinds),
                s('时间安排与近期关怀', contact, travel, hour.current.cards[1], care),
              ]
            : []),
        ],
      }
    case 1:
      return {
        title: post,
        metrics: {
          最高学历: b.最高学历,
          最高学位: b.最高学位,
          专业: b.专业,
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
              现部门起始: position.现部门起始,
            }),
            edu,
            job,
          ),
          s('工作节点', route || '按有明确日期的记录排列。', timeline),
          ...(full
            ? [
                s(
                  '任职时间与汇报关系',
                  '按现部门和岗位登记统计，未登记的家庭信息保留空缺。',
                  c(
                    '任职起点对照',
                    [
                      { 经历: '公司', 开始: b.加入公司日期, 月数: b.司龄整月 },
                      { 经历: '现部门', 开始: position.现部门起始, 月数: position.现部门月数 },
                      { 经历: '现岗', 开始: profile.现岗起始, 月数: b.现岗整月 },
                      { 经历: '现职级', 开始: profile.职级起始, 月数: b.现职级整月 },
                    ],
                    '经历 开始 月数',
                  ),
                  c(
                    '不同经历的累计月数',
                    [
                      { 类别: '公司', 月数: b.司龄整月 },
                      { 类别: '现部门', 月数: position.现部门月数 },
                      { 类别: '现岗', 月数: b.现岗整月 },
                      { 类别: '现职级', 月数: b.现职级整月 },
                    ],
                    '类别 月数',
                    'bar',
                  ),
                  c('所属团队', d.team ?? [], '岗位 人数'),
                  credentials,
                  c('当前分管与部门负责人', core.chain ?? [], '分管 总监 副总监'),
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
          抽调借调记录: core.secondments?.length,
          已生效轮岗次数: k.轮岗事件数 as number,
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
          s(
            '主要转折',
            service,
            direction,
            assignments,
            c(
              '跨领域经历',
              [...(core.domains ?? [])].sort((a, b) => String(a.首次).localeCompare(String(b.首次))),
              '首次 领域 最近',
              'timeline',
            ),
          ),
          s('近三年重点经历', work, projectTime, projectList),
          ...(full
            ? [
                s(
                  '职业发展路线图',
                  '借调与主岗可并行。按有日期的领域记录计算，同一领域重叠天数只计一次，跨领域年数不可直接相加。',
                  timeline,
                  c('各领域累计工作年限', core.domains ?? [], '领域 首次 最近 累计年'),
                  c(
                    '任职与借调时间对照',
                    [
                      ...roles.map((r) => ({ 开始: r.开始, 结束: r.计至, 事项: r.任职类型, 部门: r.部门 })),
                      ...(core.secondments ?? []),
                    ].sort((a, b) => String(a.开始).localeCompare(String(b.开始))),
                    '开始 结束 事项 部门',
                    'timeline',
                  ),
                ),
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
        title: appraisal?appraisal.title:skills.length
          ? '专业技能 · ' + show(skills[0].技能)
          : progress.length
            ? '近期进阶方向 · ' + show(progress.at(-1)?.主题)
            : '学习与专业实践',
        metrics: {
          登记技能: new Set(skills.map((v) => v.技能)).size,
          评价分项: evaluations.length ? new Set(evaluations.map((v) => v.分项)).size : null,
          培训次数: courses.length,
          培训学时: sum(courses, '学时'),
          学习主题: new Set(courses.map((v) => v.主题)).size,
          本年二级课程: courses.filter((v) => Number(v.级别) === 2 && String(v.日期).startsWith(year)).length,
          专业资格: cert.length,
        },
        lead: '知悉',
        note: appraisal?appraisal.summary.replaceAll('*',''):learning + (hr ? '可从同月项目寻找课程应用样本。' : '判断是否独立掌握，还需要具体工作成果。'),
        action: appraisal?.next??practical,
        sections: [
          s(
            '岗位技能与实践',
            '专业技能按等级列出，项目经历列明实际分工。',
            skillTable,
            ...(appraisal?[c('本轮 360 反馈',appraisal.groups.map(g=>({角色:g.label,人数:g.count,反馈类型:g.original?'上级原文':'意见归纳',内容:g.original||g.summary||''})),'角色 人数 反馈类型 内容','table',3)]:rows(a.分角色反馈).length?[c('本轮 360 反馈',rows(a.分角色反馈),'角色 人数 肯定 建议','table',3)]:[]),
            c('分项评价记录', evaluations, '分项 等级 均分 来源 起始 截至'),
            outcomes,
            training,
            advanced,
            credentials,
          ),
          s('学习与工作经历', work, c('学习方向的变化', courses, '日期 主题 级别', 'timeline'), projectAxis),
          ...(full
            ? [
                s(
                  '学习重心与进阶',
                  '不同课程、不同级别的分数不直接比较。',
                  c('各主题累计学时', group(courses, '主题', '学时'), '分类 合计', 'bar'),
                  c(
                    '同一主题结课分数',
                    [...courses].sort((a, b) => String(a.主题).localeCompare(String(b.主题))),
                    '主题 日期 级别 分数',
                  ),
                ),
                s(
                  '课程与任务时间对照',
                  '同月参加培训和项目，无法说明项目中用到了所学内容。',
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
                  '工作业绩、态度、作风和能力只按正式分项列示。无登记时保留空缺，不能从工时或培训推断。',
                  assessment,
                  c('培训后的实践记录', d.applied ?? [], '培训日期 技能 实践日期 项目 分工 观察'),
                  c('自述技能', rows(a.模拟自述技能), '技能 自述程度'),
                  c('测评分项', [...reviewRows,...rows(a.测评指标)], '起始 截至 分项 指标 均分'),
                ),
              ]
            : []),
        ],
      }
    case 4:
      return {
        title: performance,
        metrics: {
          最近考核: review.rows.at(-1)?.[1] ?? review.tag,
          年度得分: review.score ?? null,
          较上年: review.change ?? null,
          近三年优秀: review.excellent==null ? '—' : review.excellent + ' 次',
          累计奖励表彰: awards.filter(v=>/奖励|表彰|荣誉|获奖/.test(String(v.类型))).length + ' 次',
        },
        lead: '知悉',
        note:
          work +
          (hr
            ? '当年考核反映当年的工作表现。'
            : '本年有 ' + tasks.length + ' 项任务记录了完成日期。参与项目不代表成果已被采纳。'),
        action: practical,
        sections: [
          s(
            '近期表现',
            performance + ' 协调、经办与牵头分别登记。',
            ...(contributions.length?[c('个人分工与成果', contributions,'事项 分工 进展 个人贡献','table',4)]:[]),
            roleCounts,
            prizes,
            scores(7),
            task,
            c('历年考核等级', annual.slice(-7), '年度 等级'),
          ),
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
                  '关联文稿未标明研究报告类型或主笔。奖励已排除撤销记录，个人和集体奖励未分开。',
                  c('近三年奖惩 · 未撤销', recentAwards, '日期 类型 名称 等级'),
                  c('历年关联材料', rows(r.年度材料), '年度 签报 研究文稿', 'bar'),
                  c('个人与集体奖惩 · 按登记', rows(r.奖惩明细), '日期 类型 名称 等级 撤销'),
                ),
                s(
                  '从参与到收尾',
                  '采用与评审按登记日期分别展示。',
                  c('项目分工与成果应用', withAuthor(d.outputs ?? [], '贡献'), '项目 分工 进度 贡献 评审 采用'),
                  c('项目过程', d.stages ?? [], '月份 项目 角色 阶段 小时'),
                  c(
                    '任务分工与进度',
                    distribution(
                      rows(r.任务登记).map((v) => ({
                        分工与状态: [v.角色 || '未登记', v.状态 || '未登记'].join(' · '),
                      })),
                      '分工与状态',
                      '分工与状态',
                      '件数',
                    ),
                    '分工与状态 件数 占比',
                  ),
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
                  f('年假参考 · 天', {
                    参考额度: quota,
                    年内已休: used,
                    参考余额: quota == null || used == null ? null : Number(quota) - Number(used),
                  }),
                  c(
                    '差旅目的地分布',
                    distribution(d.journeys ?? [], '目的地', '目的地', '次数'),
                    '目的地 次数 占比',
                  ),
                  c('本年差旅明细', d.journeys ?? [], '出发 返回 目的地 事项 来源'),
                  c('月度休假类型', d.absence ?? [], '月份 假别 天数 来源'),
                  c(
                    '月度差旅与休假',
                    hour.months.filter((r) => String(r.月份).startsWith(year)),
                    '月份 出差次数 休假 年假',
                    'bar',
                  ),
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
