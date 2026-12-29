export const topicOrder=[0,1,2,5,6,3,4,7] as const
export const skillTitle=(name:string)=>name==='缺陷复验'?'缺陷回归测试':name
type Rank={count:number;position:number;tied?:boolean}
export type CardFacts={
  load?:Rank|null;traits?:Rank|null;checkout?:string;days?:number;vacation?:number
  report?:{overall:number;aptitude:number[];values:number[];detail?:unknown}
  engagement?:{leader:number;peer:number;score:number;rank:Rank|null}
}
export function comparison(r?:Rank|null){
  if(!r||!Number.isInteger(r.count)||r.count<5||!Number.isInteger(r.position)||r.position<1||r.position>r.count)return null
  return (r.tied?'并列':'')+'第 '+r.position+' / '+r.count+' 名'
}
export function gradeSignal(levels:number[]){
  const [last,prior,first]=levels
  if(levels.length!==3||levels.some(i=>i<0||i>3||!Number.isInteger(i)))return ''
  if(levels.every(i=>i===0))return '持续高绩效'
  if((last-prior)*(prior-first)<0)return '绩效起伏'
  if(last!==prior)return last<prior?'绩效提升':'绩效回落'
  return ''
}
export function matchSkills(catalog:string[][],family:string,job:string,skills:string[]){
  const list=catalog.filter(([f,j])=>f===family&&j===job)
  const unique=(kind:string)=>[...new Set(list.filter(r=>r[3]===kind).map(r=>r[2]).filter(Boolean))]
  const required=unique('必需'),registered=new Set(skills)
  const missing=required.filter(k=>!registered.has(k))
  const more=unique('优先').filter(k=>!required.includes(k)&&registered.has(k))
  const matched=required.length-missing.length
  return {required:required.length,matched,missing,extra:more.length,more,items:required}
}
export function workSignal(months:{month:string;rate:number|null}[]){
  const recent=months.slice(-3)
  const [now,prior]=recent.slice().reverse()
  const next=(m:string)=>Number(m.slice(0,4))*12+Number(m.slice(-2))
  const delta=now?.rate!=null&&prior?.rate!=null&&next(now.month)-next(prior.month)===1?
    Number((now.rate-prior.rate).toFixed(1)):null
  const high=recent.length===3&&recent.every((m,i)=>m.rate!=null&&m.rate>105&&
    (!i||next(m.month)-next(recent[i-1].month)===1))
  return {delta,high}
}
