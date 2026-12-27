import { techMonth } from './personnel-rollup.ts'
import { enrich, scopeRelease, type Coverage } from './scope-insights.ts'
import type { Data } from './analysis'
import { canComplete } from './insight-page.ts'
import { attachEmployee, type EmployeeEvidence } from './employee-evidence.ts'
import { organizationPosition } from './insight-profile.ts'
import { leaderView, amount } from './leader.ts'
import { scenarios } from './reading-examples.ts'
import { groupFollowUps } from './group-insights.ts'
import { assessment, decorate, period } from './reading-basis.ts'

export type Bars = [string,number][]
export type Dimension = {
  name:string; tags:string[]; summary:string; proof:string[]; next:string
  bars?: Bars; scale?:string
}
type Point = { tag?:string; title:string; text:string; cue:string; index:number }
export type Reading = {
  name:string; date:string; info:string[]; tags:string[]; colors:Record<string,string>; topic:string
  lead:Point[]; dimensions:Dimension[]; questions:[string,string][]; actions:string[][]
  scenarioId?:string
  employee?:EmployeeEvidence
  rotation?:import('./rotation').Rotation
  review?:import('./review360').Review
  coverage?:Coverage
  skills?:Bars; trend?:(number|null)[]; effort?:Bars
}

export const examples = scenarios.map(({id,name,topic})=>({id,name,topic}))
const insightRelease=scopeRelease

/** Resolve only the current workbench subject. A name alone is never a scope. */
export function selectedExample(x:Data & {release?:string}) {
  if (!canComplete(x) || x.release!==insightRelease) return
  if (x.person) {
    const b=x.person.基本信息
    if (!b?.工号 || b.单位!=='集团本部' || b.部门!=='信息科技二部') return
    return examples.find(e=>e.id.startsWith('staff-') && e.name===b.姓名)?.id
  }
  if (!x.path.length && x.count===1532) return 'group'
  const [unit,dept]=x.path
  if (x.path.length===2 && x.count===52 && x.units[unit]?.label==='集团本部' &&
      x.depts[dept]?.label==='信息科技二部') return 'dept'
}
export function exampleReading(id:string, alternate=false, x?:Data):Reading {
  const example=scenarios.find(r=>r.id===id)
  if (!example) throw new RangeError('当前画像对象不存在')
  const {lead,...rest}=example
  const r=decorate({...rest,date:period,lead:lead.map(({alternate:[title,text],...point},i)=>{
    if(!alternate)return point
    if(id==='dept')return {title,text,index:[0,2,1,3,3][i],cue:['4 / 6 项','9 → 11 人','一线 +3 人',techMonth.rate+'%','22 人天'][i]}
    if(id==='group')return {title,text,index:point.index,cue:['36 / 38 项','缩短 2 天','2,080 万元','16 项应用','119.6%'][i]}
    return {...point,title,text}
  })},id,alternate)
  r.scenarioId=id
  if(!x)return r
  return enrich(x,x.person&&id.startsWith('staff-')?attachEmployee(r,x,true):r,id)
}
export function recommendedQuestions(id:string,r:Reading,dimension?:number):string[] {
  if(id!=='group')return r.questions.map(([q])=>q)
  const questions=groupFollowUps.filter(item=>dimension===undefined||item.dimension===dimension).map(item=>item.question)
  if(r.coverage&&(dimension===undefined||dimension===0))questions.push('党员和男女构成如何？','硕士和博士各有多少人？')
  if(r.rotation&&(dimension===undefined||dimension===1))questions.push(r.rotation.question)
  return questions
}

export function readingReport(r:Reading, full:boolean) {
  const current=scenarios.find(s=>s.id===r.scenarioId&&s.name===r.name&&r.date===period)
  return [r.name+' · 智询洞察　'+r.date,r.info.join('　'),r.tags.join(' · '),'综合评价',
    ...r.lead.map((p,i)=>(i+1)+'．'+p.title+'　'+p.text),
    ...r.dimensions.flatMap((d,i)=>['\n'+d.name+'　'+d.tags.join(' · '),d.summary,...(full?[
      ...d.proof,...(current?assessment(current.id,i,r).records.map(row=>row.join('　')):[]),d.next]:[])])
  ].join('\n').replaceAll('*','')
}

