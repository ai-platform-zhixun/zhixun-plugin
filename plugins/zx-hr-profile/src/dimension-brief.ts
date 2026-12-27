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
    const fields = history.map((r) => r.业务类别[0])
    const mixed = fields.length === 2 && String(current?.部门).includes('商品')
    return hr
      ? brief(
          name + '过去做价格监测，近两项研究都围绕不同地区的价格差异展开。',
          (past ? '此前从事' + past + '。' : '此前参与过' + monitoring.项目 + '。') +
            '最近两项研究分别是' +
            research[1].项目 +
            '和' +
            research[0].项目 +
            '。',
          '下一份调研报告可以由' + name + '主笔，重点看能否独立解释价格变化对业务的影响。',
        )
      : brief(
          mixed
            ? name + '的经历横跨' + fields.join('、') + '和商品研究三个领域。'
            : name + '既做过价格监测，也参与过地区间的价格比较研究。',
          (mixed
            ? '在' +
              fields[0] +
              '岗位累计约' +
              Math.round(history[0].约年!) +
              '年，在' +
              fields[1] +
              '岗位约' +
              Math.round(history[1].约年!) +
              '年。'
            : '早期参与过' + monitoring.项目 + '。') + '近期参与了区域价差调研和统计方法研究。',
          mixed && fields.includes('法律事务')
            ? '涉及价格异常和交易规则的专题，可以考虑由' + name + '负责市场分析，和法律部门一起提出处理意见。'
            : '下次出现地区间价格走势分化时，可以请' + name + '分析原因。',
        )
  }
  if (tab === 0 || tab === 1) {
    if (tenure && Number(b.司龄整月) >= 60 && Number(b.现岗整月) < 24)
      return hr
        ? brief(name + '在公司资历较长，现岗位经验还在积累。', tenure + (b.登记岗位 ? '现任' + b.登记岗位 + '。' : ''))
        : brief(
            name + '在公司工作已满' + Math.floor(Number(b.司龄整月) / 12) + '年，现岗位任职还不到两年。',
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
      String(research[1].起始) >= String(current.开始) &&
      /调研/.test(String(research[1].项目)) &&
      /方法/.test(String(research[0].项目))
    )
      return hr
        ? brief(
            name + '转岗后从参与价差调研，逐步深入到研究价差该怎么算。',
            '早期参与过' + monitoring.项目 + '，转岗后先后参与了' + research[1].项目 + '和' + research[0].项目 + '。',
          )
        : brief(
            name + '从监测价格变化转向研究价差成因，过去的分析经验与现岗衔接紧密。',
            '过去参与过' +
              monitoring.项目 +
              '，' +
              String(current.开始).slice(0, 4) +
              '年转岗后，又参与了两项价差研究。',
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
    const mastered = new Set((x.facts?.skills ?? []).filter((r) => r.等级 === '掌握').map((r) => r.技能))
    if (method && mastered.has('样本质量评估')) {
      const writing = mastered.has('研究报告撰写')
      if (hr && writing)
        return brief(
          name + '有数据分析和报告写作基础，下一步可重点培养独立研判行情的能力。',
          '样本质量评估和研究报告撰写两项技能均达到“掌握”，也参与过' + method.项目 + '。',
          '下一份报告可以请' + name + '先写出自己的判断，再说明哪些数据支持这一判断，哪些情况可能改变结论。',
        )
      return brief(
        name + '的专业优势在价格数据分析，尤其是判断各地报价能否直接比较。',
        '样本质量评估已达到“掌握”，并参与过' + method.项目 + '。',
        hr
          ? '可以让' + name + '用同一组报价说明，剔除异常数据前后，研究结论有什么变化。'
          : '两地报价差距突然扩大时，可以请' + name + '分析是行情变了，还是报价样本变了。',
      )
    }
    if (quality && method)
      return brief(
        name + '接触过价差统计，也学过怎样判断报价是否有代表性。',
        '参与过' + method.项目 + '，并完成了样本质量评估培训。',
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
    const grades = byDate(
      (x.facts?.annual ?? []).filter((r) => r.年度 && r.等级 && Number(r.年度) < Number(x.date.slice(0, 4))),
      '年度',
    )
    const [latest, previous] = grades
    if (latest?.等级 === '优秀' && previous?.等级 === '良好' && Number(latest.年度) === Number(previous.年度) + 1) {
      let streak = 1
      while (
        grades[streak + 1]?.等级 === previous.等级 &&
        Number(grades[streak + 1].年度) === Number(previous.年度) - streak
      )
        streak++
      const improved = streak > 1 ? '连续' + streak + '年考核为良好后，' : ''
      const years = streak > 1 ? grades[streak].年度 + '年至' + previous.年度 + '年' : previous.年度 + '年'
      const scores =
        typeof latest.分数 === 'number' && typeof previous.分数 === 'number'
          ? '考核分数从' +
            previous.年度 +
            '年的' +
            previous.分数 +
            '分升至' +
            latest.年度 +
            '年的' +
            latest.分数 +
            '分。'
          : ''
      const currentTasks = done.filter((r) => String(r.完成日).startsWith(x.date.slice(0, 4)))
      const own = currentTasks.find((r) => r.角色 === '经办人'),
        coord = currentTasks.find((r) => r.角色 === '协调人')
      if (hr && own && coord)
        return brief(
          name + '已有经办和协调经验，具备向项目负责人发展的基础。',
          name + '经办了“' + own.任务名称 + '”，并协调完成了“' + coord.任务名称 + '”。',
          '下一次同类任务可以由' + name + '安排分工、把握进度，并对最终成果负责。',
        )
      return brief(
        name + improved + latest.年度 + '年' + (streak > 1 ? '获评优秀。' : '考核从良好升为优秀。'),
        scores || years + '考核为良好，' + latest.年度 + '年为优秀。',
      )
    }
    const handled = done.find((r) => r.角色 === '经办人')
    const organized = done.find((r) => r.角色 === '协调人')
    if (handled && organized) {
      const evidence = '他经办了“' + handled.任务名称 + '”，也协调完成了“' + organized.任务名称 + '”。'
      if (/报价.*分析/.test(String(handled.任务名称)) && /样本.*整理/.test(String(organized.任务名称)))
        return hr
          ? brief(
              name + '既有独立经办经历，也有组织协调经历。',
              evidence,
              '下次做报价分析，可以让他给同事分配资料整理工作，再把各人的发现写成一份结论。',
            )
          : brief(name + '完成的工作既涉及报价分析，也涉及组织整理研究资料。', evidence)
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
    // Match dates and headcounts before comparing the two monthly distributions.
    const [earlier, later] = (x.months ?? [])
      .filter((r) => typeof r.月份 === 'string' && /^\d{4}-\d{2}$/.test(r.月份) && r.月份 < x.date.slice(0, 7))
      .slice(-2)
      .map((r) => {
        const month = x.facts?.months?.find((m) => m.月份 === r.月份 && m.人数 === r.记录人数)
        if (
          !month ||
          typeof month.人数 !== 'number' ||
          month.人数 <= 0 ||
          typeof month.达标组 !== 'number' ||
          month.达标组 < 0 ||
          month.达标组 > month.人数
        )
          return
        return { count: month.达标组, share: Math.round((1000 * month.达标组) / month.人数) / 10 }
      })
    if (hr && earlier && later && later.count > earlier.count && later.share > earlier.share)
      return brief(
        '日均工作至少8小时24分的员工从' + earlier.count + '人增加到' + later.count + '人。',
        span +
          '人均每天的工时' +
          change(c.日均变化约分钟, '分钟') +
          '，达到这一时长的员工占比从' +
          earlier.share +
          '%升至' +
          later.share +
          '%。',
      )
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
  const dayEffect = (days * Number(prev.工时)) / Number(prev.工作日)
  if (hr && total > 0 && typeof last.项目 === 'number' && typeof prev.项目 === 'number' && last.项目 < prev.项目)
    return brief(
      name + span + '总工时增加，花在项目上的时间反而少了。',
      '总工时增加约' + total + '小时，项目用时减少了' + Math.round((prev.项目 - last.项目) * 10) / 10 + '小时。',
    )
  if (!hr && days > 0 && dayEffect > total / 2 && total >= dayEffect)
    return brief(
      name + span + '工时增加，主要因为多上了' + days + '天班。',
      '总工时多了' + total + '小时，其中约' + Math.round(dayEffect * 10) / 10 + '小时来自工作日增加。' + daily + '。',
    )
  return brief(name + span + dayText + '，' + daily + '。', '总工时' + change(total, '小时') + '。' + project)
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
            '有' + both + '人同时列入轮岗和预计退休名单，交接时间可能比较紧。',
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
            x.count >= future.人数 && x.count / future.人数 >= 2
              ? '明年平均每' + Math.round(x.count / future.人数) + '名在册员工中，约有1人计划轮岗。'
              : '明年有' + future.人数 + '人计划轮岗。',
            '目前在册' + x.count + '人，其中' + future.人数 + '人计划在' + next + '年轮岗。',
            '同一部门有多人轮岗时，可以先让接手人跟完一次完整的业务流程，再安排下一批。',
          )
        : brief(
            '今年余下时间计划轮岗' + (rotate - future.人数) + '人，明年计划轮岗' + future.人数 + '人。',
            x.count > 0
              ? '明年计划轮岗人数占当前在册人数的' + Math.round((future.人数 * 1000) / x.count) / 10 + '%。'
              : '到明年底共有' + rotate + '人计划轮岗。',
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
    const families = (facts.family ?? [])
      .filter((r) => r.分类 && Number(r.人数) > 0)
      .sort((a, b) => Number(b.人数) - Number(a.人数))
    if (hr && families.length >= 2 && x.count > 0) {
      const [first, second] = families
      const n = Number(first.人数) + Number(second.人数)
      if (n <= x.count)
        return brief(
          first.分类 +
            '和' +
            second.分类 +
            '是人数最多的两类岗位，合计占' +
            Math.round((n * 1000) / x.count) / 10 +
            '%。',
          first.分类 + '有' + first.人数 + '人，' + second.分类 + '有' + second.人数 + '人。',
        )
    }
    const units = (x.path.length === 0 ? x.units : x.path.length === 1 ? x.depts : [])
      .filter((r) => r.label && r.count > 0)
      .sort((a, b) => b.count - a.count)
    const [a, b] = units
    if (a && b && x.count >= a.count + b.count) {
      const share = Math.round(((a.count + b.count) * 1000) / x.count) / 10
      return hr
        ? brief(
            '人数最多的两个' + (x.path.length ? '部门' : '单位') + '合计占' + share + '%。',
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
        '9月参训的员工中，已有' + Math.round((follow.新项目 * 100) / follow.九月培训) + '%在培训后参加了新项目。',
        '9月共有' +
          follow.九月培训 +
          '人参训，已有' +
          follow.新项目 +
          '人在培训后90天内参与新项目。' +
          (Number(follow.已满观察期) < follow.九月培训 ? '部分人参训还不到90天。' : ''),
        follow.新项目 ? '可以从已参加新项目的学员中选出实际用过所学方法的人，带着项目成果给下一期学员示范。' : '',
      )
    if (
      !hr &&
      typeof learning?.两者 === 'number' &&
      learning.两者 >= x.count * 0.95 &&
      x.count > 0 &&
      learning.两者 <= x.count
    )
      return brief(
        '几乎人人都有培训和项目经历，仅凭这两项很难选出项目负责人。',
        '在册' + x.count + '人中，今年有' + learning.两者 + '人既参加过培训，也做过项目。',
        '选负责人时，建议优先考虑在同类项目中带过团队、对最终成果负责的人。',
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
