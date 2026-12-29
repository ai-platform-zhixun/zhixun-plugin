import { share, sum } from './staffing.ts'
import type { StructureFacts } from './structure-review.ts'

export type Decision = { analysis:string; advice:string }
const decision=(analysis:string,advice:string):Decision=>({analysis,advice})

// Evaluate one possible internal route. Do not infer eligibility from a person's grade.
function appScenario(d:StructureFacts){
  const {app,appGap,ratio,prof,goal,actual}=d
  if(d.targetLabel!=='中级'||app?.name!=='智能应用岗'||!appGap||!goal.length||!ratio||app.short||app.over||d.missing.length)return
  const [low,mid,high]=actual
  for(let moves=appGap;moves<=app.levels[0];moves++){
    const after=[low-moves,mid+moves,high]
    if(after.some((v,i)=>Math.abs(v*100-ratio[i]*prof)>d.tolerance*prof))continue
    const toTarget=goal[1]-mid
    const exact=toTarget>=moves&&toTarget<=app.levels[0]&&low-toTarget===goal[0]&&high===goal[2]
    return {moves,after,toTarget:exact?toTarget:undefined}
  }
}

function gradeDecision(d:StructureFacts,scenario:ReturnType<typeof appScenario>){
  const {appGap,app,actual,goal,changes}=d
  const local=app&&appGap?app.name+'只有 '+d.targetCount+' 名'+d.targetLabel+'人员，低于岗位最低要求。':''
  if(!goal.length)return decision(local||'当前数据不足以判断职级梯队是否适合部门职责。','先明确各岗位独立承担工作的要求，再制定职级比例。')
  if(scenario&&app){
    const {moves,after}=scenario
    const gap=goal[1]-actual[1]
    const difference=gap>0?'部门中级少 '+gap+' 人。':''
    return decision(difference+'智能应用岗有 '+app.levels[0]+' 名初级及以下人员，只有 '+app.levels[1]+' 名中级人员，应先核实实际分工是否与职级匹配。',
      '若智能应用岗有 '+moves+' 人达到中级任职标准并完成转级，中级占比将升至 '+share(after[1],d.prof)+'。若暂无符合条件的人选，优先评估同专业中级人员调配。')
  }
  if(local)return decision(local+(changes.length?'部门整体也有职级偏差。':'部门总体比例掩盖了岗位差异。'),
    '先评估现有人员与中级任职标准的差距，再比较内部培养和同专业调配的可行性。')
  if(!changes.length)return decision('各职级比例均在目标范围内，现有结构支持按原计划配置人员。',
    '优先保留关键岗位的专业经验，人员流动时再评估各职级的接续。')
  const below=goal.findIndex((v,i)=>v>actual[i]&&actual[i]*100<(d.ratio![i]-5)*d.prof)
  if(below===1)return decision('中级比职级配置目标少 '+(goal[1]-actual[1])+' 人。该差额不能直接折算为招聘人数。',
    '先对照中级任职标准评估内部人选，必要时再考虑同专业调配。')
  if(below===2)return decision('高级及以上人员比目标少 '+(goal[2]-actual[2])+' 人，复杂专业判断可能集中在少数人手中。',
    '优先在专业要求最高的岗位安排资深人员支持和经验传授。')
  if(below===0)return decision('初级及以下人员比目标少 '+(goal[0]-actual[0])+' 人，后续可培养的人才储备偏少。',
    '下次出现空缺时，优先把适合独立学习和成长的职责留给初级人员。')
  return decision(changes.join('，')+'。岗位层次与部门定位有偏差。','结合实际承担的职责调整后续补员职级，避免仅为比例调岗。')
}