const numeric=(v:unknown):v is number=>typeof v==='number' && Number.isFinite(v) && v>=0
const label=(v:unknown)=>typeof v==='string' && !/^(?:未知|未登记|暂无|[-—])$/.test(v.trim()) ? v.trim() : ''
const join=(...values:unknown[])=>values.filter(Boolean).join('，')
const value=(v:unknown, prefix:string, unit:string)=>numeric(v)?prefix+amount(v)+unit:''
const months=(v:unknown)=>numeric(v)?(v>=12?Math.floor(v/12)+' 年':'')+(v%12||v<12?(v%12)+' 个月':''):''
const pct=(a:number,n:number)=>(100*a/n).toFixed(1)+'%'
const gap=(x:number,y:number)=>{
  const diff=+(x-y).toFixed(1)
  return diff===0?'持平':(diff>0?'高 ':'低 ')+Math.abs(diff).toFixed(1)+' 个百分点'
}
const rows=(record?:Record<string,number>):Bars=>Object.entries(record??{}).filter(([,n])=>numeric(n))
function line(content:string,empty:string) {return content?content+'。':empty}
function addPoint(r:Reading,index:number,title:string,text:string,cue:string) {
  if(text)r.lead.push({index,title,text:line(text,''),cue})
}
function addDimension(r:Reading,name:string,tags:string[],summary:string,proof:string[],next:string,bars?:Bars,scale='人') {
  const clean=proof.filter(Boolean)
  const validTags=tags.filter(Boolean)
  r.dimensions.push({name,summary:summary||'本期缺少可核对的'+name+'记录。',tags:validTags.length?validTags:['待补记录'],
    proof:clean.length?clean:['当前范围没有足够的记录可供比较。'],next,bars,scale})
}

