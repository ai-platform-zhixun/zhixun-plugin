import totals from './personnel-rollup.json' with { type: 'json' }

// The desktop and the offline tag reader share this read-only projection.
// Only aggregate rows and the seven fictional shifts are exported by the generator.
export { totals }
export const groupMonth=totals.group.at(-1)!
export const techMonth=totals.team.at(-1)!
export const before=totals.team.at(-2)!
export const commerce=totals.units.商务运营公司
const headcount=totals.roster.values
export const net=groupMonth.staff-headcount[0]
export const netTag='年内净增'+net+'人'
export const netMonth=groupMonth.staff-headcount[10]
export const entrants=totals.roster.added.reduce((a,b)=>a+b,0)
export const exits=totals.roster.left.reduce((a,b)=>a+b,0)
export const flow='年内入职 '+entrants+' 人，离开集团 '+exits+' 人，净增 '+net+' 人。'
export const latestFlow='近三个月净增 '+(groupMonth.staff-headcount[8])+' 人，其中 11 月净增 '+netMonth+' 人。'
export const serialChange=totals.roster.added.slice(-3).map((v,i)=>v-totals.roster.left[9+i]).join('、')
export const professional=totals.workforce.promotions-totals.promoted
export const ageShare=(100*totals.workforce.young/totals.workforce.staff).toFixed(1)
export const currentStaff=groupMonth.staff.toLocaleString('zh-CN')
export const firstStaff=headcount[0].toLocaleString('zh-CN')
export const groupLoadTag=groupMonth.sustained+'人持续高负荷'
export const teamLoadTag=techMonth.sustained+'人持续高负荷'
export const gap=(techMonth.rate-groupMonth.rate).toFixed(1)
export const rank=1+Object.values(totals.departments).filter(v=>v>techMonth.rate).length
export const groupLoad='集团 '+groupMonth.busy+' 人本月高负荷，'+groupMonth.sustained+
  ' 人连续三个月日均工时达到 8.5 小时。'
export const priority='商务运营公司有 '+commerce.sustained+' 人持续高负荷，其中 '+commerce.delayed+' 人已两次推迟年假。'
export const loadRule='每月有效工作日不少于 10 天且日均有效工时达到 8.5 小时。连续人数只统计 9、10、11 月均达标的员工，含在 11 月人数内。'
export const teamLoad='本月高负荷 '+techMonth.busy+' 人，其中 '+techMonth.sustained+' 人已连续 3 个月。'
export const middle=techMonth.staff-techMonth.busy-techMonth.low
const num=(x:number)=>x.toLocaleString('zh-CN',{maximumFractionDigits:2})
export const workChange='有效工时增加 '+num(techMonth.hours-before.hours)+' 小时，有效人日增加 '+(techMonth.days-before.days)+'。'
export const allocation='项目工时从 '+num(before.project)+' 小时降至 '+num(techMonth.project)+' 小时，减少 '+num(before.project-techMonth.project)+' 小时。'
export const techCompare='饱和度 '+techMonth.rate.toFixed(1)+'%，比集团高 '+gap+' 个百分点，在 6 个同类部门中排第 '+rank+'。'
export const staffHours=(name:string)=>totals.shifts[name as keyof typeof totals.shifts].map(row=>({
  ...row,rate:Number((row.hours*100/(row.days*7)).toFixed(1))
}))
export function unitMonth(name:string) {
  const key=name==='物业管理公司'?'物业公司':name==='行政服务公司本级'?'行政服务公司':name
  return totals.units[key as keyof typeof totals.units]
}
