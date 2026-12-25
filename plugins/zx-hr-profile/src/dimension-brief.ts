import type { Data } from './analysis'
import type { Row } from './layered-cache'
import { rows } from './layered-model.ts'
import { career, hoursComparison } from './reading.ts'

type Brief = { title: string; analysis: string; advice: string }
function brief(title: string, analysis: string, advice = ''): Brief {
  return { title, analysis, advice }
}
export function suitableReading({ title, analysis, advice }: Brief) {
  return !/核对|核实|复核|查证|待确认|请确认|进一步确认|请检查|查验/.test(title + analysis + advice)
}

function byDate(items: Row[], key: string) {
  return items.slice().sort((a, b) => String(b[key] ?? '').localeCompare(String(a[key] ?? '')))
}
function duration(months: number) {
  return (
    (months >= 12 ? Math.floor(months / 12) + '年' : '') +
    (months % 12 ? (months % 12) + '个月' : months ? '' : '不到一个月')
  )
}
function employee(x: Data, tab: number, hr: boolean) {
  const p = x.person!
  const b = p.基本信息 ?? {}
  const name = String(b.姓名 || '这位员工')
  const jobs = byDate(
    rows(p.关键历练?.任职详情).filter((r) => r.任职类型 === '主要任职' && r.部门),
    '开始',
  )
  const [current, ...prior] = jobs
  const departments = [...new Set(prior.map((r) => r.部门).filter((d) => d && d !== current?.部门))].reverse()
  const projects = byDate(
    rows(p.成就信息?.项目经历).filter((r) => r.项目 && r.起始 && String(r.起始) <= x.date),
    '起始',
  )
  const research = projects.filter((r) => r.角色 === '研究分析' && /价差/.test(String(r.项目)))
  const monitoring = projects.find(
    (r) => r.角色 === '监测分析' && /价差/.test(String(r.项目)) && String(r.起始) < String(research[0]?.起始 ?? ''),
  )
  const courses = byDate(
    (x.facts?.courses ?? []).filter((r) => r.主题 && r.日期 && String(r.日期) <= x.date),
    '日期',
  )
  const tenure =
    typeof b.司龄整月 === 'number' && typeof b.现岗整月 === 'number' && b.司龄整月 >= b.现岗整月 && b.现岗整月 >= 0
      ? '入职' + duration(b.司龄整月) + '，在现岗位工作了' + duration(b.现岗整月) + '。'
      : ''
  const transition =
    current && departments.length
      ? '在' +
        departments.slice(-2).join('、') +
        '工作过，' +
        (current.开始 ? String(current.开始).slice(0, 4) + '年' : '') +
        '转入' +
        current.部门 +
        '。'
      : ''
  const transfer =
    !!monitoring &&
    /价格|价差/.test(String(monitoring.项目)) &&
    research.length >= 2 &&
    research.some((r) => /区域/.test(String(r.项目))) &&
    research.some((r) => /统计方法/.test(String(r.项目)))
  const history = career(x)
    .分部门累计.filter(
      (r) => r.约年 && r.约年 >= 1 && r.业务类别.length && !String(current?.部门).includes(r.业务类别[0]),
    )
    .slice(0, 2)
  const past = history.map((r) => r.业务类别[0] + '约' + Math.round(r.约年!) + '年').join('、')
  if (tab === 0 && transfer) {
    return hr
      ? brief(
          name + '的工作已从监测价差变化转向研究价差怎么算。',
          '早期参与过' + monitoring.项目 + '，最近参与了' + research[0].项目 + '。',
          '下一份研究简报可以让他独立写初稿，重点讲清价格变化对业务有什么影响。',
        )
      : brief(
          name + '做过市场监测，也参与过商品研究，可以帮忙分析各地价格为什么不同。',
          '他先后参与过' + monitoring.项目 + '、' + research[1].项目 + '和' + research[0].项目 + '。',
          '下次汇报区域行情时，可以让他讲清哪些差异来自市场，哪些与报价方式有关。',
        )
  }
  if (tab === 0 || tab === 1) {
    if (tenure && Number(b.司龄整月) >= 60 && Number(b.现岗整月) < 24)
      return hr
        ? brief(
            name + '已有多年公司经验，培养重点可以放在现岗位的专业工作上。',
            tenure + (b.登记岗位 ? '现任' + b.登记岗位 + '。' : ''),
          )
        : brief(
            name + '入职已有' + Math.floor(Number(b.司龄整月) / 12) + '年，在现岗位还不到两年。',
            (b.登记岗位 ? '现任' + b.登记岗位 + '，' : '') + '到岗' + duration(Number(b.现岗整月)) + '。',
          )
    return brief(
      name + (b.登记岗位 ? '现任' + b.登记岗位 : '的任职情况') + '。',
      (hr ? tenure || transition : transition || tenure) || '目前没有更早的任职时间记录。',
    )
  }
  if (tab === 2) {
    if (
      transfer &&
      transition &&
      current.开始 &&
      String(monitoring.起始) < String(current.开始) &&
      String(research[0].起始) >= String(current.开始)
    )
      return hr
        ? brief(
            name + '转岗后开始研究价差的计算方法，可以接着练习解释不同算法的影响。',
            '转岗前参与过' + monitoring.项目 + '，转岗后参与了' + research[0].项目 + '。',
            '可以让他选一组报价，分别用新旧方法算一遍，讲清两种结果为什么不同。',
          )
        : brief(
            name + '转到' + current.部门 + '后，过去做价格监测的经验仍有用武之地。',
            (history.length === 2 ? '此前做过' + past + '。' : transition) +
              '转岗后参与了' +
              research[1].项目 +
              '和' +
              research[0].项目 +
              '。',
          )
    if (transition)
      return brief(
        name + '已从' + prior.find((r) => r.部门 !== current.部门)?.部门 + '转到' + current.部门 + '。',
        transition,
        hr ? '可以请他用一件前后两个部门都经手的工作，讲清新岗位需要多做哪一步。' : '',
      )
    return brief(
      name + '的主要经历' + (current ? '在' + current.部门 : '尚不完整') + '。',
      tenure || '目前没有可比较的两段任职经历。',
    )
  }
  if (tab === 3) {
    const quality = courses.find((r) => r.主题 === '样本质量评估')
    const method = research.find((r) => String(r.项目).includes('统计方法'))
    if (hr && quality && method && courses.some((r) => r.主题 === '研究报告撰写'))
      return brief(
        name + '可以从挑选报价，进一步练习把选取理由写进报告。',
        '他学过样本质量评估和研究报告撰写，也参与过' + method.项目 + '。',
        '下次交报告时，可以请他用一段话说明，去掉几条异常报价后，结论有没有变化。',
      )
    if (quality && method)
      return hr
        ? brief(
            name + '下一步可以练习独立判断哪些报价能放在一起比。',
            '他学过样本质量评估，也参与过' + method.项目 + '。',
            '可以给他一组不同地区的报价，让他挑出不能直接比较的几条，逐条讲清原因。',
          )
        : brief(
            '比较各地价格前，可以让' + name + '先挑出能放在一起比的报价。',
            '他参与过' + method.项目 + '，也学过怎样判断样本质量。',
          )
    const skill = x.facts?.skills?.find((r) => r.技能 && r.等级)
    if (skill)
      return brief(
        name + '在' + (skill.类别 || skill.技能) + '方面有专业积累。',
        skill.技能 + '的登记等级为“' + skill.等级 + '”。',
        hr ? '可以请他用最近的业务案例演示一次' + skill.技能 + '，把关键步骤讲给同事听。' : '',
      )
    if (courses.length)
      return brief(
        name + '最近学习了' + courses[0].主题 + '。',
        '最近一次培训是' + courses[0].日期 + '的' + (courses[0].课程 || courses[0].主题) + '。',
      )
    return brief('现有经历还不足以判断' + name + '能独立承担哪项工作。', '目前没有具体的专业技能或培训记录。')
  }
  if (tab === 4) {
    const done = byDate(
      rows(p.成就信息?.任务登记).filter(
        (r) => r.任务名称 && r.状态 === '已完成' && r.完成日 && String(r.完成日) <= x.date,
      ),
      '完成日',
    )
    const handled = done.find((r) => r.角色 === '经办人')
    const organized = done.find((r) => r.角色 === '协调人')
    if (handled && organized) {
      const evidence = '他经办了“' + handled.任务名称 + '”，也协调完成了“' + organized.任务名称 + '”。'
      if (/报价.*分析/.test(String(handled.任务名称)) && /样本.*整理/.test(String(organized.任务名称)))
        return hr
          ? brief(
              name + '已有经办和协调经验，下一步可以练习带人完成一项分析。',
              evidence,
              '下次做报价分析，可以让他给同事分配资料整理工作，再把各人的发现写成一份结论。',
            )
          : brief(name + '既做过报价分析，也协调过资料整理，可以试着牵头一份行情简报。', evidence)
      return brief(
        name + '既亲自经办过任务，也做过协调工作。',
        evidence,
        hr ? '可以请他把最近一次协调中最难解决的问题和处理办法讲给新同事听。' : '',
      )
    }
    if (done.length)
      return brief(
        name + '最近完成的任务是“' + done[0].任务名称 + '”。',
        '完成时间为' + done[0].完成日 + (done[0].角色 ? '，担任' + done[0].角色 : '') + '。',
      )
    const grade = byDate(
      (x.facts?.annual ?? []).filter((r) => r.年度 && r.等级),
      '年度',
    )
    if (grade.length)
      return brief(
        name + '最近一次年度考核为“' + grade[0].等级 + '”。',
        grade[0].年度 +
          '年评为“' +
          grade[0].等级 +
          '”' +
          (grade[1] ? '，' + grade[1].年度 + '年为“' + grade[1].等级 + '”' : '') +
          '。',
      )
    return brief('目前还看不出' + name + '具体完成了哪些成果。', '本页没有已完成的个人任务或年度考核记录。')
  }
  return worktime(x, hr, name)
}
function change(n: number, unit: string) {
  return n === 0 ? '没有变化' : (n > 0 ? '多了' : '少了') + Math.abs(n) + unit
}
function worktime(x: Data, hr: boolean, name?: string) {
  const unavailable = brief('暂时看不出每个工作日的工时变化。', '还没有连续两个完整月的有效工时和工作日记录。')
  if (!name) {
    const c = hoursComparison(x)
    if (!c) return unavailable
    const span = c.本月 + '月比' + c.上月 + '月'
    const daily = '人均每天的工时' + change(c.日均变化约分钟, '分钟')
    const total = c.总变化约万小时 ?? c.总小时变化约
    const totalText = '总工时' + change(total, c.总变化约万小时 ? '万小时' : '小时')
    if ((c.工作日占变化约百分比 ?? 0) > 50 && c.人均工作日变化约天) {
      const days = '平均每人' + change(c.人均工作日变化约天, '个工作日')
      return hr
        ? brief(
            span + days + '，' + daily + '。',
            totalText + '，其中约' + c.工作日占变化约百分比 + '%来自工作日的变化。',
          )
        : brief(
            span + totalText + '，主要是因为工作日' + (total > 0 ? '多' : '少') + '了。',
            days + '，人均每天工作时间从' + c.上月每天约 + '变为' + c.本月每天约 + '。',
          )
    }
    return brief(
      span + (hr ? daily : totalText) + '。',
      (hr ? totalText : daily) + '，平均每人的工作日' + change(c.人均工作日变化约天, '天') + '。',
    )
  }
  const [last, prev] = byDate(
    (x.facts?.months ?? []).filter((r) => r.月份 && String(r.月份) < x.date.slice(0, 7)),
    '月份',
  )
  const index = (r: Row) => Number(String(r.月份).slice(0, 4)) * 12 + Number(String(r.月份).slice(5))
  if (
    !prev ||
    index(last) - index(prev) !== 1 ||
    ![prev, last].every((r) => Number(r.工作日) > 0 && typeof r.工时 === 'number' && r.工时 >= 0)
  )
    return unavailable
  const span = Number(String(last.月份).slice(5)) + '月比' + Number(String(prev.月份).slice(5)) + '月'
  const days = Number(last.工作日) - Number(prev.工作日)
  const total = Math.round((Number(last.工时) - Number(prev.工时)) * 10) / 10
  const delta = Math.round(60 * (Number(last.工时) / Number(last.工作日) - Number(prev.工时) / Number(prev.工作日)))
  const dayText = days ? (days > 0 ? '多上了' : '少上了') + Math.abs(days) + '天班' : '工作日一样多'
  const daily =
    '平均每天' + (delta === 0 ? '工作时长没有变化' : (delta > 0 ? '多工作了' : '少工作了') + Math.abs(delta) + '分钟')
  const project =
    typeof last.项目 === 'number' && typeof prev.项目 === 'number'
      ? '项目用时从' + prev.项目 + '小时变为' + last.项目 + '小时。'
      : ''
  return hr
    ? brief(
        name + span + daily + '。',
        '工作日从' + prev.工作日 + '天变为' + last.工作日 + '天，总工时' + change(total, '小时') + '。',
      )
    : brief(name + span + dayText + '，' + daily + '。', '总工时' + change(total, '小时') + '。' + project)
}