function organization(r:Reading,x:Data) {
  const filtered=!!x.tags?.length
  const root=!x.path.length, dept=x.path.length===2
  const org=filtered?undefined:x.org
  const [team,staff,ability]=org??[]
  const branch=(dept?x.depts?.[x.path[1]]:x.units?.[x.path[0]])
  const chain=dept && !filtered?x.facts?.chain?.[0]:undefined
  const chief=label(chain?.总监)||label(branch?.leader?.name)
  const supervisor=label(chain?.分管)
  const people=rows(x.ages),degrees=rows(x.education)
  const n=x.count
  const young=people.filter(([title])=>/30岁以下|30[–—-]39/.test(title)).reduce((a,[,v])=>a+v,0)
  const ageN=people.reduce((a,[,v])=>a+v,0)
  const m=x.education?.硕士,d=x.education?.博士
  const degree=n>0&&numeric(m)&&numeric(d)&&m+d<=n?(m+d)/n:undefined
  const children=dept||filtered?[]:(root?x.units:x.depts)?.filter((b,i)=>b.label&&b.count>0&&!(root&&x.rollups?.some(a=>a.index===i)))??[]
  const main=children.slice().sort((a,b)=>b.count-a.count)[0]
  const newcomers=staff?.本年入职且当前在册人数,rotated=staff?.年内已轮岗人数,promoted=staff?.年内晋升人数
  const retirement=staff?.未来三年预计退休人数,plan=staff?.快照次日至次年末计划轮岗人数
  const short=team?.现岗不足三年人数,senior=team?.司龄满五年且现岗不足三年
  const tasks=ability?.本年有任务登记人数,cert=ability?.有资格登记人数
  const learning=filtered?undefined:x.facts?.learning?.[0]
  const both=learning?.两者,training=learning?.培训
  const qualified=n>0&&numeric(cert)&&cert<=n?pct(cert,n):''
  const trained=numeric(training)&&training>0&&numeric(both)&&both<=training
  const entry=join(value(newcomers,'年内新入职且在册 ',' 人'),value(rotated,'已轮岗 ',' 人'),value(promoted,'年度晋升 ',' 人'))
  const pipeline=join(value(retirement,'未来三年预计退休 ',' 人'),value(plan,'至明年底计划轮岗 ',' 人'))
  const staffTag=numeric(short)&&short>0?'现岗不足3年 '+short+'人':numeric(rotated)&&rotated>0?'年内轮岗'+rotated+'人':''
  const ageTag=ageN>0&&young>ageN/2?'40岁以下过半':numeric(x.age)?'平均'+x.age.toFixed(1)+'岁':''
  const gradTag=degree!=null?(degree>.5?'硕博过半':'硕博占'+(degree*100).toFixed(0)+'%'):''
  const abilityTag=trained&&both>0?'培训与项目均有'+both+'人':qualified?'资格覆盖'+qualified:''
  r.info=[chief?'负责人 '+chief:'',supervisor?'分管领导 '+supervisor:'',children.length?children.length+(root?' 个单位':' 个部门'):'',
    value(n,'在册 ',' 人'),value(x.status?.在岗,'在岗 ',' 人'),value(tasks,'年内有任务 ',' 人')].filter(Boolean)
  r.tags.push(ageTag,gradTag,staffTag)
  const structure=main&&n>0&&main.count<=n?main.label+'人数最多，*'+amount(main.count)+' 人*，占 '+pct(main.count,n):
    ageN?join('40 岁以下 *'+young+' 人*，占年龄已登记人员的 '+pct(young,ageN),value(m,'硕士 ',' 人'),value(d,'博士 ',' 人')):''
  addPoint(r,0,root?'人员分布':dept?'队伍构成':'部门分布',structure,main?'看分布':'看结构')
  addPoint(r,1,'岗位变化',numeric(short)&&short>0?join('有 *'+short+' 人*到现岗不足三年',numeric(senior)&&senior>0?'其中 '+senior+' 人已在公司工作满五年':'',numeric(rotated)&&rotated>0?'年内轮岗 '+rotated+' 人':''):entry,'看变动')
  addPoint(r,2,'培养与实践',trained?join('参与培训的 '+training+' 人中，*'+both+' 人*也有项目记录',training>both?'另有 '+(training-both)+' 人可进一步了解实践安排':''):join(value(tasks,'年内有任务记录 ',' 人'),value(cert,'有资格登记 ',' 人')),'看覆盖')
  const education=join(value(m,'硕士 ',' 人'),value(d,'博士 ',' 人'),degree!=null?'合计占在册人数的 *'+pct(degree*n,n)+'*':'')
  addDimension(r,'组织结构',[ageTag,gradTag],line(education,'')+line(join(value(team?.平均年龄,'平均年龄 ',' 岁'),ageN?'年龄已登记 '+ageN+' 人，40 岁以下 '+young+' 人':''),''),
    [people.map(([t,v])=>t+' '+v+' 人').join('，'),degrees.filter(([t])=>/硕士|博士/.test(t)).map(([t,v])=>t+' '+v+' 人').join('，'),
      ...children.map(s=>s.label+' · '+s.count+' 人')],'结合岗位分工看各组年龄和专业构成。',people)
  addDimension(r,'人员配置',[staffTag,numeric(plan)&&plan>0?'计划轮岗'+plan+'人':''],line(entry,'')+line(pipeline,''),
    [join(value(short,'现岗不足三年 ',' 人'),value(senior,'其中司龄满五年 ',' 人')),pipeline,
      numeric(staff?.预计退休日期缺失人数)&&staff.预计退休日期缺失人数>0?staff.预计退休日期缺失人数+' 人缺少预计退休日期，不能据此排除交接需求。':''],
    '入职、轮岗和年度晋升可涉及同一人，不能直接相加算净增。',rows(x.status))
  addDimension(r,'组织能力',[abilityTag,qualified&&trained?'资格覆盖'+qualified:''],
    line(join(value(tasks,'年内有任务记录 ',' 人'),value(cert,'有资格登记 ',' 人'),value(ability?.关联研究文稿份数,'关联研究文稿 ',' 份')),'')+
    (trained?'参训人员中 *'+pct(both,training)+'* 有项目记录。':''),
    [join(value(ability?.任务登记条数,'任务登记 ',' 条'),value(ability?.任务登记人数,'涉及 ',' 人')),join(value(training,'参加培训 ',' 人'),value(learning?.项目,'参与项目 ',' 人'),value(both,'两者均有 ',' 人'))],
    '核对参训人员实际承担的任务及交付结果，登记记录无法说明是否独立完成。',trained?[['参加培训',training],['同时参与项目',both]]:undefined)
}

