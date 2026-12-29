import { gradeSignal } from './employee-cards.ts'
export const performanceGrades=['优秀','良好','合格','待改进']
type Cohort={count:number;grades:number[]|null}
export type PerformanceReference={
  year:number;team?:Cohort;company?:Cohort
  review?:{year:number;date:string;potential:string;note:string}|null
}
const bands=['低','中','高']
const scheme='年度考核V1'
const numbers=['零','一','两','三']
function cohort(group?:Cohort){
  if(!group||group.count<5||group.grades?.length!==4||
    group.grades.some(n=>!Number.isSafeInteger(n)||n<0)||group.grades.reduce((a,b)=>a+b,0)!==group.count)return
  return {count:group.count,grades:group.grades}
}

export function performanceReview(rows:Record<string,string>[],asOf:string,start?:string,ref?:PerformanceReference|null){
  const published=rows.filter(r=>r.结果&&/^\d{4}$/.test(r.年度)&&
    (!asOf||(+r.年度<Number(asOf.slice(0,4))&&(!r.发布日||r.发布日<=asOf))))
  const years=[...new Set(published.map(r=>r.年度))].sort().reverse()
  const year=ref?.year??Number(years[0]||Number(asOf.slice(0,4))-1)
  const annual=years.map(y=>{
    const same=published.filter(r=>r.年度===y)
    const unique=same.every(r=>r.口径===same[0].口径&&r.结果===same[0].结果)
    const result=unique?same[0].结果:'未定级'
    const period=!start?'未分岗位':y+'-12-31'<start?'原岗':y+'-01-01'<start?'跨岗年度':'现岗'
    return {year:y,result,period,standard:same[0].口径,date:same.map(r=>r.发布日).sort().at(-1),
      level:performanceGrades.indexOf(result)}
  })
  const series=Array.from({length:3},(_,i)=>annual.find(a=>Number(a.year)===year-i))
  const current=series[0]
  const valid=current&&current.level>=0?current:undefined
  const run:typeof annual=[]
  for(const a of series){
    if(!a||a.level<0||!a.standard||a.standard!==valid?.standard)break
    run.push(a)
  }
  const stop=run.findIndex(a=>a.level!==0)
  const streak=stop<0?run.length:stop
  const measured=series.filter(a=>a&&a.level>=0)
  const excellent=measured.filter(a=>a?.level===0).length
  const trendTag=gradeSignal(run.map(a=>a.level))
  const tag=!valid?current?.result==='未参评'?'本期未参评':'暂无本期等级':
    streak===3?'持续高绩效':streak===2?'连续两年优秀':
    trendTag==='绩效起伏'?trendTag:
    run.length===3&&run.every(r=>r.level<=1)?'连续三年良好及以上':
    run.length>=2&&run.every(r=>r.level===valid.level)?'连续'+numbers[run.length]+'年'+valid.result:
    run.length>=2&&run[1].level>valid.level?'绩效回升':
    run.length>=2&&run[1].level<valid.level?'绩效回落':year+' 年'+valid.result
  const recent=run.slice(0,streak>=2?streak:tag.startsWith('连续')||tag==='绩效起伏'?run.length:2)
  const trend=!valid?year+' 年'+(current?.result==='未参评'?'未参评':'暂无正式绩效等级'):
    tag==='绩效起伏'?recent.at(-1)!.year+' 至 '+year+' 年依次为'+recent.slice().reverse().map(a=>a.result).join('、'):
    streak>=2?recent.map(a=>a.year).reverse().join('、')+' 年连续优秀':
    tag.startsWith('连续')?recent.at(-1)!.year+' 至 '+year+' 年'+tag:
    recent.length>=2?year+' 年由上年的'+recent[1].result+(valid.level<recent[1].level?'升至':'降至')+valid.result:
    year+' 年绩效为'+valid.result
  const history=recent.length?recent:valid?[valid]:[]
  const period=!valid?'。':history.every(a=>a.period==='原岗')?'，'+(history.length>1?'均为':'为')+'原岗成绩。':
    history.some(a=>a.period==='跨岗年度')?'，其中包含跨岗年度。':
    history.some(a=>a.period==='原岗')?'，期间有岗位变动。':'。'
  const summary=trend+period
  const review=ref?.review
  const grid=valid?.standard===scheme&&valid.date&&review&&review.year===year&&review.date>=valid.date&&review.date<=asOf&&
    bands.includes(review.potential)?{performance:valid.level===0?'高':valid.level===3?'低':'中',
    potential:review.potential,note:review.note,date:review.date}:undefined
  const missing=!valid?'缺少同年度正式绩效，暂不定位。':valid.standard!==scheme?'考核标准不同，暂不定位。':
    '暂无同年度独立潜力盘点，暂不定位。'
  const priorAdvice=streak>=2?'过往表现稳定，可作为专业骨干培养的参考。现岗还没有完整年度结果。':
    tag==='绩效回落'?'回落发生在转岗前，不能据此判断现岗适应情况。':
    tag==='绩效回升'?'回升发生在转岗前，可在现岗首个完整考核年度观察能否保持。':
    '转岗后尚无完整年度结果，选拔时应分开看原岗表现与现岗适应情况。'
  const advice=!valid?'本轮盘点可先看专业经历和技能，保留首次正式考核后的复议机会。':
    valid.period==='原岗'?priorAdvice:
    valid.period==='跨岗年度'?'跨岗当年的等级覆盖两段任职，建议结合下一完整年度判断现岗表现。':
    streak===3?'可纳入专业骨干培养范围，扩大职责前还需了解本人意愿。':
    tag==='绩效回落'?'人才盘点时宜先区分职责变化和能力差距，避免因单年回落调整长期培养方向。':
    tag==='绩效回升'?'已出现改善，可在下一年度关注能否稳定保持。':
    measured.length===1?'目前仅有一年结果，尚不足以判断持续性。':
    '建议结合岗位要求和本人发展意愿讨论下一步培养方向。'
  return {annual,series,year,tag,streak,summary,excellent,count:measured.length,grid,missing,advice,
    team:cohort(ref?.team),company:cohort(ref?.company)}
}
