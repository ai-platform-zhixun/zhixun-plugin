import {capabilityPanels} from '../capability-panels.ts'
import {personnelDefaults} from '../staff-rules.ts'
import {orgDefaults,evaluate} from './notices.mjs'
import {defaultTags,proposed,calcGoals} from './rules.mjs'
const sum=values=>values.reduce((n,x)=>n+x,0)
export const templates=[['创新研发型',defaultTags],['专家型组织',['技术研发型','专业密集型','成熟稳定期','专家引领']],['稳定运行型',['业务运营型','执行型','成熟稳定期','内部培养为主']],['风险控制型',['风险控制型','专业密集型','成熟稳定期','梯队建设']],['职能管理型',['职能管理型','协同型','成熟稳定期','内部培养为主']]]

function template(name){
 if(name==='智能产品部')return 0
 if(/技术平台|系统部/.test(name))return 1
 if(/质控|测试|纪检|审计/.test(name))return 3
 if(/办公室|人力资源|财务/.test(name))return 4
 return 2
}
export function preset(d,t=template(d.name),tags=templates[t][1]){
 const m=proposed(tags)
 const target=Math.max(0,d.jobs.findIndex(j=>j.name==='智能应用岗'))
 const expJob=Math.max(0,d.jobs.findIndex(j=>j.name==='算法工程师'))
 return {...personnelDefaults,t,tags,...orgDefaults(d),min:Math.min(m.needs.app,d.jobs[target].quota),
   ratio:m.ratio,scope:false,expert:m.expert,target,expJob,
   rankPercent:10,rankMonths:3,personal:110,duration:3,durationLong:6,tripLimit:3,planGap:30,coordination:30,expertMin:1,skillMin:{},strategyMin:{},young:50,fresh:m.needs.fresh,standard:{},tolerance:5,load:110,leave:20,staffFirst:false}
}
export function withOrg(next,c){const {required,seats,firstBand,band,baseManagers,increment,chief,deputy,standard,load,leave,tolerance,young}=c;return {...c,...next,...Object.fromEntries(Object.keys(personnelDefaults).map(k=>[k,c[k]??personnelDefaults[k]])),rankPercent:c.rankPercent,rankMonths:c.rankMonths,personal:c.personal,duration:c.duration,durationLong:c.durationLong,tripLimit:c.tripLimit,planGap:c.planGap,coordination:c.coordination,expertMin:c.expertMin,skillMin:c.skillMin,strategyMin:c.strategyMin,required,seats,firstBand,band,baseManagers,increment,chief,deputy,standard,load,leave,tolerance,young}}

export function facts(d,c){
 const smart=d.name==='智能产品部',jobs=d.jobs.map((j,k)=>({...j,quota:c.seats[k]}))
 const evidence=d.signals?.department
 if(evidence){
   const pressure=[]
   for(const j of jobs){
     const key=j.fullName||j.name
     const records=evidence.load.filter(([name])=>name===key)
     const high=n=>n!=null&&n>c.personal
     const rate=evidence.jobRates.find(([name])=>name===key)
     if(rate)j.hours=[records.length,records.filter(r=>high(r[2][0])).length,rate[1]]
     pressure.push([key,records.filter(r=>r[2].slice(0,c.duration).filter(high).length===c.duration).length])
   }
   d={...d,review:{...d.review,pressure}}
 }
 const quota=sum(c.seats),grade=[0,1,2].map(k=>sum(jobs.map(j=>j.grades[k])))
 const prof=sum(grade),goal=calcGoals(prof,c.ratio)
 const main=jobs[c.target],senior=main.grades[1]+(c.scope?main.grades[2]:0),type=c.scope?'中级及以上':'中级'
 const labor=jobs.filter(j=>(!d.month||!j.month||d.month===j.month)&&j.hours[0]&&Number.isFinite(j.hours[2])).sort((a,b)=>b.hours[2]-a.hours[2])
 const base={smart,d,jobs,trial:jobs.some((j,k)=>j.quota!==d.jobs[k].quota),quota,grade,prof,goal,senior,type,main,labor}
 const topics=evaluate(base,c)
 const ages=d.ages
 const known=d.n>0&&ages?.length===3&&ages.every(v=>Number.isInteger(v)&&v>=0)&&sum(ages)===d.n
 const age=!known?'年龄资料不全':100*ages[0]>c.young*d.n?'年轻型组织':'未达标签条件'
 const checks=[...topics[2].alerts,...topics[2].ok]
 const total=key=>checks.length?sum(checks.map(row=>row[key])):null
 // The source only provides de-duplicated counts for the approved proficiency levels.
 const changed=jobs.some(j=>c.standard[j.name]?.some((level,i)=>level!==[1,2,2][i]))
 const skills=changed||!checks.length?null:d.review?.skills??null
 if(evidence&&smart){
   const panels=capabilityPanels(d.signals,c)
   const concerns=panels.filter(p=>p.keys.length)
   const topic=topics[2]
   topic.alerts=concerns.length?[{key:'capability',title:'组织能力',proof:concerns.map(p=>p.title).join('，'),advice:concerns.map(p=>p.advice).join(' ')}]:[]
   topic.ok=[]
   topic.status=concerns.length?'1 项需关注':total('missing')?'登记不全':'本期无提醒'
 }
 const incomplete=!d.day||[d.day.present,d.day.leave,d.day.travel].some(n=>!Number.isInteger(n)||n<0)
 if(incomplete&&!topics[4].alerts.length)topics[4].status='当日记录不全'
 const profile={age,young:known?ages[0]:null,below:total('below'),missing:total('missing'),skills,changed,incomplete}
 return {...base,topics,profile,a:topics[0].status,b:topics[1].status,orgWarn:!!topics[0].alerts.length,issue:!!topics[1].alerts.length}
}
