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
  const title=j.name+' · '+skill
  let proof=data.filter(r=>r.below||r.missing).map(r=>gradeNames[r.band]+(r.below?' '+r.below+' 人低于“'+levels[r.target]+'”':'')+(r.missing?' '+r.missing+' 人未登记':'')).join('，')
  if(!missing&&below&&data.some(r=>r.band===1&&r.below)&&data.some(r=>r.band===2&&r.below)&&!data.some(r=>r.band===0&&r.below)&&rules[1]===rules[2]){
   const upper=data.filter(r=>r.band>0).reduce((n,r)=>n+r.total,0)
   proof='中级及以上 '+upper+' 人中'+(below===upper?'，全部':'有 '+below+' 人')+'登记水平低于“'+levels[rules[1]]+'”'
  }
  const focus=skill==='模型评测'?'请算法骨干展示一次完整评测，重点看能否独立选取指标并解释结果。':skill==='应用集成'?'用近期集成案例检验独立排障能力，优先补足中级骨干的实操经验。':'结合最近的'+skill+'成果验证实际水平，再决定是否安排专项训练。'
  const advice=(missing?'先补齐技能登记。':'')+(below?focus:'')
  checks.push({...check('skill/'+j.name+'/'+skill,below+missing>0,title,proof?proof+'。':'各职级登记水平均达到要求。',advice),data,met,total,skill,job:j.name,below,missing})
 }
 return checks
}
// A size band defines permission, while the approved plan defines a vacancy.
export function orgDefaults(d){
 return {firstBand:30,band:15,baseManagers:2,increment:1,chief:d.mgPlan[0],deputy:d.mgPlan[1],
  required:d.name==='智能产品部'?['产品经理','应用工程师','算法工程师','评测工程师']:d.jobs.map(j=>j.name),seats:d.jobs.map(j=>j.quota)}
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
  main.name+'共 '+main.n+' 人，'+type+' '+senior+' 人，标准至少 '+c.min+' 人。'+(smart&&main.name==='应用工程师'&&!c.scope&&senior<c.min?'初级员工有 '+main.grades[0]+' 人，日常指导力量偏薄。':''),
  smart&&main.name==='应用工程师'&&!c.scope&&senior<c.min&&grade[1]<f.goal[1]?'先从能独立交付的初级员工中选拔骨干，再考虑跨部门调入。':'核对现有人员的独立履职经历，再决定内部培养或调入。'):null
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
  staff.push(check('fresh',low,low?'近三年新入职人员占比偏低':'新入职占比达标',prof+' 名专业人员中，'+d.new+' 人近三年首次入职集团，占 '+pct(100*d.new/prof)+'，'+(low?'低于':100*d.new/prof===c.fresh?'达到':'高于')+'部门设定的 '+c.fresh+'% 下限。','结合岗位需求安排校园招聘和内部培养，保持人才接续。'))
 }
 const skills=jobs.flatMap(j=>skillChecks(j,c))
 const workload=labor.map(j=>check('load/'+j.name,j.hours[2]>c.load,j.name+'工时饱和度 '+pct(j.hours[2]),
  '岗位关注线为 '+c.load+'%，'+j.hours[0]+' 人中有 '+j.hours[1]+' 人超过个人高负荷线 110%。',
  '比较近几个月的人员变化，持续高负荷的岗位优先安排同专业人员分担。'))
 const leave=jobs.filter(j=>leaveRate(j)!==null).map(j=>check('leave/'+j.name,leaveRate(j)>c.leave,j.name+'休假工时占比 '+pct(leaveRate(j)),
  '应出勤 '+j.absence[1]+' 小时，休假 '+j.absence[0]+' 小时，关注线为 '+c.leave+'%。','提前安排同岗位人员接替，保障正常休假。'))
 const topics=[topic('组织结构',org),topic('人员配置',staff),topic('组织能力',skills),topic('工作负荷',workload),topic('出勤休假',leave)]
 const manager=org.find(x=>x.key==='management')
 const summary=[
  [jobs.length?jobs.length+' 类岗位的在册人数均与编制一致':'',manager?manager.title:'',prof?'各职级占比符合目标':''].filter(Boolean).join('，')+'。',
  staff.length?staff[0].title+'。'+staff[0].proof:'',
  skills.length+' 项岗位技能检查均通过，各职级的技能登记水平均达到要求。',
  workload.length+' 类岗位的平均工时饱和度均未超过 '+c.load+'% 的关注线。',
  leave.length+' 类岗位的休假工时占比均未超过 '+c.leave+'% 的关注线。',
 ]
 return topics.map((t,k)=>({...t,conclusion:!t.alerts.length&&t.ok.length?summary[k]:''}))
}
