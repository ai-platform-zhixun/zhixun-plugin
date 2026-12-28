import type { Data } from './analysis'
import type { Reading } from './executive-reading'
import { leaderView, sign } from './leader.ts'
import { groupMonth, techMonth, totals } from './personnel-rollup.ts'
import { delivery, fmt, plain, work } from './reading-basis.ts'
import { units } from './reading-examples.ts'
import { axes } from './review360.ts'
import { assignmentProgress, hasCoverage } from './scope-insights.ts'

type Summary = {
  title: string
  label: string
  value: string
  unit?: string
  change?: string
  detail: string
  tab: number
  basis: string[]
  series?: number[]
  scores?: number[]
  progress?: { total: number; done: number; late?: number }
  warning?: boolean
  projects?: boolean
}

// The original scenario specifies the November total only. October is a
// presentation fixture for these two scenarios, never a fallback for a live scope.
const octoberAccepted = { group: 30, dept: 3 }
const rounded = (n: number) => Number(n.toFixed(1))
export function monthChange(series: number[], unit: string) {
  if (series.length < 2) return ''
  const difference = rounded(rounded(series.at(-1)!) - rounded(series.at(-2)!))
  return difference ? '较上月 ' + sign(difference) + Math.abs(difference) + ' ' + unit : '与上月持平'
}
function comparison(series: number[], month: number, unit: string) {
  return series.slice(-2).map((n,i,values)=>{
    const m = (month + i - values.length + 12) % 12 + 1
    return m+' 月 '+fmt(rounded(n))+unit
  }).join(' → ')
}

function workload(x: Data, r: Reading, id?: string): Summary {
  const live = id ? undefined : leaderView(x)
  const fixed = id === 'group' ? totals.group : id === 'dept' ? totals.team : undefined
  const series = fixed ? fixed.slice(-6).map(v=>v.rate) : id ? work(id).map(v=>v.rate) :
    (live?.series ?? []).map(v=>rounded(v.rate)).reverse()
  const month = id ? 11 : Number(live?.now.key.slice(-2))
  const title = x.person ? '工作投入' : '运行情况'
  const tab = x.person ? 5 : 4
  const value = series.at(-1)
  const current = id === 'group' ? groupMonth : id === 'dept' ? techMonth : undefined
  const detail = current ? current.sustained + ' 人连续三个月高负荷' :
    live?.now ? '日均工时 '+live.now.daily.toFixed(2)+' 小时' :
    r.lead.find(p=>p.index===tab-1)?.title ?? '查看工时与出勤记录'
  return {
    title, tab, series, label: value == null ? '工时饱和度' : month+' 月工时饱和度',
    value: value == null ? '暂无记录' : value.toFixed(1), unit: value == null ? '' : '%',
    change: monthChange(series, '个百分点'), detail, warning: !!current?.sustained,
    basis: series.length ? ['工时饱和度　'+comparison(series, month, '%'), detail] : [detail],
  }
}

