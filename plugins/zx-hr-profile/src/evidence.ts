import {
  fieldsOfStudy,
  credentialFields,
  career,
  coverage,
  learning,
  projectFacts,
  annualGrades,
  monthFacts,
} from './reading.ts'
import { taskFacts } from './reading.ts'
import { story } from './employeeStory.ts'
import { clock, sheet, peers, type Data } from './analysis.ts'
import { catalog, type Key } from './studio.ts'
import { workload, type Member } from './portrait.ts'

const number = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : null)
// Never serialize a source row, free-text label, name, employer or an employee identifier.
export function evidence(x: Data, id: Key, roster?: Member[]) {
  const p = x.person
  const grid = () => sheet(x, id)[0].rows
  const grouped = (named = false) =>
    grid().map(([k, v], i) => [
      named &&
      typeof k === 'string' &&
      /^(在岗|出差|休假|抽调|未打卡|未登记|本科|硕士|博士|专科|其他|本年新入职|年内已轮岗|年内晋升|年内转任|未来至 2027 年底|累计至 2026 年底|累计至 2027 年底|计划日期缺失|[0-9岁年及以上下至不足以下~—–+<>≤≥-]{1,16})$/.test(
        k,
      )
        ? k
        : '分组' + (i + 1),
      number(v),
    ])
  const daily = () =>
    x.days.map((d) => [
      /^2026-12-\d\d$/.test(d.date) ? d.date : null,
      number(d.n),
      number(d.hours),
      d.start == null ? null : clock(d.start),
      d.end == null ? null : clock(d.end),
    ])
  const facts = () => {
    switch (id) {
      case 'rotation':
      case 'retirement':
        return {
          分组人数: grouped(true),
          未来三年预计退休人数: number(x.retire),
          轮岗范围: '快照次日至次年末，不含日期缺失人员',
          至次年末未来计划轮岗人数: number(x.org?.[1]?.快照次日至次年末计划轮岗人数),
          上述两类交集人数: number(x.org?.[1]?.轮岗与预计退休交集),
        }
      case 'tenure':
        return {
          司龄人数: grouped(true),
          现岗不足三年人数: number(x.org?.[0]?.现岗不足三年人数),
          司龄满五年且现岗不足三年人数: number(x.org?.[0]?.司龄满五年且现岗不足三年),
        }
      case 'moves':
      case 'ages':
        return { 分组人数: grouped(true) }
      case 'education':
        return { 学历人数: grouped(true), 硕士及以上人数: number(x.masters) }
      case 'posts':
      case 'majors':
        return { 匿名前十人数: grouped() }
      case 'mix':
        return { 分类人数: grouped() }
      case 'status':
        return { 状态人数: grouped(true), 当前抽调人数: number(x.org?.[1].当前抽调人数) }
      case 'coverage':
      case 'reviews':
        return coverage(x)
      case 'outputs':
        return {
          任务登记条数: number(x.org?.[2].任务登记条数),
          任务登记人数: number(x.org?.[2].任务登记人数),
          关联签报份数: number(x.org?.[2].关联签报份数),
          研究文稿份数: number(x.org?.[2].关联研究文稿份数),
        }
      case 'compare':
        return x.path.length === 2
          ? { 本部门周人均小时: number(x.hours), 同级数据: '未授权跨部门取数' }
          : {
              工作日工时热图按行_周一至周五日班人均小时: peers(x)
                .filter((g) => g.count && g.weekdays?.some((v) => v != null && Number.isFinite(v)))
                .map((g) => g.weekdays.slice(0, 5).map(number)),
              同序组织_当日在岗人数_当日在岗率百分比_年内出差次数_年内人均出差次数_年内人均休假天: peers(x).map(
                (g) => [
                  number(g.present),
                  g.count && Number.isFinite(g.present) ? Number(((100 * g.present) / g.count).toFixed(2)) : null,
                  number(g.trips),
                  g.count && Number.isFinite(g.trips) ? Number((g.trips / g.count).toFixed(2)) : null,
                  number(g.leave),
                ],
              ),
              下级组织按画布顺序_人数_有效人周_人均小时: peers(x).map((g) => [
                number(g.count),
                number(g.weeks),
                number(g.hours),
              ]),
            }
      case 'travel':
        return {
          年内出差次: number(x.trips),
          人均休假天: number(x.leave),
          年内休假总天数: number(x.facts?.year?.[0]?.休假),
        }
      case 'weekly':
      case 'hours':
      case 'start':
      case 'end':
      case 'duty': {
        const w = roster ? workload(roster) : null
        return {
          ...(['weekly', 'duty'].includes(id)
            ? {
                当前范围近三个完整月按有记录人员统计: monthFacts(x),
                年内出差次数: number(x.facts?.year?.[0]?.出差),
                年内休假总天数: number(x.facts?.year?.[0]?.休假),
              }
            : {}),
          ...(p
            ? { 本人完整周小时: number(p.工作投入.完整周合计小时) }
            : { 有效人周: number(x.weeks), 周人均小时: number(x.hours) }),
          ...(w
            ? {
                中位小时: w.median,
                高于中位人数: w.high.length,
                低于中位人数: w.low.length,
                最高小时: number(w.valid[0]?.hours),
                最低小时: number(w.valid.at(-1)?.hours),
              }
            : {}),
          ...(id === 'weekly' ? {} : { 日期_人数_人均小时_上班时刻_下班时刻: daily() }),
        }
      }
      case 'identity':
      case 'service':
        return {
          ...career(x),
          司龄整年: typeof p?.基本信息.司龄整月 === 'number' ? Math.floor(p.基本信息.司龄整月 / 12) : undefined,
          司龄月: number(p?.基本信息.司龄整月),
          现部门月: number(x.facts?.position?.[0]?.现部门月数),
          现岗月: number(p?.基本信息.现岗整月),
          现职级月: number(p?.基本信息.现职级整月),
        }
      case 'experience':
      case 'history':
      case 'changes':
        return {
          ...career(x),
          ...projectFacts(x),
          司龄整年: typeof p?.基本信息.司龄整月 === 'number' ? Math.floor(p.基本信息.司龄整月 / 12) : undefined,
          主职起始年_最近五段: story(x)
            .roles.slice(0, 5)
            .map((r) =>
              typeof r.开始 === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.开始) ? Number(r.开始.slice(0, 4)) : null,
            ),
          主职岗位数: number(p?.关键历练.内部主任职不同岗位名称数),
          晋升事件数: number(p?.关键历练.晋升事件数),
          轮岗事件数: number(p?.关键历练.轮岗事件数),
          外派条数: number(p?.关键历练.外派履历条数),
        }
      case 'cert':
        return {
          ...learning(x),
          登记技能种类: x.facts?.skills ? new Set(x.facts.skills.map((r) => r.技能)).size : undefined,
          资格涉及方向: credentialFields(x),
          资格登记条数: number(p?.能力素质.资格登记条数),
        }
      case 'assessment':
        return {
          ...learning(x),
          已登记评价分项数: x.facts?.evaluation ? new Set(x.facts.evaluation.map((r) => r.分项)).size : undefined,
          测评分项记录数: story(x).tests.length,
        }
      case 'school':
        return { 可见条目数: grid().length, 教育背景: fieldsOfStudy(x) }
      case 'grades':
        return { 近年登记: annualGrades(story(x).annual), 有考核记录的年度数: story(x).annual.length }
      case 'rewards':
        return { 有日期且未撤销奖励条数: story(x).awards.length }
      case 'results':
        return {
          ...projectFacts(x),
          ...taskFacts(x),
          独立材料统计_无法归属项目或认定主笔: {
            签报份数: number(p?.成就信息.关联签报份数),
            研究文稿份数: number(p?.成就信息.关联研究文稿份数),
          },
        }
      case 'trip':
        return { 年内出差次: number(p?.工作投入.年内已完成出差次数), 休假天: number(p?.工作投入.休假天数) }
    }
  }
  return { 指标: catalog[id].title, 口径: catalog[id].basis, 数据: facts() }
}
