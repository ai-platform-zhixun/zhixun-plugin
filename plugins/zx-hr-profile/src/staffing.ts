export type DepartmentStaffing = {
  managerCap?:number;label:string;count:number;onDuty:number;leave:number
  heads:number;expected:number;deputies:number;planned:number;limit:number;step:number;activeManagers:number
  grades:number[];activeGrades:number[];bands:number[];activeBands:number[];reference:number[]|null
}
export type Staffing = DepartmentStaffing & {departments:DepartmentStaffing[];posts?:{register?:[string,number,number,number,number,number,number][];hours?:[number,number,number|null];absence?:[number,number];month?:string;label:string;on:number;levels:number[];recent:number;task:string}[]}

export const gradeNames=['专家级','资深级','执行级','高级','中级','初级','助理级']
export const bandNames=['高级及以上','中级','初级及以下']
export const share=(n:number,total:number)=>total>0?Number((n*100/total).toFixed(1))+'%':'—'
export const sum=(values:number[])=>values.reduce((total,n)=>total+n,0)
export const details=(counts:number[])=>counts.flatMap((n,i)=>n?[gradeNames[i]+' '+n+' 人']:[]).join('、')

export function managementText(r:DepartmentStaffing){
  const gap=r.planned-r.deputies
  return '正职 '+r.heads+' 名，副职可设 '+r.limit+' 名、计划 '+r.planned+' 名、实配 '+r.deputies+' 名，'+
    (gap>0?'缺 '+gap+' 名':gap<0?'超出计划 '+(-gap)+' 名':'按计划配齐')+'。'
}
export function professionalSummary(r:DepartmentStaffing,active=false){
  const values=active?r.activeBands:r.bands
  const total=sum(values)
  return (active?'实际在岗':'在册')+'专业人员 '+total+' 人'+(total?'，'+
    values.map((n,i)=>bandNames[i]+' '+n+' 人（'+share(n,total)+'）').join('，'):'')+'。'
}
export function staffingReply(s:Staffing,question:string){
  const r=s.departments.find(d=>question.includes(d.label))??s
  const prefix=r===s?'':r.label+'，'
  if(/职级|专家|资深级|执行级|高级及以上|高级人员|中级人员|初级人员|助理级|专业人员比例/.test(question)){
    const active=/在岗|到岗/.test(question)
    return [prefix+professionalSummary(r,active),details(active?r.activeGrades:r.grades),
      '专业序列不计正副职。高级及以上含专家级、资深级、执行级和高级，初级及以下含初级和助理级。',
      r.reference?'在册参考比例依次为 '+r.reference.join('%、')+'%。':''].filter(Boolean)
  }
  if(/正职|副职|职数|管理岗|管理职位|管理人员|管理比例/.test(question)){
    const count=r.heads+r.deputies
    const gaps=r===s?s.departments.filter(d=>d.deputies<d.planned):[]
    return [prefix+'在册管理人员 '+count+' 人，占 '+share(count,r.count)+'，计划占比 '+share(r.expected+r.planned,r.count)+'。'+managementText(r),
      ...gaps.map(d=>d.label+'缺 '+(d.planned-d.deputies)+' 名副职。'),
      r.managerCap!=null?'管理人员合计上限 '+r.managerCap+' 名。各部门在册 30 人以内最多 2 名，之后每 15 人增加 1 名。':'按部门职数计划分别核对正副职。']
  }
  if(/产假|休假|在册|在岗|实际出勤|可投入|可到岗/.test(question)){
    return [prefix+'在册 '+r.count+' 人，休产假 '+r.leave+' 人，实际在岗 '+r.onDuty+' 人，占在册的 '+share(r.onDuty,r.count)+'。',
      '产假保留编制，不产生岗位缺编。实际出勤以考勤为准。']
  }
}