function organization(x: Data, r: Reading, id?: string): Summary[] {
  const key = id === 'group' || id === 'dept' ? id : undefined
  const staff = (key === 'group' ? totals.roster.values : key === 'dept' ? totals.department.values : []).slice(-6)
  const attention = key === 'group' ? '物业公司 3 个岗位待明确接替人' :
    key === 'dept' ? '一线新增 3 人，灾备交接待验证' :
      r.coverage?.panels[1]?.find(t=>t.meaning==='关注')?.label ?? r.coverage?.measures[1]?.[1]?.join(' ') ??
        r.lead.find(p=>p.index===1)?.title ?? '查看人员配置'
  const people: Summary = {
    title:'人员队伍', tab:2, label:'在册人数', value:fmt(x.count), unit:'人', detail:attention, series:staff,
    change:monthChange(staff,'人'),basis:staff.length ? ['在册人数　'+comparison(staff,11,' 人'),attention] : [attention],
  }
  const label = x.units?.[x.path[0]]?.label
  const unit = x.path.length === 1 && hasCoverage(x) ? units.find(u=>u.name===(
    label==='物业公司' ? '物业管理公司' : label==='行政服务公司' ? '行政服务公司本级' : label)) : undefined
  const track = x.facts?.directoryWork
  const progress = track?.length ? assignmentProgress(track) : undefined
  const plan = key ? delivery[key] : unit ? {total:unit.total,done:unit.done} : undefined
  let priorities: Summary
  if (plan) {
    const series = key ? [octoberAccepted[key],plan.done] : []
    const issue = key==='group' ? '灾备演练、产区调研' : key==='dept' ? '灾备演练改至 12 月 6 日' :
      unit!.total===unit!.done ? '牵头工作均已验收' : '还有 '+(unit!.total-unit!.done)+' 项待验收'
    priorities = {
      title:'重点工作',tab:3,label:'已验收 / 全年计划',value:String(plan.done),unit:'/ '+plan.total+' 项',
      progress:plan,change:monthChange(series,'项'),detail:issue,warning:!!key,projects:!!key,
      basis:key ? ['累计验收　'+comparison(series,11,' 项')+'（10 月为演示补值）',issue] : unit!.text,
    }
  } else if (progress) {
    const done = progress.people.length - progress.pending.length
    priorities = {
      title:'重点工作',tab:3,label:'已交付或成果获采用',value:String(done),unit:'/ '+progress.people.length+' 人',
      progress:{done,total:progress.people.length},detail:progress.pending.length ? progress.pending.length+' 人的分工待跟进' : '本期分工均已完成',
      basis:[plain(progress.summary),progress.detail].filter(Boolean),warning:!!progress.pending.length,
    }
  } else {
    const tasks = x.org?.[2]?.本年有任务登记人数
    priorities = {
      title:'重点工作',tab:3,label:'本年有任务登记',value:typeof tasks==='number' ? tasks+' 人' : '待核对',
      detail:r.lead.find(p=>p.index===2)?.title ?? '查看任务与成果',basis:[plain(r.dimensions[2].summary)],
    }
  }
  return [people,priorities,workload(x,r,id)]
}

function employee(x: Data, r: Reading, id?: string): Summary[] {
  const v = r.review
  const skill = r.dimensions[2]
  const strength = v ? axes[v.high]+' '+v.scores[v.high]+' 分' : skill.tags[0] ?? '查看能力依据'
  const skills: Summary = {
    title:'能力表现',tab:3,scores:v?.scores,label:v ? '360 评价 · '+v.count+' 人参与' : '能力素质',
    value:v ? String(v.overall) : r.coverage?.measures[2]?.[0]?.[1] ?? '查看记录',unit:v ? '分' : '',
    detail:strength, basis:v ? [v.strength,v.contrast] : [plain(skill.summary)],
  }
  const result = r.lead.find(p=>p.index===3)
  const annual = r.employee?.performance
  const metrics = r.coverage?.measures[3]
  const fact = (name:string)=>metrics?.find(([k])=>k===name)?.[1]
  const score = annual && 'score' in annual && !fact('进展') ? annual.score : undefined
  const output: Summary = score != null && annual ? {
    title:'近期成果',tab:4,label:annual.rows.at(-1)?.[0]+'度考核',value:fmt(score),unit:'分',
    change:annual.change === 0 ? '与上年持平' : /^[+−-]/.test(annual.cue) ? '较上年 '+annual.cue : undefined,
    detail:annual.tag,basis:[plain(annual.summary),plain(result?.text ?? r.dimensions[3].summary)],
  } : {
    title:'近期成果',tab:4,label:fact('近期事项') ?? result?.title ?? '近期分工',
    value:fact('进展') || result?.cue || '查看记录', change:r.coverage?.measures[1]?.find(([k])=>k==='近期分工')?.[1],
    detail:annual?.tag ?? r.dimensions[3].tags[0] ?? '查看个人贡献',
    basis:[plain(result?.text ?? r.dimensions[3].summary)],
  }
  return [skills,output,workload(x,r,id)]
}

export function decisionCards(x: Data, r: Reading, id?: string) {
  return x.person ? employee(x,r,id) : organization(x,r,id)
}