function organization(x: Data, tab: number, hr: boolean) {
  const facts = x.facts ?? {}
  const plans = x.org?.[1] ?? {}
  const both = plans.轮岗与预计退休交集,
    rotate = plans.快照次日至次年末计划轮岗人数
  const next = Number(x.date.slice(0, 4)) + 1
  if (tab === 0 || tab === 2) {
    const overlap = typeof both === 'number' && both > 0
    if (tab === 0 && overlap && typeof rotate === 'number' && x.retire != null)
      return hr
        ? brief(
            '有' + both + '人计划轮岗，同时预计在未来三年退休。',
            '截至' + next + '年底计划轮岗' + rotate + '人，未来三年预计退休' + x.retire + '人。',
            '可以优先给这' + both + '人安排接手人，在轮岗前留出一段共同工作的时间。',
          )
        : brief(
            '轮岗和预计退休名单里有' + both + '人重合，交接可以一起安排。',
            '到' + next + '年底计划轮岗' + rotate + '人，未来三年预计退休' + x.retire + '人。',
            '建议在这' + both + '人轮岗前，先定下现有工作交给谁，避免同一项工作短期内反复转手。',
          )
    const future = facts.future?.find((r) => Number(r.年度) === next && r.事项 === '计划轮岗')
    if (
      typeof rotate === 'number' &&
      typeof future?.人数 === 'number' &&
      future.人数 > rotate / 2 &&
      future.人数 <= rotate
    ) {
      return hr
        ? brief(
            '轮岗主要集中在' + next + '年，可以分批安排接岗人员跟岗。',
            '到' + next + '年底计划轮岗的' + rotate + '人中，有' + future.人数 + '人安排在' + next + '年。',
            '同一部门有多人轮岗时，可以先让接手人跟完一次完整的业务流程，再安排下一批。',
          )
        : brief(
            '接下来计划轮岗的人员，主要集中在' + next + '年。',
            '从现在到' + next + '年底，计划轮岗' + rotate + '人，其中' + future.人数 + '人在' + next + '年轮岗。',
            '如果同一项业务有多人轮岗，建议错开离岗时间，给每批人留一位熟手。',
          )
    }
    if (typeof rotate === 'number' && x.retire != null)
      return brief(
        '到' + next + '年底，计划轮岗' + rotate + '人。',
        '未来三年预计退休' + x.retire + '人。' + (overlap ? '其中' + both + '人也在轮岗计划里。' : ''),
      )
    return brief('目前在册' + x.count + '人。', '暂时没有完整的轮岗和退休计划。')
  }
  if (tab === 1) {
    const units = (x.path.length === 0 ? x.units : x.path.length === 1 ? x.depts : [])
      .filter((r) => r.label && r.count > 0)
      .sort((a, b) => b.count - a.count)
    const [a, b] = units
    if (a && b && x.count >= a.count + b.count) {
      const share = Math.round(((a.count + b.count) * 1000) / x.count) / 10
      return hr
        ? brief(
            '按人数安排培训名额，前两个' + (x.path.length ? '部门' : '单位') + '合计约占' + share + '%。',
            a.label + '有' + a.count + '人，' + b.label + '有' + b.count + '人，相差' + (a.count - b.count) + '人。',
          )
        : brief(
            '人数最多的两个' + (x.path.length ? '部门' : '单位') + '合计占在册人数的' + share + '%。',
            a.label + '有' + a.count + '人，' + b.label + '有' + b.count + '人。',
          )
    }
    const team = facts.chain?.filter((r) => r.部门 && Number(r.人数) > 0)
    return brief(
      '当前范围在册' + x.count + '人。',
      team?.length === 1 && typeof team[0].工作组 === 'number'
        ? team[0].部门 + '下设' + team[0].工作组 + '个工作组。'
        : '当前范围没有可比较的下级单位。',
    )
  }
  if (tab === 3) {
    const learning = facts.learning?.[0],
      follow = facts.follow?.[0]
    if (hr && typeof follow?.九月培训 === 'number' && follow.九月培训 > 0 && typeof follow.新项目 === 'number')
      return brief(
        '9月参训后，已有' + follow.新项目 + '人参加了新项目。',
        '9月共有' +
          follow.九月培训 +
          '人参训，统计的是每人培训后90天内开始的项目。' +
          (Number(follow.已满观察期) < follow.九月培训 ? '部分人参训还不到90天。' : ''),
        follow.新项目 ? '可以请项目负责人挑一个学员做过的例子，在下次培训时讲清哪一步用上了所学。' : '',
      )
    if (typeof learning?.两者 === 'number' && x.count > 0) {
      return brief(
        '今年有' + Math.round((learning.两者 * 1000) / x.count) / 10 + '%的员工既参加过培训，也做过项目。',
        '在册' + x.count + '人中，' + learning.两者 + '人有这两类经历。',
        learning.两者 ? '新项目选人时，可以先看谁在同类项目里做过这项工作，再定具体分工。' : '',
      )
    }
    return brief('现有记录还看不出培训后的实践情况。', '目前没有同时覆盖培训和项目经历的人数统计。')
  }
  return worktime(x, hr)
}

// Local editorial copy uses only the visible scope's snapshot. It is never saved as model output.
export function dimensionBrief(x: Data, tab: number, hr: boolean): Brief {
  const report = x.person ? employee(x, tab, hr) : organization(x, tab, hr)
  return suitableReading(report) ? report : brief('当前记录不足以形成具体判断。', '已有工作记录列在下方。')
}
