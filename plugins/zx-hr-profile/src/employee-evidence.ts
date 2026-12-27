import type { Data } from './analysis'
import type { Row } from './layered-cache'
import type { Reading } from './executive-reading'
import type { Row as RecordLine } from './reading-basis'

const clean=(s:unknown)=>typeof s==='string'&&!/^(?:未知|未登记|暂无|[-—])$/.test(s.trim())?s.trim():''
const distinct=(a:string[])=>[...new Set(a.filter(Boolean))]
const detail=(v:unknown):Row[]=>Array.isArray(v)?v.filter(r=>r&&typeof r==='object'):[]
const ordered=(list:Row[],key:string)=>list.slice().sort((a,b)=>clean(a[key]).localeCompare(clean(b[key])))
const dateLabel=(s:string)=>s.slice(0,7).replace('-','.')
const valid=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)
const fmt=(n:number)=>Number(n.toFixed(2)).toString()
function tenure(start:string,asOf:string,fallback:unknown) {
  const [y,m,d]=start.split('-').map(Number),[end,month,day]=asOf.split('-').map(Number)
  const delta=(end-y)*12+month-m-Number(day<d)
  const n=valid(delta)?delta:fallback
  if(!valid(n)||n<0)return ''
  if(n===0)return '不足1个月'
  return (n>=12?Math.floor(n/12)+'年':'')+(n%12?n%12+'个月':'')
}

// An internal move may predate the current company entry. Compare annual results only
// within the same scheme, never average ranks or pick a winner from conflicting records.
function performance(annual:Row[],start:string,roleStart:string,asOf:string) {
  const year=Number(asOf.slice(0,4)),first=Number(start.slice(0,4))
  const years=new Map<number, Row[]>()
  for(const r of annual){
    const y=Number(r.年度)
    if(!Number.isInteger(y)||y<1900||y>year||y<first||!clean(r.等级))continue
    years.set(y,[...years.get(y)??[],r])
  }
  const last=Math.max(...years.keys())
  const rows:RecordLine[]=[]
  if(!years.size){
    const firstYear=first===year
    return {rows,tag:firstYear?'首年待考核':'暂无年度结果',summary:firstYear?
      '入职首年，尚无本单位年度考核结果。':'暂未登记年度考核结果。',cue:'看实际成果',change:undefined}
  }
  const from=Math.max(last-2,first,Math.min(...years.keys()))
  const schemes=new Set<string>(),grades:string[]=[],scores:(number|undefined)[]=[]
  for(let y=from;y<=last;y++){
    const records=years.get(y)??[]
    const labels=distinct(records.map(r=>clean(r.等级)))
    const values=[...new Set(records.map(r=>r.分数).filter(valid))]
    for(const r of records)schemes.add(clean(r.方案))
    const grade=!labels.length?'缺记录':labels.length===1?labels[0]:'等级待核'
    const score=labels.length===1&&values.length===1?values[0]:undefined
    rows.push([y+' 年',grade,valid(score)?fmt(score)+' 分':!labels.length?'未登记':labels.length>1?labels.join(' / '):values.length>1?'分数待核':'未登记分数'])
    grades.push(grade)
    scores.push(score)
  }
  const latest=grades.at(-1)!,score=scores.at(-1),prev=scores.at(-2)
  const single=schemes.size<=1
  const continuous=single&&grades.length===3&&grades.every(v=>v!=='缺记录'&&v!=='等级待核')
  const change=single&&valid(score)&&valid(prev)?Number((score-prev).toFixed(2)):undefined
  const excellent=grades.filter(v=>v==='优秀').length
  const tag=continuous&&excellent===3?'连续三年优秀':continuous&&excellent===2?'三年两优':
    continuous&&grades.every(g=>g===latest)?'连续三年'+latest:last+'年'+latest
  const period=last===from?last+' 年':from+'—'+last+' 年'
  const trend=valid(change)?(change===0?'与上年持平':'较上年'+(change>0?'提高 ':'下降 ')+Math.abs(change)+' 分'):''
  const context=Number(roleStart.slice(0,4))>last?'均为到任前考核':!single?'考核方案不同，分年列示':
    grades.includes('缺记录')?'中间年度缺记录':latest==='等级待核'?'同年等级需核对':''
  const suffix=[valid(score)?(from===last?'':last+' 年 ')+fmt(score)+' 分':'',context||trend].filter(Boolean)
  const history=period+'考核 *'+grades.join(' → ')+'*'
  const summary=history+(suffix.length?'，'+suffix.join('，'):'')+'。'
  const initial=continuous&&grades[0]===grades[1]&&grades[0]!==latest?'此前两年均为'+grades[0]+'。':''
  const lead=continuous&&excellent===3?
    period+' 年考核 *连续三年优秀*'+(valid(score)?'，最近一年 '+fmt(score)+' 分':'')+(context?'，'+context:'')+'。':
    continuous&&!context?last+' 年考核 *'+latest+'*'+(valid(score)?'，'+fmt(score)+' 分':'')+
    (trend?'，'+trend:'')+'。'+(initial||(excellent===2?'近三年两次优秀。':'前两年为'+grades.slice(0,2).join('、')+'。')):summary
  const cue=valid(change)&&change!==0&&!context?(change>0?'+':'')+change+' 分':last+' 年'
  return {rows,tag,summary,lead,history:history+(context?'，'+context:'')+'。',cue,change,score,
    excellent:continuous?excellent:undefined}
}

