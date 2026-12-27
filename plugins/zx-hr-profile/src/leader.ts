import type { Data } from './analysis'
import { employeeWorkPosition, organizationPosition } from './insight-profile.ts'
import { shortUnit } from './insight-generation.ts'
import { eligibleDays, shortPersonalMonth, utilization } from './insight-workload.ts'

const valid = (v:unknown):v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const index = (s:string) => +s.slice(0,4)*12 + +s.slice(5)
export const amount = (n:number) => n.toLocaleString('zh-CN',{maximumFractionDigits:2})
export const sign = (v:number) => v > 0 ? '+' : v < 0 ? '−' : ''
export type CompareRow = {label:string;rate:number;benchmark?:number;path?:number[];detail:string}

// Do not turn a sparse series into a continuous trend or infer a formal working-hours standard.
export function leaderView(x:Data) {
  if (x.tags?.length || shortPersonalMonth(x)) return
  const person=!!x.person
  const eligible=(x.facts?.months??[]).flatMap(row=>{
    const {月份:key,工作日:days,工时:hours}=row
    if (typeof key!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)||key>=x.date.slice(0,7)||
        !eligibleDays(days,person)||!valid(hours)) return []
    return [{key,days,hours,daily:hours/days,rate:utilization(hours,days),data:row}]
  }).sort((a,b)=>b.key.localeCompare(a.key))
  const now=eligible[0]
  if (!now) return
  const sequence=eligible.slice(0,6)
  const gap=sequence.findIndex((r,i)=>index(now.key)-index(r.key)!==i)
  const series=sequence.slice(0,gap<0?sequence.length:gap)
  const prev=series[1]
  const minutes=prev? Math.round((now.daily-prev.daily)*60):undefined
  const growth=prev?.hours>0?(now.hours/prev.hours-1)*100:undefined
  const staff=person?employeeWorkPosition(x):undefined
  const baseline=staff?.latest.month===now.key?staff.latest.ref:undefined
  const org=person?undefined:organizationPosition(x,now.key)
  const unit=x.units?.[x.path[0]]?.label
  const branches:CompareRow[]=[]
  if(org&&x.path.length<2){
    const child=x.path.length===1
    const matches=child?(x.facts?.insightOrgBenchmarks??[]).flatMap(row=>{
      if(row.月份!==now.key||row.单位!==unit||row.层级!=='部门'||!row.部门||
         !valid(row.在册人数)||row.在册人数<10||!valid(row.工时人数)||row.工时人数<row.在册人数*.8||
         !valid(row.工作日)||!row.工作日||!valid(row.工时))return []
      return [{unit,dept:String(row.部门),work:utilization(row.工时,row.工作日),workCount:row.工时人数}]
    }):org.units
    for(const r of matches){
      const label=child?r.dept:r.unit
      if(!label||!valid(r.work))continue
      const list=child?x.depts:x.units
      const k=list.findIndex(item=>item.label===label)
      const path=k<0||list.filter(item=>item.label===label).length!==1?undefined:child?[x.path[0],k]:[k]
      branches.push({label:child?label:shortUnit(label),rate:r.work,detail:label+' · '+r.workCount+' 人有工时记录',path})
    }
  }
  const byScope=branches.length>1
  const reference=byScope?now.rate:person?baseline?.median:prev?.rate
  const refLabel=byScope?(x.path.length?'本单位':'集团'):person?'当月部门中位数':'上一完整月'
  const rows:CompareRow[]=byScope?branches.sort((a,b)=>b.rate-a.rate):series.map(s=>({
    label:s.key.replace('-',' 年 ')+' 月',rate:s.rate,benchmark:staff?.months.find(m=>m.month===s.key)?.ref?.median,detail:amount(s.hours)+' 小时 / '+amount(s.days)+' 人日',
  }))
  const month=Number(now.key.slice(-2))+' 月'
  const headline=minutes===undefined?month+'日均工时 '+now.daily.toFixed(2)+' 小时':
    person?month+'日均工时'+(!minutes?'与上月基本持平':'较上月'+(minutes>0?'增加 ':'减少 ')+Math.abs(minutes)+' 分钟'):
    (growth===undefined?month:month+'总工时'+(Math.abs(growth)<0.005?'基本持平':(growth>0?'增加 ':'减少 ')+Math.abs(growth).toFixed(2)+'%'))+
    '，日均'+(!minutes?'基本持平':(minutes>0?'多 ':'少 ')+Math.abs(minutes)+' 分钟')
  const hint=prev?(person?
    (valid(now.data.项目)&&valid(prev.data.项目)&&now.data.项目!==prev.data.项目?
     '项目投入从 '+amount(prev.data.项目)+' 小时变为 '+amount(now.data.项目)+' 小时。':
     '日均工时从 '+prev.daily.toFixed(2)+' 小时变为 '+now.daily.toFixed(2)+' 小时。'):
    '累计工作日由 '+amount(prev.days)+(prev.days>now.days?' 降至 ':prev.days===now.days?' 变为 ':' 增至 ')+amount(now.days)+' 人日。'):
    '缺少连续可比的上月记录，暂不判断增减。'
  return {now,prev,person,minutes,growth,series,reference,rows,refLabel,byScope,baseline,headline,hint,month}
}