function employee(r:Reading,x:Data) {
  const p=x.person!,b=p.基本信息??{}, outcomes=p.成就信息
  const role=label(b.登记岗位),seniority=months(b.司龄整月),tenure=months(b.现岗整月)
  const background=join(label(b.最高学位)||label(b.最高学历),label(b.专业))
  const history=p.关键历练?.任职详情
  const jobs=Array.isArray(history)?history.filter(m=>m.任职类型==='主要任职').sort((a,b)=>String(b.开始).localeCompare(String(a.开始))):[]
  const courses=x.facts?.courses??[],projects=x.facts?.projects??[]
  const newRole=numeric(b.现岗整月)&&b.现岗整月<12
  const past=jobs.find(j=>label(j.岗位)&&label(j.岗位)!==role)
  const quality=p.能力素质?.资格登记条数
  const qualification=value(quality,'资格登记 ',' 条')
  const task=projects.find(a=>label(a.项目))
  const achievements=join(value(outcomes?.本年关联签报份数,'本年关联签报 ',' 份'),value(outcomes?.本年关联研究文稿份数,'关联研究文稿 ',' 份'))
  const transition=join(past?'曾任'+label(past.岗位):'',role?'现任*'+role+'*':'',tenure?'在岗 '+tenure:'')
  r.info=[label(b.单位),label(b.部门),role,seniority?'司龄 '+seniority:''].filter(Boolean)
  r.tags.push(newRole?'到岗不足1年':tenure?'现岗 '+tenure:'',label(b.最高学位)||label(b.最高学历))
  addPoint(r,1,'职责与经历',transition,'看履历')
  addPoint(r,2,task?'项目实践':'专业积累',task?join('参与*'+label(task.项目)+'*',label(task.分工),label(task.进度)):join(qualification,courses.length&&label(courses[0].课程)?'培训涉及*'+label(courses[0].课程)+'*':''),'看实践')
  addDimension(r,'基本信息',[label(b.最高学位)||label(b.最高学历),label(b.职级)],line(join(background,seniority?'加入公司 '+seniority:'',role?'现任'+role:''),''),
    [join(label(b.单位),label(b.部门),role),join(label(b.最高学历院校),background),label(b.加入公司日期)],'结合专业背景和现岗职责，了解哪些经验可以继续发挥。')
  addDimension(r,'关键历练',[newRole?'到岗不足1年':jobs.length>1?'多段任职':tenure?'现岗 '+tenure:''],
    line(join(past?'曾在'+label(past.部门)+'担任'+label(past.岗位):'',jobs.length?'共 '+jobs.length+' 段主要任职':'',tenure?'本岗位任职 *'+tenure+'*':''),''),
    jobs.map(j=>[j.开始,j.部门,j.岗位,j.变动].filter(Boolean).join(' · ')),newRole?'了解新岗位上哪些工作可以独立完成，哪些还需要协助。':'对照任职变动，查看实际负责的工作有哪些变化。')
  addDimension(r,'能力素质',[numeric(quality)&&quality>0?'有专业资格':courses.length?'有培训记录':'',task?'参与项目':''],
    line(join(qualification,courses.length?'培训记录 '+courses.length+' 条':'',task?'近期项目包括*'+task.项目+'*':''),''),
    [...projects.slice(0,4).map(j=>join(j.项目,j.分工,j.进度)),...courses.slice(0,6).map(j=>join(j.日期,j.课程,value(j.学时,'',' 学时'))),qualification],
    '可结合项目分工与现场表现核实课程所学是否已能独立应用。')
  addDimension(r,'成就信息',[numeric(outcomes?.本年关联研究文稿份数)&&outcomes.本年关联研究文稿份数>0?'参与调研':''],
    line(achievements,''),[achievements],'项目分工能说明承担了哪些责任，成果是否获采用可进一步衡量贡献。')
  if(!achievements)r.dimensions[3].summary=''
  attachEmployee(r,x,false)
}