export function employeeEvidence(x:Data,asOf=x.date) {
  const b=x.person?.基本信息??{},k=x.person?.关键历练??{},a=x.person?.能力素质??{}
  const asYear=asOf.slice(0,4),join=clean(b.加入公司日期)
  const jobs=ordered(detail(k.任职详情??k.任职段).filter(r=>r.任职类型==='主要任职'&&clean(r.开始)&&clean(r.开始)<=asOf),'开始')
  const first=[join,clean(jobs[0]?.开始)].filter(Boolean).sort()[0]??''
  const current=clean(b.登记岗位)||clean(jobs.at(-1)?.岗位)
  const since=clean(x.facts?.profile?.[0]?.现岗起始)||clean(jobs.at(-1)?.开始)
  const duration=tenure(since,asOf,b.现岗整月),service=tenure(join,asOf,b.司龄整月)
  const education=ordered(detail(b.教育经历).filter(s=>clean(s.截至)&&clean(s.截至)<=asOf),'截至')
  const diploma=clean(b.最高学位)||clean(b.最高学历)
  const highest=education.slice().reverse().find(v=>diploma&&[v.学位,v.学历].includes(diploma))
  const school=clean(b.最高学历院校)||clean(highest?.学校)
  const major=clean(b.专业)||clean(highest?.专业)
  const prior=education.find(v=>v!==highest&&/本科|学士/.test(clean(v.学历)+clean(v.学位)))
  const bachelor=clean(prior?.专业)
  const training=!!(highest&&join&&clean(highest.截至)>join&&/硕士|博士/.test(diploma))
  const focus=bachelor&&bachelor!==major?'本科读'+bachelor+'，':bachelor&&bachelor===major?'本硕均读'+major+'，':''
  const degree=diploma?'*'+diploma+'*':''
  const program=major&&!diploma.includes(major)&&bachelor!==major?major+'专业':''
  const background=focus+[school,program,degree].filter(Boolean).join(' ')
  const specialty=bachelor&&bachelor!==major?'本科读'+bachelor+'，':''
  const educationTitle=school&&degree?specialty+school+(!bachelor&&program?program:'')+' '+degree:background
  const intro=[educationTitle,current?'现任'+current:'',duration?'在岗'+duration:''].filter(Boolean).join('，')
  const schools:RecordLine[]=education.map(s=>[dateLabel(clean(s.截至)),clean(s.学校)||'院校未登记',
    distinct([clean(s.专业),clean(s.学历),clean(s.学位)]).join(' · ')||'专业未登记'])
  if(!schools.length&&background)schools.push(['学历学位',school||'院校未登记',distinct([major,clean(b.最高学历),diploma]).join(' · ')])
  const records:RecordLine[]=[...schools]
  if(current)records.push(['当前岗位',current,[since&&dateLabel(since)+' 到岗',service&&'司龄 '+service].filter(Boolean).join(' · ')||'起始日期待核'])
  const old=jobs.slice(0,-1).reverse().find(r=>clean(r.岗位)&&r.岗位!==current)
  const previous=clean(old?.岗位).replace(/^.*DCE试用$/,'试用期')
  const career=previous&&current&&since&&previous!=='试用期'?('曾任'+previous+'，')+dateLabel(since)+' 起任'+current+'。':
    since&&current?dateLabel(since)+' 起任'+current+'。':''
  const milestones:RecordLine[]=jobs.slice(-3).map(j=>[dateLabel(clean(j.开始)),clean(j.岗位).replace(/^.*DCE试用$/,'试用期')||'岗位待核',clean(j.部门)||clean(j.单位)||'主要任职'])
  const courses=ordered(x.facts?.courses??detail(a.培训经历),'日期').filter(v=>clean(v.日期).startsWith(asYear)&&clean(v.日期)>=first&&clean(v.日期)<=asOf)
  const certs=distinct(detail(a.资格).filter(v=>clean(v.颁发日期)<=asOf).map(v=>clean(v.资格名称)))
  const qualifications:RecordLine[]=[]
  if(certs.length)qualifications.push(['资格登记',certs.slice(0,3).join('、'),'共 '+certs.length+' 类'])
  if(courses.length){
    const last=courses.at(-1)!
    const hours=courses.every(r=>valid(r.学时))?fmt(courses.reduce((sum,r)=>sum+Number(r.学时),0))+' 学时':''
    qualifications.push(['本年培训',courses.length+' 次'+(hours?' · '+hours:''),dateLabel(clean(last.日期))+' '+(clean(last.课程)||clean(last.技能)||'培训')])
  }
  const feedback:RecordLine[]=detail(a.分角色反馈).filter(v=>clean(v.角色)&&valid(v.人数)&&v.人数>=3).map(v=>
    [clean(v.角色)+' '+v.人数+' 人',clean(v.肯定),'建议'+clean(v.建议)])
  const honors:RecordLine[]=ordered(detail(x.person?.成就信息?.奖惩明细).filter(v=>v.撤销==='N'&&/奖励|表彰|荣誉|获奖/.test(clean(v.类型))&&
    clean(v.日期)&&clean(v.日期)<=asOf),'日期').reverse().map(v=>[dateLabel(clean(v.日期)),clean(v.名称)||clean(v.类型),clean(v.等级)||'个人奖励登记'])
  const award=honors.find(row=>row[1]!=='奖励'&&row[2]!=='个人奖励登记')
  const awards:RecordLine[]=award?[[award[0],award[2],award[1]]]:
    honors.length?[['奖励表彰',honors.length+' 次','最近 '+honors[0][0]]]:[]
  const reviews=performance(x.facts?.annual??detail(x.person?.成就信息?.历年考核登记).map(v=>({...v,等级:v.登记等级})),first,since,asOf)
  const backgroundTag=diploma==='工商管理硕士'&&clean(prior?.学位)==='工学学士'?'工科与管理':
    clean(b.名校经历)&&clean(b.名校经历)===clean(highest?.学校)&&diploma.endsWith('硕士')?'名校硕士':''
  const educationTags=distinct([diploma,backgroundTag,training?'入职后获'+(diploma.endsWith('博士')?'博士':'硕士'):
    bachelor===major&&major&&diploma.endsWith('硕士')?'本硕同专业':'',duration&&'现岗'+duration])
  const firstSchool=clean(prior?.学校)
  const fullStudy=bachelor&&prior&&highest&&diploma?
    (bachelor===major&&diploma.endsWith('硕士')?'本硕均读'+major:'本科就读于'+firstSchool+bachelor+'专业')+'，'+
      clean(highest.截至).slice(0,4)+' 年获'+school+program+'*'+diploma+'*':background
  const summary=[fullStudy,service?'司龄'+service:'',since&&current?dateLabel(since)+' 起任'+current:current?'现任'+current:''].filter(Boolean).join('，')
  return {educationTags,feedback,award,lead:intro?intro+'。':'',summary:summary?summary+'。':'',background,records,career,milestones,qualifications,performance:reviews,honors,awards}
}