export function decisions(d:StructureFacts){
  const {policy:p,smart,jobs,missing,gaps,appGap,app,managerIssue,cap,prof,fresh,staffAlert}=d
  const scenario=appScenario(d)
  const grades=gradeDecision(d,scenario)
  const main=jobs.find(j=>j.n>0)
  const unfilled=jobs.find(j=>!j.n&&j.slots>j.frozen)
  const roles=missing.length?decision('缺少'+missing.join('、')+'，相应专业工作可能依赖其他岗位兼任。','先明确这部分工作由谁承担，再决定单独设岗或由现岗兼任。'):
    unfilled?decision(unfilled.name+'已设岗但无人任职，现有岗位安排无法提供固定人手。','优先安排同专业人员承担必要职责，再决定内部转岗或招聘。'):
    smart&&app?decision('产品、算法、应用和评测均已设岗，四类专业职责都有对应岗位。','现阶段保留四类专业岗位。新增职责若与现岗重合，优先调整岗位职责，避免重复设岗。'):
    decision(main?'现有 '+jobs.length+' 类岗位，'+main.name+'人数最多，承担'+(main.task||'本岗专业工作')+'。':'当前没有可用岗位。',
      main?'业务量增加时，先评估现有岗位能否分担新增职责，再决定是否增设岗位。':'根据部门职责明确需要长期保留的岗位。')
  const short=gaps.find(j=>j.short),over=gaps.find(j=>j.over)
  const absent=jobs.find(j=>j.n>j.on)
  const seats=short?decision(short.name+'缺编 '+short.short+' 人'+(over?'，'+over.name+'超编 '+over.over+' 人，岗位间存在错配。':short.sustained?'，该岗还存在持续高负荷，补员优先级较高。':'，现有人手少于岗位计划。'),
    over?'优先比较两岗的技能要求和转岗周期，具备条件再内部调配。':'优先补充能独立承担该岗工作的人选，补员前安排同专业人员支援。'):
    over?decision(over.name+'超编 '+over.over+' 人，实际用人与岗位计划存在偏差。','区分临时支援与长期需求，优先将可调配人员补充到相近空岗。'):
    p.leave?decision((absent&&p.count-p.onDuty===p.leave&&absent.n-absent.on===p.leave?absent.name+'有 ':'有 ')+p.leave+' 人休产假，暂时减少可用人手，岗位编制仍已配齐。',
      '优先安排同岗人员短期替补，返岗后再判断是否需要长期补员。'):
    decision('岗位均按可用编制配齐。'+(p.onDuty<p.count?'部分人员暂未在岗。':'当前没有可直接用于补员的空缺。'),
      p.onDuty<p.count?'先评估缺勤期间的替补需求。':'优先通过内部分工和培养解决局部压力，持续高负荷时再评估增编。')
  const total=p.heads+p.deputies
  const managerFact='在册 '+p.count+' 人，最多 '+cap+' 名管理人员，实配 '+total+' 名，占 '+share(total,p.count)+'。'
  const managers=decision(managerFact+(total>cap?'已超出上限。':p.expected+p.planned>cap?'原计划超出上限。':
    managerIssue?'正副职配置与计划不符。':total===cap?'已用足管理名额。':'现有配置符合计划。'),
    total>cap||p.expected+p.planned>cap?'优先调整正副职分工和设置计划，避免重复管理。':
    managerIssue?'先明确空缺职责由谁承担，再按正副职计划调整。':
    appGap?'现有管理职数符合计划。专业职级缺口宜通过专业序列培养和调配解决。':'维持现有分工，部门规模或职责变化时再调整管理岗位。')
  const recent=jobs.filter(j=>sum(j.levels)>0&&j.recent>0).sort((a,b)=>b.recent-a.recent)[0]
  const intake='近三年首次入职集团的专业人员有 '+fresh+' 人，占 '+share(fresh,prof)+'。'
  const staff=!prof?decision('暂无专业序列人员，无法判断新老搭配。','先明确专业岗位范围。'):
    staffAlert?decision(intake+'低于部门设定的 25% 下限。','优先开放适合新人承担的岗位，并安排资深人员指导独立履职。'):
    smart&&recent&&appGap&&recent===app?decision(intake+'入职时间不能反映此前的专业经验。',
      '智能应用岗的 '+recent.recent+' 名近三年入职人员，应结合已有项目经历分别安排业务熟悉和实践指导。'):
    recent&&fresh>0?decision(intake+(smart?'新人储备达到创新研发团队要求。':'')+recent.name+'中有 '+recent.recent+' 人近三年入职。',
      '优先在'+recent.name+'岗位安排新老人员共同承担复杂工作，逐步让新人独立负责。'):
    decision(intake+'目前以入职时间较长的人员为主。','结合后续岗位空缺，提前安排专业经验传承。')
  const summary=missing.length?roles:gaps.length?seats:total>cap?managers:scenario?
    decision('智能应用岗中级力量偏薄。'+(d.goal[1]>d.actual[1]?'部门中级少 '+(d.goal[1]-d.actual[1])+' 人，优先补强智能应用岗可同时改善整个部门的职级结构。':'部门比例掩盖了岗位差异。'),
      '先评估内部人选。若智能应用岗有 '+scenario.moves+' 人符合条件并转为中级，岗位和部门可同时达标。'):
    d.changes.length||appGap?grades:managerIssue?managers:
    decision('岗位与编制匹配，管理人数符合计划。'+(d.goal.length?'专业梯队在目标范围内。':''),
      p.leave?seats.advice:'保持现有岗位结构，人员流动时优先保障关键专业有人接任。')
  const structureOnly=missing.length?roles:gaps.length?seats:managerIssue?managers:
    decision('现有岗位均按编制配齐，正副职人数符合计划。'+(p.leave?'目前有 '+p.leave+' 人临时离岗。':''),
      p.leave?'短期离岗可先由部门协调支援。新增长期岗位前，请明确哪些职责将持续增加。':'先判断新增职责能否由现有岗位覆盖，确有长期职责空缺再调整设岗。')
  return {roles,seats,managers,grades,staff,summary,structureOnly,scenario}
}