function work(r:Reading,x:Data,v:ReturnType<typeof leaderView>) {
  const title=x.person?'工作投入':'工时投入'
  if(!v) {
    addDimension(r,title,[],x.tags?.length?'当前已筛选人员，仅展示可按该范围核实的记录。':'缺少可比较的完整月记录，暂不判断投入趋势。',[],'查看工作日和工时登记后再作比较。')
    return
  }
  const {now,prev,month,baseline,byScope,rows:compare}=v
  const a=now.data
  const org=!x.person&&x.path.length?organizationPosition(x,now.key):undefined
  const ref=baseline?.median??org?.group.work
  const index=r.dimensions.length
  const peer=numeric(ref)?(baseline?'与部门其他员工中位数相比':'与集团相比')+gap(now.rate,ref):
    byScope?compare[0].label+'最高，达 '+compare[0].rate.toFixed(1)+'%':''
  const change=prev?'较上月'+gap(now.rate,prev.rate):''
  const rate=now.rate.toFixed(1)+'%'
  const travel=join(value(a.出差次数,'出差 ',' 次'),value(a.差旅,'差旅 ',' 小时'),value(a.休假,'休假 ',x.person?' 天':' 人天'),value(a.年假,'其中年假 ',x.person?' 天':' 人天'))
  const trend=numeric(ref)&&Math.abs(now.rate-ref)>=0.05?(now.rate>ref?'高于':'低于')+(baseline?'部门中位数':'集团均值'):''
  const workload=join(month+'日均工时 '+now.daily.toFixed(2)+' 小时','折算饱和度 *'+rate+'*',peer)
  r.tags.push(trend||'折算饱和度 '+rate)
  addPoint(r,index,'工作负荷',workload,'看比较')
  if(travel&&!x.person)addPoint(r,index,'出差与休假',month+travel,'看明细')
  addDimension(r,title,[trend||'折算 '+rate,change?change.replace('较上月','环比').replaceAll(' ',''):''],
    line(join(month+'有效工时 *'+amount(now.hours)+' 小时*',value(a.项目,'项目投入 ',' 小时'),value(a.学习,'学习 ',' 小时')),'')+
      line(travel,''),
    [workload+'。',prev?change+'。':'缺少连续上月数据，暂不判断增减。',v.hint,
     '日均工时按有效工时除以有效工作日计算，折算饱和度按每日 7 小时计算，仅作投入比较。',
     ...v.series.map(m=>m.key+' · '+amount(m.hours)+' 小时 / '+amount(m.days)+' 人日 · '+m.rate.toFixed(1)+'%'),
     ...(baseline?['部门参照为当月其他 '+baseline.n+' 人的中位数。']:[])],
    '结合项目排期、值班和调休核对负荷，工时不能单独用来判断绩效或缺编。')
}

export function liveReading(x:Data,name:string,v=leaderView(x)):Reading {
  const r:Reading={name,date:x.date,info:[],tags:[],colors:{},topic:x.person?'员工':x.path.length===2?'部门':x.path.length?'机构':'集团',lead:[],dimensions:[],questions:[],actions:[]}
  if(x.person)employee(r,x)
  else organization(r,x)
  work(r,x,v)
  r.tags=r.tags.filter(Boolean)
  if(!r.lead.length)addPoint(r,0,'当前范围','可核对的记录有限，暂不判断变化趋势','看记录')
  return enrich(x,r)
}