export type EmployeeEvidence=ReturnType<typeof employeeEvidence>

export function employeeAnswer(e:EmployeeEvidence,text:string){
  const lines=(rows:RecordLine[])=>rows.map(r=>r.join(' · ')).join('。')
  if(/360|上级评价|同级评价|下级评价|上级.*同级|同事.*评价|分角色反馈/.test(text))
    return e.feedback.length?['本轮 360 反馈',...e.feedback.map(row=>row.join(' · '))]:undefined
  if(/绩效|年度考核|历年考核|考核等级|考核结果|最近考核|三年考核|哪年优秀/.test(text))
    return [e.performance.summary,lines(e.performance.rows)].filter(Boolean)
  if(/学历|学位|毕业|院校|学校|专业背景|所学专业|什么专业/.test(text))
    return [lines(e.records)].filter(Boolean)
  if(/奖励|表彰|荣誉|获奖/.test(text))return [e.honors.length?lines(e.honors.slice(0,5)):'暂无可核对的个人奖励记录。']
  if(/历练|任职经历|岗位变动|岗位变化/.test(text)&&e.milestones.length)return [lines(e.milestones)]
  if(/资格|证书|培训学时|培训记录/.test(text))return [lines(e.qualifications)||'暂无可核对的资格或培训记录。']
}

