export type EmployeeFile={
  portrait?:number;birth?:string;gender?:string;joined?:string;employment?:string;status?:string
  ethnicity?:string;origin?:string;affiliation?:string
  employers?:Record<string,[string,string]>
  posts?:[string,string|null,string,string,string,string,string,string][]
  study?:[string,string|null,string,string,string,string,string,string][]
}
export function highestEducation(study:EmployeeFile['study']){
  const levels=[/高中|中专/,/大专|专科/,/本科|学士/,/硕士/,/博士/]
  const completed=study?.filter(row=>row[1]&&row[7]==='毕业')??[]
  const rank=(item:typeof completed[number])=>levels.findIndex(rule=>rule.test(item[4]+item[5]))
  const best=completed.sort((a,b)=>rank(b)-rank(a)||String(b[1]).localeCompare(String(a[1])))[0]
  if(!best)return
  const [,,name,major,degree,award]=best
  return {name,note:[degree,award,major].filter(v=>v&&v!=='无').join(' · ')}
}

export function ageAtMonth(birth?:string,when?:string){
  if(!birth||!when||!/^\d{4}-(0[1-9]|1[0-2])$/.test(birth)||birth>when.slice(0,7))return
  const age=Number(when.slice(0,4))-Number(birth.slice(0,4))-Number(when.slice(5,7)<birth.slice(5,7))
  if(Number.isInteger(age)&&age>=0&&age<130)return age
}
export function serviceYears(start?:string|null,when?:string){
  if(!start||!when||start>when||!/^\d{4}-\d{2}-\d{2}$/.test(start))return
  const years=Number(when.slice(0,4))-Number(start.slice(0,4))-Number(when.slice(5,10)<start.slice(5,10))
  if(Number.isInteger(years)&&years>=0)return years?years+' 年':'不足一年'
}

type Pulse={name:string;before:number|null;after:number|null}
export function engagementSnapshot(rows:Pulse[]){
  return ['工作认同','主动担责'].flatMap(name=>{
    const values=rows.filter(r=>r.name===name)
    const entry=values[0]
    if(values.length!==1||entry.after==null)return []
    return [{name,score:entry.after,delta:entry.before==null?null:entry.after-entry.before}]
  })
}

export function shortJourney<T>(list:T[]){
  return list.length>3?[list[0],...list.slice(-2)]:list
}
