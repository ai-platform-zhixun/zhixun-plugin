import type { Data } from './analysis'
import type { Row, Packet } from './layered-cache'
import { chart as c, facts as f, section as s, hours, show, rows, type Page } from './layered-model.ts'
export function annualTotals(points: { year: number; size: number | null; hires: number | null }[]) {
  return [...new Set(points.map((v) => v.year))].sort().map((y) => {
    const group = points.filter((v) => v.year === y)
    const total = (key: 'size' | 'hires') =>
      group.some((v) => v[key] == null) ? null : group.reduce((n, v) => n + Number(v[key]), 0)
    return { 年度: String(y), 人数: total('size'), 新增: total('hires') }
  })
}
export function organizationPage(x: Data, tab: number, full: boolean, hr: boolean, d: Packet): Page {
  const [structure, flow, cap] = x.org!,
    core = x.facts ?? {},
    hour = hours(x, d, hr)
  const count = x.count,
    teams = d.teams ?? [],
    org = x.path.length === 2 ? '部门' : x.path.length ? '单位' : '集团'
  const peers = x.path.length === 2 ? [] : x.path.length ? x.depts : x.units
  const pair = (obj: unknown) => Object.entries(obj ?? {}).map(([类别, 人数]) => ({ 类别, 人数: Number(人数) }))
  const dist = (name: string, obj: unknown, jump = 2) => c(name, pair(obj), '类别 人数', 'bar', jump)
  const annual = annualTotals(x.board?.annual ?? [])
  const scale = annual.length
    ? c('近五个完整年度末在册人数', annual.slice(-5), '年度 人数', 'line', 1)
    : c('当前人员月度记录覆盖', hour.recent, '月份 人数', 'line', 1)
  const age = dist('年龄分布', x.ages),
    service = dist('公司工龄', structure.司龄),
    education = c('学历构成', pair(x.education), '类别 人数', 'ring', 2)
  const ranking = peers
    .filter((v) => v.label && v.count)
    .map((v) => ({ 组织: v.label!, 人数: v.count, 周人均: v.hours }))
    .sort((a, b) => b.人数 - a.人数)
  const members =
    x.path.length === 2
      ? dist('部门岗位人数', structure.岗位人数前十, 1)
      : c('下级组织规模', ranking, '组织 人数', 'bar', 1)
  const status = dist('当日人员状态', x.status),
    retirement = dist('未来三年预计退休', flow.未来三年预计退休分年)
  const rotation = flow.快照次日至次年末计划轮岗人数 as number
  const plan = f(
    '近期人事安排',
    {
      至次年末计划轮岗: rotation,
      未来三年预计退休: x.retire,
      两类重合: flow.轮岗与预计退休交集 as number,
      轮岗日期缺失: flow.无计划日期人数 as number,
    },
    2,
  )
  const majors = c('专业人数前六位', rows(structure.专业名称前十).slice(0, 6), '专业 人数', 'bar', 2)
  const grades = dist('职级分布', structure.职级分类),
    sequence = dist('业务序列', structure.业务序列内职级)
  const learning = core.learning?.[0] ?? {},
    both = Number(learning.两者),
    trained = Number(learning.培训),
    projects = Number(learning.项目)
  const training = c('月度参加培训人数', hour.recent, '月份 培训人数', 'bar', 3)
  const performance = rows(cap.有明确年度的考核登记)
  const assessment = c(
    '年度考核分布 · 人',
    performance.filter((v) => Number(v.年度) >= 2023),
    '年度 登记等级 人数',
    'table',
    3,
  )
  const practice = f(
    '专业与实践',
    { 持有资格: x.qualified, 参加培训: learning.培训, 参与项目: learning.项目, 两者都有: learning.两者 },
    3,
  )
  const summary = core.summary?.[0] ?? {}
  const party = dist('党群结构 · 党员含预备', structure.党群分类)
  const gender = dist('性别分布', structure.性别)
  const sectors = c('职能板块', core.sector ?? [], '分类 人数', 'bar')
  const families = c(
    '业务序列人数与占比',
    (core.family ?? []).map((r) => ({
      ...r,
      占比: count ? ((Number(r.人数) * 100) / count).toFixed(1) + '%' : null,
    })),
    '分类 人数 占比',
  )
  const orgs = f(
    '组织与人员',
    {
      单位: summary.单位数,
      部门: summary.部门数,
      登记党支部: core.branches?.length,
      当前抽调: summary.当前抽调,
      党员含预备: summary.党员含预备,
      党员占比:
        count && summary.党员含预备 != null ? ((Number(summary.党员含预备) * 100) / count).toFixed(1) + '%' : null,
    },
    1,
  )
  const plans = c('未来安排 · 当年仅计快照后', core.future ?? [], '年度 事项 人数')
  const changes = c('近五年人员变化 · 当前在册回溯', core.changes ?? [], '年度 事项 人数 次数')
  const chain = c('分管与部门负责人', core.chain ?? [], '单位 部门 分管 总监 副总监 工作组 人数')
  const talent = c('部门人才结构 · 年限为平均年数', d.teamsByRole ?? [], '部门 专业 学历 职级 人数 司龄 现部门年限')
  const tasks = c('成员参与项目 · 按参与人数取前十二项', core.projects ?? [], '项目 进度 参与人数 分工 截至')
  const deptYears = dist('现部门任职年限', x.board?.service)
  const away = f(
    '年度出勤与差旅',
    {
      已完成差旅: x.trips,
      人均休假天: x.leave,
      休假合计天: core.year?.[0]?.休假,
      已休人数: core.year?.[0]?.已休人数,
      完整周人均小时: x.hours,
      平均下班: x.end,
    },
    4,
  )
  const structureNote =
    '当前在册 ' +
    count +
    ' 人。' +
    (ranking.length ? '下级范围中，' + ranking[0].组织 + '有 ' + ranking[0].人数 + ' 人。' : '人员按登记岗位分层。')
  const staffing =
    '至次年末计划轮岗 ' +
    show(rotation) +
    ' 人，未来三年预计退休 ' +
    show(x.retire) +
    ' 人，重合 ' +
    show(flow.轮岗与预计退休交集 as number) +
    ' 人。'
  const ability =
    '年内 ' +
    show(learning.两者) +
    ' 人既有培训又有项目记录。' +
    (hr ? '可按培训日期选取后续任务样本。' : '参与经历不能证明已能独立承担任务。')
  const continuity = hr ? '可以按离岗时间先后安排接手人跟岗。' : '可以优先安排即将离岗人员的工作交接。'
  const teamsNote = '按当前单位与部门组合统计，历史工时追溯当前人员。'
  const people = '在岗 ' + show(x.status.在岗) + ' 人，出差、休假和未打卡分别统计。抽调与当日状态可重叠。'
  const gradeTable = c('部门详情', teams, '部门 人数 正副职 在岗 平均年龄 硕博 十年以上 培训 项目 上年考核')
  const coverage = (n: unknown, total: unknown) =>
    typeof n === 'number' && typeof total === 'number' && total > 0 ? ((n * 100) / total).toFixed(1) + '%' : '—'
  const tree = c('部门与个人网络', [], '组织', 'tree')
  const upcoming =
    d.plans?.filter((r) =>
      [r.计划轮岗, r.预计退休].some((v) => v && String(v) > x.date && String(v) <= '2027-01-19'),
    ) ?? []
  const attention = upcoming.length ? '跟进' : Number(flow.轮岗与预计退休交集) > 0 ? '关注' : '知悉'
  switch (tab) {
    case 0:
      return {
        title: org + '人员与当前工作安排',
        metrics: { 在册人数: count, ...x.status, 当前抽调: summary.当前抽调, 党员含预备: summary.党员含预备 },
        lead: attention,
        note: people + (hr ? staffing : hour.insight),
        action: continuity,
        sections: [
          s('人员规模与构成', structureNote + ' 每人只计一种当日状态，抽调另计。', scale, age, status),
          s(
            '人才与工作投入',
            ability,
            practice,
            c(
              '有效工时 · 近六个完整月（小时）',
              hour.recent.filter((r) => String(r.月份) < x.date.slice(0, 7)).slice(-6),
              '月份 工时',
              'bar',
              4,
            ),
            away,
          ),
          s(
            '人员背景与任职',
            '党群结构与性别按当前在册口径展示，公司工龄和现部门任职年限分别计算。',
            party,
            gender,
            education,
            service,
            deptYears,
            orgs,
          ),
          ...(full
            ? [
                s(
                  '组织与人员变化',
                  staffing,
                  members,
                  annual.length
                    ? c('近五年新入职人数', annual.slice(-5), '年度 新增', 'bar', 2)
                    : f('当年新增', { 本年入职且当前在册: x.hired }, 2),
                  plan,
                  changes,
                  plans,
                ),
                s(
                  '人员背景',
                  '支部按集团登记列示，未提供人员与支部隶属关系。',
                  sectors,
                  ...(core.branches ? [c('党支部名录', core.branches, '登记支部')] : []),
                ),
                s('专业与职级', '按原专业名称分组，职级单独统计。', majors, grades, sequence, families),
                s('履职与发展', continuity, assessment, training, retirement),
                s('近期投入', hour.insight, hour.current.cards[1], hour.current.cards[2], away),
                s('部门观察', teamsNote + ' 项目按成员参与统计，尚无部门牵头标识。', gradeTable, tasks),
              ]
            : []),
        ],
      }
    case 1:
      return {
        title: org + '组织网络与岗位分布',
        metrics: {
          在册: count,
          下级组织: x.path.length === 2 ? null : ranking.length,
          当日在岗: x.status.在岗,
          现岗不足三年: structure.现岗不足三年人数 as number,
          平均年龄: x.age,
        },
        lead: '知悉',
        note:
          structureNote +
          (hr ? '正副职取当前部门登记关系，工作组按直属上级划分。' : '先看部门分布，再点选人员查看任职背景。'),
        action: hr ? '可以按所在部门和工作组安排协作。' : '跨部门协作可由牵头部门指定负责人。',
        sections: [
          s(
            '组织网络',
            '按单位和部门识别同名组织。点选人员可打开个人画像。',
            tree,
            ...(x.path.length === 2 ? [chain] : []),
          ),
          s('人员分布', structureNote, scale, members),
          ...(full
            ? [
                s(
                  '分管范围与部门组织网络',
                  '分管和直属关系独立登记，空白表示未提供。直属人员单列。',
                  c('部门与负责人', teams, '部门 人数 正副职 在岗'),
                  ...(x.path.length === 2 ? [] : [chain]),
                  sectors,
                  c(
                    '直属工作组人数分布',
                    (d.reports ?? [])
                      .filter((r) => r.直属上级 && r.工作组)
                      .map((r) => ({ 范围: [r.单位, r.部门, r.工作组].filter(Boolean).join(' / '), 人数: r.人数 }))
                      .sort((a, b) => Number(b.人数) - Number(a.人数)),
                    '范围 人数',
                  ),
                  c('工作组及汇报关系', d.reports ?? [], '单位 部门 工作组 直属上级 人数'),
                ),
                s(
                  '管理人数与规模变化',
                  '年度按当年登记的单位列示，月度按当前人员回看。缺少可比历史时仅列月度覆盖。',
                  ...(annual.length
                    ? [
                        c(
                          '五年末人数与入职 · 历史单位',
                          (x.board?.annual ?? []).map((r) => ({
                            年度: r.year,
                            单位: r.label,
                            人数: r.size,
                            新增: r.hires,
                          })),
                          '年度 单位 人数 新增',
                        ),
                      ]
                    : []),
                  c('近三年月度记录覆盖', hour.months, '月份 人数', 'line'),
                  c('部门负责人对比 · 人数较多的七个部门', teams.slice(0, 7), '部门 人数 正副职'),
                ),
                s(
                  '岗位与资历',
                  '司龄和现岗位起点不同。',
                  dist('岗位人数', structure.岗位人数前十),
                  talent,
                  grades,
                  age,
                  service,
                  retirement,
                ),
              ]
            : []),
        ],
      }
    case 2:
      return {
        title: '人员构成与岗位交接',
        metrics: {
          在册: count,
          当日在岗: x.status.在岗,
          年内晋升: x.promotions,
          计划轮岗: rotation,
          预计退休: x.retire,
        },
        lead: attention,
        note:
          staffing +
          (upcoming.length ? '未来一个月有 ' + upcoming.length + ' 组岗位安排。' : '') +
          (hr || !Number(flow.轮岗与预计退休交集) ? continuity : '两类有重合，安排交接时按人去重。'),
        action: continuity,
        sections: [
          s(
            '人员结构',
            '当前在册 ' + count + ' 人，硕士及以上 ' + show(x.masters) + ' 人。',
            age,
            service,
            education,
            party,
            gender,
            deptYears,
          ),
          s(
            '人员变化',
            people,
            status,
            f('岗位异动', {
              新入职: x.hired,
              当前抽调: summary.当前抽调,
              有证提拔中层: flow.年内提拔中层有证人数 as number,
              年内轮岗人数: x.transfers,
              轮岗次数: flow.年内轮岗事件数 as number,
              晋升人数: x.promotions,
              转任人数: flow.年内转任人数 as number,
            }),
            retirement,
          ),
          ...(full
            ? [
                s(
                  '各部门状态与岗位层次',
                  teamsNote,
                  c('部门人员状态', teams, '部门 在岗 出差 休假 未打卡'),
                  grades,
                  sequence,
                ),
                s(
                  '人员背景',
                  '当前视图合并党群其他类别，民族未登记含其他。海外背景缺少统一分类。仅作构成统计。',
                  sectors,
                  families,
                  dist('民族', structure.民族分类),
                ),
                s(
                  '专业与地域',
                  '中层按人员类别的中层登记统计，负责人按正副职关系另列。',
                  c('中层登记年龄段', core.management ?? [], '年龄段 人数', 'bar'),
                  majors,
                  dist('出生地登记', x.board?.origin),
                  c('部门负责人年龄分布', core.leaders ?? [], '年龄段 人数', 'bar'),
                ),
                s(
                  '部门间的差异',
                  teamsNote,
                  c(
                    '各部门年龄范围 · 当前均龄 ' + show(x.age) + ' 岁',
                    teams,
                    '部门 最小年龄 平均年龄 最大年龄 硕博 人数',
                  ),
                  c(
                    '公司工龄构成',
                    teams.map((v) => ({ ...v, 不足十年: Number(v.人数) - Number(v.十年以上) })),
                    '部门 不足十年 十年以上',
                  ),
                ),
                s(
                  '岗位变化与下一次交接',
                  staffing,
                  changes,
                  c('历年岗位变动', d.moves ?? [], '年度 事项 次数'),
                  plans,
                  plan,
                  c(
                    '人员变动与交接',
                    (d.plans ?? [])
                      .flatMap((r) =>
                        ['计划轮岗', '预计退休'].flatMap((k) =>
                          r[k] && String(r[k]) > x.date
                            ? [{ 日期: r[k], 事项: k, 岗位: r.岗位, 人数: r.人数 }]
                            : [],
                        ),
                      )
                      .sort((a, b) => String(a.日期).localeCompare(String(b.日期))),
                    '日期 事项 岗位 人数',
                  ),
                  c('交接时间', d.plans ?? [], '岗位 计划轮岗 预计退休 人数'),
                ),
                s('部门人才结构', continuity + ' 晋升资格需另核适用岗位和政策。', gradeTable, talent),
              ]
            : []),
        ],
      }
    case 3:
      return {
        title: '培训、资格与业务实践',
        metrics: {
          资格人数: x.qualified,
          测评人数: x.reviews,
          本年培训: learning.培训,
          本年项目: learning.项目,
          两者都有: learning.两者,
        },
        lead: '知悉',
        note: ability,
        action: hr ? '可以结合近期项目安排学员练习。' : '可以按同类任务经历分工。',
        sections: [
          s(
            '专业基础与实践机会',
            ability + ' 成员参与的项目不能直接视为部门牵头。',
            tasks,
            f('专业技能登记', { 有记录人数: summary.技能人数, 技能条数: summary.技能条数 }),
            c('资格登记', rows(cap.资格类别), '类型 人数 记录数'),
            training,
            f('最近完整月参与情况', { 培训人数: hour.last.培训人数, 项目人数: hour.last.项目人数 }),
          ),
          s(
            '培训之后与团队表现',
            '仅统计培训之后 90 天内、截至快照日已开始的项目，未满观察期的人员仍可能新增。',
            f('9 月培训后进入新项目', core.follow?.[0] ?? {}),
            assessment,
          ),
          ...(full
            ? [
                s(
                  '培训与项目参与',
                  ability,
                  c('近三年每月参与人数', hour.months, '月份 培训人数 项目人数', 'line'),
                  f('本年参与情况', {
                    两者都有: both,
                    仅培训: trained - both,
                    仅项目: projects - both,
                    两者均无: count - trained - projects + both,
                  }),
                ),
                s(
                  '学习覆盖与工作实践',
                  teamsNote,
                  c('年内课程', d.popular ?? [], '课程 人数'),
                  c(
                    '部门培训与项目覆盖',
                    teams.map((r) => ({
                      ...r,
                      培训覆盖率: coverage(r.培训, r.人数),
                      项目参与率: coverage(r.项目, r.人数),
                    })),
                    '部门 人数 培训覆盖率 项目参与率',
                  ),
                  c('部门参与情况', teams, '部门 人数 培训 项目'),
                ),
                s(
                  '年度表现',
                  '仅统计当前在册且有对应年度记录者。',
                  c('历年考核人数', performance, '年度 登记等级 人数'),
                  c('测评与资格', rows(cap.测评登记), '类型 起始年 人数 记录数'),
                ),
                s(
                  '部门能力与考核',
                  '上年考核为有等级记录人数。评审和采用日期分列。',
                  gradeTable,
                  c('专业技能结构', core.skills ?? [], '类别 技能 等级 人数 条数'),
                  c('项目评审及采用', core.projects ?? [], '项目 分工 评审 采用'),
                ),
              ]
            : []),
        ],
      }
    default: {
      const away = d.away ?? [],
        daily: Row[] = []
      for (let day = 7; day <= 19; day++) {
        const 日期 = '2026-12-' + String(day).padStart(2, '0')
        const n = (kind: string) =>
          away
            .filter((r) => r.事项 === kind && String(r.开始) <= 日期 && String(r.结束) >= 日期)
            .reduce((a, b) => a + Number(b.人数), 0)
        if (away.length) daily.push({ 日期, 出差: n('出差'), 请假: n('请假'), 合计: n('出差') + n('请假') })
      }
      return {
        title: hour.text,
        metrics: hour.metrics,
        lead: '知悉',
        note: hour.insight,
        action: hr ? '现场值守可按请假和差旅时间安排替班。' : '对照部门日均与任务积压后再决定是否支援。',
        sections: [
          hour.current,
          s('同级组织与部门工时比较', '完整周、月度和日班分开查看。仅有一个完整周，不据此判定工作负荷。', tree),
          s(
            '新增工时与人员分布',
            hour.insight,
            c('总量变化拆解 · 约计小时', hour.bridge, '来源 小时', 'bar'),
            c('上月饱和度分布 · %', core.bands ?? [], '区间 人数', 'bar'),
            awayCard(),
          ),
          ...(full
            ? [
                hour.trend,
                hour.annual,
                s(
                  '年度累计与月度变化',
                  '120% 仅为观察分组，未结束月份单列。',
                  c(
                    '月度工时与标准差额 · 小时',
                    hour.complete
                      .slice(-6)
                      .map((r) => ({
                        月份: r.月份,
                        差额:
                          typeof r.工时 === 'number' && Number(r.工作日) > 0
                            ? Math.round((r.工时 - Number(r.标准)) * 100) / 100
                            : null,
                      })),
                    '月份 差额',
                    'bar',
                  ),
                  c('近三年明细', hour.months, '月份 人数 工作日 工时 日均 项目 学习 观察组'),
                ),
                s('部门比较', teamsNote, c('11 月部门工作投入', teams, '部门 人数 月工时 日均')),
                s(
                  '休假与差旅',
                  '扩展日程已含审批记录。请假按日、差旅按行程。',
                  hour.away,
                  awayCard(),
                  c('按月假别', d.absence ?? [], '月份 假别 天数 来源'),
                ),
                s(
                  '哪些日期更需要安排现场接手',
                  '差旅仍属于工作。按行程与假单计算人次，非缺勤人数。',
                  c('12 月 7 至 19 日', daily, '日期 出差 请假', 'bar'),
                  c(
                    '现场衔接人次较多的日期',
                    [...daily].sort((a, b) => Number(b.合计) - Number(a.合计)).slice(0, 5),
                    '日期 出差 请假 合计',
                  ),
                ),
                s(
                  '年度出勤与差旅',
                  '按当前成员回溯，12 月截至快照日。人次可跨项目重复。',
                  c('月度工作与假勤', hour.months, '月份 工作日 年假 休假 出差次数 项目人次'),
                  awayCard(),
                  c('部门出勤对比', teams, '部门 人数 差旅次数 休假天数'),
                ),
                s(
                  '部门投入分布',
                  teamsNote + ' 平均下班按 12 月 7 至 19 日有效打卡，时刻不代表绩效。',
                  c('平均下班较晚的部门 · 前三', (d.closing ?? []).slice(0, 3), '单位 部门 平均下班 有效记录 人数'),
                  c('全部部门下班对比', d.closing ?? [], '单位 部门 平均下班 有效记录 人数'),
                  c(
                    '部门详情',
                    [...teams].sort((a, b) => Number(b.日均) - Number(a.日均)),
                    '部门 月工时 日均 在岗 出差 休假',
                  ),
                ),
              ]
            : []),
        ],
      }
      function awayCard() {
        return f('出勤与假勤', {
          出差次数: x.trips,
          人均休假天: x.leave,
          休假合计天: core.year?.[0]?.休假,
          已休人数: core.year?.[0]?.已休人数,
          平均周工时: x.hours,
          平均下班: x.end,
        })
      }
    }
  }
}