// Keep the task evidence and next step. Only the employee's own file supplies the
// education, career and review history used in either reading depth.
export function attachEmployee(r:Reading,x:Data,curated:boolean) {
  const e=employeeEvidence(x,r.date),perf=e.performance
  r.employee=e
  const [basic,career,skills,results]=r.dimensions
  const diploma=e.educationTags[0]
  const newPoints:Reading['lead']=[]
  if(e.summary&&diploma){
    newPoints.push({index:0,tag:diploma,title:'专业与任职',text:e.lead,cue:'看履历'})
    if(curated)basic.proof.unshift(basic.summary)
    basic.summary=e.summary
    basic.tags=distinct([diploma,...e.educationTags.slice(1,2),...basic.tags,...e.educationTags])
  }
  if(curated&&e.career&&e.milestones.length>1&&e.milestones.at(-2)?.[1]!=='试用期')career.summary=e.career+career.summary
  if(e.qualifications.length){
    const cert=e.qualifications.find(row=>row[0]==='资格登记')?.[1].split('、')[0]
    skills.tags=distinct([...skills.tags.slice(0,2),cert??'',...skills.tags.slice(2)])
    if(curated)skills.summary+=e.qualifications.map(row=>row[0]+' '+row[1]).join('，')+'。'
  }
  const award=e.award
  results.tags=distinct([perf.tag,award?.[2]??'',...results.tags.filter(t=>t!=='待补记录')])
  results.summary=(perf.history??perf.summary)+results.summary
  const recognition=award&&award[0].startsWith(String(Number(r.date.slice(0,4))-1))?'获评'+award[2]+'。':''
  newPoints.push({index:3,tag:perf.tag,title:'年度绩效',text:(perf.lead??perf.summary)+recognition,cue:perf.cue})
  // Managerial team outcomes belong in the achievement section, outside annual ratings.
  const points=r.lead.filter(p=>p.tag!=='骨干独立带队')
  r.lead=[...newPoints,...points]
  r.tags=distinct([...newPoints.map(p=>p.tag??''),...points.map(p=>p.tag??''),...r.tags]).slice(0,6)
  if(award)r.colors[award[2]]='good'
  if(/优秀|两优/.test(perf.tag))r.colors[perf.tag]='good'
  if(!curated){
    for(const [i,lines] of [e.records,e.milestones,e.qualifications,[...perf.rows,...e.awards]].entries()){
      r.dimensions[i].proof=distinct([...lines.map(row=>row.join(' · ')),...r.dimensions[i].proof])
    }
  }
  const questions:[string,string][]=[]
  for(const q of ['近三年绩效有什么变化？','学历和专业背景是什么？',...(e.feedback.length?['360 反馈里有哪些改进建议？']:[]),...(award?['获得过哪些表彰？']:[])]){
    const answer=employeeAnswer(e,q)?.join(' ')
    if(answer)questions.push([q,answer.replaceAll('*','')])
  }
  r.questions=[...questions,...r.questions]
  return r
}
