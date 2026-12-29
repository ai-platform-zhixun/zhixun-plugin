import {staffFindings} from '../staff-rules.ts'
import {lacksAdvancedSkill} from '../skill-coverage.ts'
import {pressureDecision} from '../workload-policy.ts'
// A row represents one decision. All summaries and drill-downs consume the same rows.
export function topic(name, rows) {
 const unique = [...new Map(rows.map(item => [item.key,item])).values()]
 const alerts = unique.filter(item => item.warn).sort((a,b)=>Number(b.urgent)-Number(a.urgent))
 const ok = unique.filter(item => !item.warn)
 const status = alerts.length ? alerts.length+' 项需关注' : ok.length ? '正常' : '暂无记录'
 return {name, alerts, ok, status, urgent:alerts.find(item=>item.urgent)?.title}
}
const check=(key,warn,title,proof,advice,urgent=false)=>({key,warn,title,proof,advice,urgent})
const pct=n=>Number(n.toFixed(1))+'%'
export const leaveRate=j=>j.absence[1]?100*j.absence[0]/j.absence[1]:null
export const levels=['了解','熟悉','熟练','精通']
export const gradeNames=['初级','中级','高级及以上']
export const targetFor=(c,j)=>c.standard?.[j.name]||[1,2,2]
export function skillChecks(j,c){
 const rules=targetFor(c,j), checks=[]
 for(const skill of j.skills||[]){
  const data=(j.register||[]).filter(row=>row[0]===skill).map(([_,band,total,...bins])=>{
   const target=rules[band], registered=bins.reduce((a,b)=>a+b,0)
   const met=bins.slice(target).reduce((a,b)=>a+b,0)
   return {band,total,met,target,below:registered-met,missing:total-registered,bins}
  })
  if(!data.length)continue
  const sum=key=>data.reduce((n,r)=>n+r[key],0)
  const below=sum('below'),missing=sum('missing'),met=sum('met'),total=sum('total')
  const senior=data.filter(r=>r.band===2)
  const n=senior.reduce((v,r)=>v+r.total,0)
  const advanced=lacksAdvancedSkill(j.name,skill,n,n-senior.reduce((v,r)=>v+r.missing,0),senior.reduce((v,r)=>v+r.bins[3],0),c.expertMin??1)
  const title=j.name+' · '+skill
  let proof=data.filter(r=>r.below||r.missing).map(r=>gradeNames[r.band]+(r.below?' '+r.below+' 人低于“'+levels[r.target]+'”':'')+(r.missing?' '+r.missing+' 人未登记':'')).join('，')
  if(!missing&&below&&data.some(r=>r.band===1&&r.below)&&data.some(r=>r.band===2&&r.below)&&!data.some(r=>r.band===0&&r.below)&&rules[1]===rules[2]){
   const upper=data.filter(r=>r.band>0).reduce((n,r)=>n+r.total,0)
   proof='中级及以上 '+upper+' 人中'+(below===upper?'，全部':'有 '+below+' 人')+'登记水平低于“'+levels[rules[1]]+'”'
  }
  if(advanced)proof=[proof,'高级及以上人员中登记为精通的人数低于 '+(c.expertMin??1)+' 人的要求'].filter(Boolean).join('，')
  const focus='将'+skill+'列为'+j.name+'的专业评定重点。确认存在共性差距后再安排专项培养，个别差距纳入个人发展计划。'
  const advice=(missing?'先补齐技能登记。':'')+(advanced?'补充或培养能独立负责复杂智能应用开发的核心骨干。':below?focus:'')
  checks.push({...check('skill/'+j.name+'/'+skill,advanced||below+missing>0,title,proof?proof+'。':'各职级登记水平均达到要求。',advice),data,met,total,skill,job:j.name,below,missing})
 }
 return checks
}
// A size band defines permission, while the approved plan defines a vacancy.
export function orgDefaults(d){
 return {firstBand:30,band:15,baseManagers:2,increment:1,chief:d.mgPlan[0],deputy:d.mgPlan[1],
  required:d.name==='智能产品部'?['产品经理','智能应用岗','算法工程师','评测工程师']:d.jobs.map(j=>j.name),seats:d.jobs.map(j=>j.quota)}
}
export function bandRange(c,k){
 const start=k===0?1:c.firstBand+(k-1)*c.band+1
 return start+'～'+(c.firstBand+k*c.band)+' 人'
}
export function management(d,c){
 const plan=[c.chief,c.deputy],planned=c.chief+c.deputy,actual=d.incumbents
 const valid=Number.isInteger(d.n)&&d.n>0&&c.firstBand>0&&c.band>0&&actual?.length===2&&actual.every(n=>Number.isInteger(n)&&n>=0)
 if(!valid)return {known:false,plan,planned,display:'—',label:'暂无可比数据',warn:false}
 const n=actual[0]+actual[1],tier=1+Math.ceil(Math.max(0,d.n-c.firstBand)/c.band)
 const limit=c.baseManagers+(tier-1)*c.increment
 const diff=plan.flatMap((v,i)=>actual[i]!==v?[(i?'副职':'正职')+'计划 '+v+' 人、实配 '+actual[i]+' 人']:[])
 const conflict=planned>limit
 const warn=n>limit||conflict||diff.length>0
 const label=n>limit?'管理人员超过上限 '+(n-limit)+' 人':conflict?'管理职数计划超过上限 '+(planned-limit)+' 人':n<planned?'管理人员比计划少 '+(planned-n)+' 人':n>planned?'管理人员比计划多 '+(n-planned)+' 人':diff.length?'正副职配置与计划不符':'管理人员按计划配齐'
 const interval=bandRange(c,tier-1)
 const proof='在册 '+d.n+' 人，按人数分档最多配 '+limit+' 人。'+(diff.length?diff.join('，')+'。':'计划和实配均为 '+n+' 人。')
 const advice=conflict?'先核对部门规模和职数计划，按人数上限调整计划。':n>limit?'核对管理任职和在册人数，评估超出上限的岗位分工。':n<planned?'核对任职安排，按已批准的计划补充管理人员。':n>planned?'虽未超过人数上限，仍需核对本期任职计划及审批记录。':'正副职不能互相抵补，请逐项核对任职安排。'
 return {known:true,plan,planned,n,limit,tier,interval,display:pct(100*n/d.n),warn,label,proof,advice,conflict,diff}
}
export function orgChecks(f,c){
 const {d,jobs}=f,items=[]
 for(const name of c.required||[]){
  const present=jobs.some(j=>j.name===name||j.fullName===name)
  items.push(check('role/'+name,!present,present?name+'已设置':'尚未设置'+name,
   present?'岗位已登记。':'知识库列为必设岗位，当前岗位清单未列出。',
   '先核对现有岗位职责，确有职能缺口时再申请设岗。'))
 }
 for(const j of jobs){
  const gap=j.quota-j.n, empty=j.n===0&&gap>0
  items.push(check('seat/'+j.name,!!gap,j.name+(empty?'无人任职':gap?(gap>0?'缺编 ':'超编 ')+Math.abs(gap)+' 人':'已配齐'),
   '编制 '+j.quota+' 人，在册 '+j.n+' 人。',gap>0?'先评估能否在部门内调配，仍有缺口再补招。':'结合岗位职责和其他岗位缺口评估调配。',empty&&j.critical))
 }
 if(d.incumbents){
  const m=management(d,c)
  if(m.known)items.push(check('management',m.warn,m.label,m.proof,m.advice))
 }
 return items
}
export function evaluate(f,c){
 const {jobs,smart,d,main,senior,type,grade,prof,labor}=f
 const org=orgChecks(f,c),staff=[]
 const expert=jobs[c.expJob]
 const role=main.n&&c.min?check('level/'+main.name,senior<c.min,main.name.replace('工程师','岗')+type+'人员'+(senior<c.min?'少 '+(c.min-senior)+' 人':'已达标'),
  main.name+'共 '+main.n+' 人，'+type+' '+senior+' 人，标准至少 '+c.min+' 人。'+(smart&&main.name==='智能应用岗'&&!c.scope&&senior<c.min?'初级及以下有 '+main.grades[0]+' 人，职级差额不能直接换算为招聘人数。':''),
  smart&&main.name==='智能应用岗'&&!c.scope&&senior<c.min&&grade[1]<f.goal[1]?'先复核现有人员的职责和任职条件，确有岗位缺口再考虑调入。':'先按岗位任职标准评估内部培养和同专业调配的可行性。'):null
 const lead=c.expert&&expert.n?check('expert/'+expert.name,!expert.experts,expert.name+(expert.experts?'已配备专家':'暂无专家级人员'),
  '该岗要求至少 1 名专家，现有 '+expert.experts+' 名。','先明确谁能牵头专业工作，再决定内部调配或外部引进。'):null
 if(prof){
  const ratios=grade.map(n=>100*n/prof)
  const outside=ratios.flatMap((n,i)=>Math.abs(n-c.ratio[i])>c.tolerance+1e-8?[['初级','中级','高级'][i]+(n>c.ratio[i]?'偏多':'偏少')]:[])
  const diff=grade.map((n,i)=>n-f.goal[i])
  const deltas=diff.flatMap((n,i)=>n?[['初级','中级','高级及以上'][i]+(n>0?'多 ':'少 ')+Math.abs(n)+' 人']:[])
  const roleGap=c.min-senior
  const advice=role?.warn&&!c.scope&&roleGap<=-diff[1]
   ?'中级人员差额中，优先解决'+main.name.replace('工程师','岗')+'的 '+roleGap+' 人缺口。先评估内部培养和调配，避免重复增员。'
   :'结合岗位要求评估内部培养和调配，职级差额不直接作为增编人数。'
  org.push(check('mix',!!outside.length,outside.length?'职级配置 · '+outside.join('、'):'部门职级比例符合目标',
   deltas.length?prof+' 名专业人员中，与目标相比，'+deltas.join('，')+'。':'各档人数与目标一致。',advice))
 }
 org.push(...(c.staffFirst?[role,lead]:[lead,role]).filter(Boolean))
 if(prof&&c.fresh>0&&Number.isInteger(d.new)&&d.new>=0&&d.new<=prof){
  const low=100*d.new/prof<c.fresh
  staff.push(check('fresh',low,low?'近三年新入职人员占比偏低':'新入职占比达标',prof+' 名专业人员中，'+d.new+' 人近三年首次入职集团，占 '+pct(100*d.new/prof)+'，'+(low?'低于':100*d.new/prof===c.fresh?'达到':'高于')+'部门设定的 '+c.fresh+'% 下限。','先核对未来工作需要和已有经验，再决定是否调整培养安排。'))
 }
 if(d.signals?.department?.staff)staff.push(...staffFindings(d.signals,c))
 const skills=jobs.flatMap(j=>skillChecks(j,c))
 const workload=labor.map(j=>{
  const count=d.review?.pressure?.find(([name])=>name===(j.fullName||j.name))?.[1]
  const lasting=Number.isInteger(count)&&count>=0&&count<=j.hours[0]?count:undefined
  const decision=pressureDecision(j.hours[2],lasting,c.load)
  const detail=lasting==null?'持续负荷资料不全。':lasting+' 人连续'+((c.duration??3)===3?'三':c.duration)+'个月高负荷。'
  return check('load/'+j.name,decision.warn,j.name+'工时饱和度 '+pct(j.hours[2]),
   '岗位关注线为 '+c.load+'%，'+j.hours[0]+' 人中有 '+j.hours[1]+' 人超过个人高负荷线 '+(c.personal??110)+'%。'+detail,decision.advice,decision.sustained)
 })
 const leave=jobs.filter(j=>Number.isFinite(leaveRate(j))).map(j=>check('leave/'+j.name,leaveRate(j)>c.leave,j.name+'休假工时占比 '+pct(leaveRate(j)),
  '应出勤 '+j.absence[1]+' 小时，休假 '+j.absence[0]+' 小时，关注线为 '+c.leave+'%。','优先保障正常休假。若岗位覆盖不足，先评估临时替补成本，不能把休假直接折算成常设编制。'))
 const topics=[topic('组织结构',org),topic('人员配置',staff),topic('组织能力',skills),topic('工作负荷',workload),topic('出勤休假',leave)]
 const manager=org.find(x=>x.key==='management')
 const summary=[
  [jobs.length?jobs.length+' 类岗位的在册人数均与编制一致':'',manager?manager.title:''].filter(Boolean).join('，')+'。',
  staff.map(item=>item.title+'。'+item.proof).join(''),
  skills.length+' 项技能登记符合参考标准。任用与培养仍需结合专业评定。',
  workload.length+' 类岗位的平均工时饱和度均未超过 '+c.load+'% 的关注线。',
  leave.length+' 类岗位的休假工时占比均未超过 '+c.leave+'% 的关注线。',
 ]
 return topics.map((t,k)=>({...t,conclusion:!t.alerts.length&&t.ok.length?summary[k]:''}))
}
