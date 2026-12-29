import type { Signals } from './org-reading.ts'
import { shortRole } from './structure-review.ts'

export type StaffData = {
 tenure:[string,number,number,number,number,number][]
 matrix:[string,number,number,number,number][]
 schools:[string,string,string,number][]
 paths:[number,number,number,number,number]
 access:[string,string,string,number,number[]|null][]
 arrivals:[string,string,number][]
 exits:[string,number][]
 forms:[string,string|null,number][]
}
export const personnelDefaults={
  authMin:0,renewDays:30,staffJob:'智能应用岗',track:'复杂模块交付',reserveMin:0,
  major:'软件工程',majorMin:0,history:'同类系统上线',historyMin:0,exitLine:0,
  contractOnly:false,exceptionsChecked:false,privacyMin:5,olderLine:40,youthFloor:20,midFloor:20
}
export type PersonnelRules=Partial<typeof personnelDefaults> & {
 reserveCount?:number; priorCount?:number; acceptedMajor?:number; historyCount?:number; unplanned?:number
}
export const add=(values:number[])=>values.reduce((a,b)=>a+b,0)
export const percent=(n:number,d:number)=>d?+(n*100/d).toFixed(1)+'%':'—'
export function coverage(s:Signals,criteria:PersonnelRules){
 const c={...personnelDefaults,...criteria}
 const e=s.department!.staff
 const job=c.staffJob
 const target=(r:string)=>shortRole(r)===job
 const number=add(e.tenure.filter(([j])=>target(j)).map(([,a,b,g,h])=>a+b+g+h))
 const degree=add(e.schools.filter(([j,,m])=>target(j)&&m===c.major).map(r=>r[3]))
 const departures=add(e.exits.filter(([j])=>target(j)).map(r=>r[1]))
 const other=e.forms.filter(([j,k])=>target(j)&&k&&k!=='劳动合同')
 const count=add(other.map(r=>r[2]))
 return {number,degree,departures,count}
}

// A role's seniority, credentials and registered skills are separate evidence.
export function staffFindings(s:Signals,criteria:PersonnelRules){
 const e=s.department!.staff
 const c={...personnelDefaults,...criteria}
 const job=c.staffJob
 const {number,degree,departures,count}=coverage(s,c)
 const valid=(v:number|undefined,max:number):v is number=>v!=null&&Number.isInteger(v)&&v>=0&&v<=max
 const checks:{key:string;warn:boolean;title:string;proof:string;advice:string;comparison?:[string,number][] }[]=[]
 function check(key:string,warn:boolean,title:string,proof:string,advice:string,comparison?:[string,number][]){
   checks.push({key,warn,title,proof,advice,comparison})
 }
 if(c.reserveMin&&number&&c.track.trim()&&valid(c.reserveCount,number)&&valid(c.priorCount,number)){
   const low=Math.max(c.reserveCount,c.priorCount)<c.reserveMin
   check('pipeline',low,job+'的'+c.track+(low?'经验储备连续两季不足':'未连续两季低于下限'),
    '经确认的同类经历上季 '+c.priorCount+' 人，本季 '+c.reserveCount+' 人，要求每季至少 '+c.reserveMin+' 人。工龄不能代替相关经验。',
    '安排同岗人员共同承担下一次'+c.track+'，分散对少数骨干的依赖。',[['上季',c.priorCount],['本季',c.reserveCount],['下限',c.reserveMin]])
 }
 if(c.majorMin&&number&&c.major.trim()&&valid(c.acceptedMajor,number-degree)){
   const available=degree+c.acceptedMajor
   check('education',available<c.majorMin,job+'的'+c.major+'方向'+(available<c.majorMin?'覆盖不足':'达到要求'),
    '相关专业 '+degree+' 人，另有 '+c.acceptedMajor+' 人的等效项目或资格获认可，合计 '+available+' 人，最低要求 '+c.majorMin+' 人。',
    '先从内部寻找具有'+c.major+'项目经验的人员参与该方向，按实际经历补齐专业覆盖。',[['对应专业',degree],['等效经历',c.acceptedMajor],['下限',c.majorMin]])
 }
 if(c.historyMin&&c.history.trim()&&valid(c.historyCount,add(e.paths.slice(0,4)))&&!(checks.some(x=>x.key==='pipeline'&&x.warn)&&c.history.trim()===c.track.trim())){
   check('origins',c.historyCount<c.historyMin,c.history+'经历'+(c.historyCount<c.historyMin?'覆盖不足':'达到要求'),
    '近三年专业人员中有 '+c.historyCount+' 人有经确认的'+c.history+'经历，部门要求至少 '+c.historyMin+' 人。外部或轮岗经历不能直接折算。',
    '优先从有同类经验的部门调配支持，并安排本部门人员共同参与。',[['已核经历',c.historyCount],['下限',c.historyMin]])
 }
 if(c.authMin&&e.access.length){
   const facts=e.access.map(([role,name,,n,days])=>{
     const remaining=(days??[]).filter(day=>day>c.renewDays).length
     const low=n<c.authMin, soon=!low&&remaining<c.authMin
     return {warn:low||soon,title:name+(low?'经办授权少 '+(c.authMin-n)+' 人':soon?'授权即将低于下限':'授权人数达到要求'),
       proof:shortRole(role)+'的'+name+'有 '+n+' 人持本部门有效经办授权，要求至少 '+c.authMin+' 人。'+(soon?c.renewDays+' 天内将降至 '+remaining+' 人。':'')}
   })
   const bad=facts.filter(x=>x.warn)
   check('fit',!!bad.length,(bad[0]??facts[0]).title,(bad.length?bad:facts).map(x=>x.proof).join('')+'仅核对经办范围，不能认定其他人员不胜任。',
     '先安排有效授权人员承接业务，再按实际经办需要办理续期或增加授权，避免工作中断。')
 }
 if(c.exitLine&&valid(c.unplanned,departures)){
   check('flow',c.unplanned>=c.exitLine,job+(c.unplanned>=c.exitLine?'非计划流出达到关注线':'非计划流出低于关注线'),
    '近 90 天该岗离开集团 '+departures+' 人，其中确认非计划流出 '+c.unplanned+' 人，关注线 '+c.exitLine+' 人。月末净增可能掩盖原岗经验流失。',
    '检查原岗关键知识交接和经验接续，区分岗位调整与实际离职。',[['非计划离开',c.unplanned],['关注线',c.exitLine]])
 }
 if(c.contractOnly&&c.exceptionsChecked&&number){
   check('mix',count>0,job+(count?'存在用工形式例外':'符合用工要求'),
    '该岗位限定劳动合同用工，发现其他用工形式 '+count+' 人，已确认无获批例外。',
    '由人力核对岗位用工限制和审批期限。性别与党员比例不用于人岗评价。',[['用工例外',count]])
 }
 return checks
}
