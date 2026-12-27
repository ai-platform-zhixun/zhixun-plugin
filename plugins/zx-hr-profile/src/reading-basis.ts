import { monthly, projects, scenarios, units } from './reading-examples.ts'
import { continuousTag, newcomerTag, ratings, unrated } from './group-insights.ts'
import type { Data } from './analysis.ts'
import type { Reading } from './executive-reading.ts'
import type { Indicator, Insight } from './insight-page.ts'
import type { InsightPlot } from './insight-generation.ts'

import { reviewAnswer } from './review360.ts'
import { employeeAnswer } from './employee-evidence.ts'

export const period='2026-11-30'
export type Row=[string,string,string]
export type Stack=[string,number][]
export const travel:Record<string,[string,number,number][]>={
  group:[['联调上线',102,64],['市场调研',100,68],['业务交流',24,18],['专题培训',23,21],['现场对接',21,16],['设备验收',13,9],['供应商考察',4,3]],
  dept:[['备用系统测试',12,6],['网关联合测试',6,4],['设备验收',2,4],['现场协调',2,4]]
}
export const absence:Record<string,Stack>={
  group:[['年休假',582],['病假',189],['丧假',18],['其他',75]],
  dept:[['年休假',18],['病假',12],['丧假',3],['其他',3]]
}
export const roles:Record<string,Stack>={
  group:[['业务',605],['技术',596],['行政',209],['管理',122]],
  dept:[['交易运行',20],['基础设施',14],['灾备保障',10],['技术管理',8]]
}
export const delivery={
  group:{total:units.reduce((n,u)=>n+u.total,0),done:units.reduce((n,u)=>n+u.done,0),late:2},
  dept:{total:projects.length,done:projects.filter(p=>p[0]==='已完成').length,late:projects.filter(p=>p[0]==='延期').length}
}
const staffDays:Record<string,number[]>={
  'staff-jia':[20,14,21],'staff-gao':[22,17,21],'staff-mu':[22,18,21],
  'staff-zhou':[22,16,21],'staff-li':[21,17,21],'staff-yue':[22,15,21],'staff-zhang':[21]
}
const overtime:Record<string,number[]>={
  'staff-gao':[32,35,38],'staff-yue':[31,34,36],'staff-li':[12,10,11],
  'staff-jia':[9,12,10],'staff-mu':[12,16,26],'staff-zhou':[10,18,24],'staff-zhang':[0]
}
export const fmt=(n:number)=>n.toLocaleString('zh-CN',{maximumFractionDigits:2})
export const plain=(s:string)=>s.replaceAll('*','')
function subject(id:string){
  const entry=scenarios.find(t=>t.id===id)
  if(!entry)throw new RangeError('画像对象不存在')
  return entry
}
// The same person-days and paired hours drive the ratios, cards, month picker and evidence table.
// Approved overtime is a separate attendance measure, never total hours minus standard hours.
export function work(id:string) {
  const org=id==='group'||id==='dept'
  const days=id==='group'?[33018,26031,31183]:id==='dept'?monthly.dept[5].values.slice(-3):staffDays[id]
  const rates=org?monthly[id].find(s=>s.label==='饱和度')!.values.slice(-3):subject(id).trend!.filter((v):v is number=>v!=null)
  const hours=id==='group'?[266720.0,211532.99,258633.19]:id==='dept'?[8041.15,7140.95,8844.21]:undefined
  return days.map((d,i)=>{
    const h=hours?.[i]??Number((d*7*rates[i]/100).toFixed(2))
    return {month:12-days.length+i,days:d,hours:h,rate:Number((100*h/(d*7)).toFixed(1)),ot:overtime[id]?.[i]}
  })
}

export type Basis={question:string;source:string;records:Row[];limit:string}
const org:Record<string,Basis[]>={
  group:[
    {question:'人员分布是否符合各单位承担的任务？',source:'月末花名册、主岗分类、教育经历',records:[
      ['岗位构成','业务和技术 1,201 人','占 78.4%，兼岗按主岗计一次'],
      ['现岗年限','本部 66 / 372 人，所属机构 30 / 1,160 人','现岗未满三年分别占 17.7%、2.6%。其中集团司龄满三年分别有 35 人、18 人'],
      ['年龄结构','40 岁以下 791 人','本部 166 人，所属机构 625 人'],
      ['学历结构','硕士 523 人、博士 70 人','合计 593 人，占在册 38.7%'],
      ['院校经历','472 / 1,521 人','321 人同时具有硕博学历，11 人未登记院校']
    ],limit:'现岗年限从本次任职生效日起算。只看现岗年限会把 35 名已有集团经验的本部员工也当成新人。'},
    {question:'新增人手能否补上空编与即将退休的岗位？',source:'编制批复、月末异动、轮岗及退休安排',records:[
      ['年内净增','1,496 → 1,532 人','在册新增 68 人次、减少 32 人次，内部调动不增加集团人数'],
      ['岗位缺口','核编 1,556 人，空编 24 个','本部 9 个、飞创 6 个、物业 4 个，其余 5 个'],
      ['退休接续','未来三年 68 人，物业 37 人','物业一年内 12 人中有 9 人已确定接替人'],
      ['轮岗安排','已轮岗 5 人，至明年底计划 135 人','4 人与退休计划重合，物业 1 人明年 3 月轮岗、6 月退休'],
      ['年度晋升','86 人','专业技术 59 人、管理 27 人，均不增加编制']
    ],limit:'物业尚有 3 个岗位未明确接替人，先落实轮岗前能否独立值班，再安排交接。'},
    {question:'员工绩效和重点工作进展如何？',source:'入职记录、2023—2025 年度考核、所重点工作分工与验收台账、研发工单、合同与财务月报、调研成果登记',records:[
      ['重点工作','48 项中 36 项验收，到期 38 项','本部牵头 10 项、验收 8 项。灾备演练和产区调研延期，另 10 项未到期'],
      ['跨单位协作','14 项中 11 项验收','按牵头单位去重，协作部门不重复记项目'],
      ['飞创交付','二季度 15 天 → 三季度 12 天','各 50 项同类需求，等待开发 5 → 3 天，首次通过 43 → 46 项，86% → 92%'],
      ['飞创上线','应上线 16 项，已上线 15 项','客户报表改版等待接口重测，单列跟踪'],
      ['飞泰签约','44 → 48 份，3,000 → 3,720 万元','老客户贡献增量 540 万元，新客户 180 万元'],
      ['飞泰营收','2,800 → 3,360 万元','同比增长 20%，其中往年合同 2,080 万元、本年合同 1,280 万元'],
      ['调研成果','完成 42 项，获奖 8 项，采纳 16 项','获奖成果中 5 项已采纳、3 项尚未采用。另有 11 项未获奖成果已采纳'],
      ['持续表现',fmt(ratings.complete)+' 人三年记录完整',ratings.excellent+' 人连续三年优秀，'+ratings.good+' 人连续三年良好及以上'],
      ['新人表现',ratings.newcomers+' 人加入集团不超过三年，'+ratings.rated+' 人已参评',ratings.newExcellent+' 人获过优秀，'+ratings.newGood+' 人至少一次良好及以上，'+unrated+' 人尚无考核记录']
    ],limit:'良好及以上包含优秀。新人按首次加入集团的时间统计，内部调动不重算。调研获奖和业务采纳有重合，不能相加。'},
  ],
  dept:[
    {question:'四个组如何协作，年轻骨干能否独立牵头？',source:'部门名单、任务分工、重点工作验收单',records:[
      ['专业分工','一线 44 人、技术管理 8 人','交易运行 20 人、基础设施 14 人、灾备保障 10 人'],
      ['人员构成','40 岁以下 16 / 52 人','占 30.8%，比集团低 20.8 个百分点，其中骨干 12 人'],
      ['学历与院校','硕士 33 人、博士 4 人','有名校经历 37 人，与硕博重合 30 人'],
      ['跨组任务','6 项中 4 项跨组','设备更新由基础设施组负责更换，运行组验证交易功能'],
      ['年轻骨干','上年牵头 2 项，今年 4 项','链路扩容、网关升级、告警优化均已验收，设备更新已完成 8 / 10 台'],
      ['运行保障','连续 11 个月无重大故障','到期 5 项验收 4 项，灾备演练因通信线路复测延期']
    ],limit:'尚未验收的设备更新要核对同时投用和故障恢复，不能仅按已更换台数认定完成。'},
    {question:'一线增加了谁，关键岗位是否有人接替？',source:'人员异动单、年度晋升批复、岗位交接表',records:[
      ['人员变化','50 → 52 人','新入职 2 人，交流到岗 1 人，调出 1 人'],
      ['新增去向','一线 41 → 44 人','张晨到交易运行、刘洋到基础设施，交流人员到灾备保障'],
      ['管理组','9 → 8 人','调出 1 人，因此一线增加 3 人而部门净增 2 人'],
      ['年度晋升','4 人','一线 3 人，管理组 1 人，按年度批次统计'],
      ['退休安排','未来一年 2 人','设备维护已有接替人，陈岳预计 2027 年 5 月退休'],
      ['交接验证','2 人可独立巡检','郑莹练过备用系统切换，薛晴练过交易结果核对，尚无人独立主持恢复']
    ],limit:'补充人手不代表能独立指挥灾备恢复。先在演练中分别验证两名学员的判断和组织能力。'},
    {question:'哪些能力已经通过运行和交付验证？',source:'运行记录、操作工单、年度考核、成果应用登记',records:[
      ['业务保障','2 次高峰运行平稳','1—11 月无重大故障，高峰未请外部人员应急接管'],
      ['组织绩效','良好 → 优秀 → 优秀','按 2023—2025 年部门年度考核，2026 年尚未公布'],
      ['持续表现','44 人三年记录完整','5 人连续三年优秀，3 人首次牵头。周远航负责的网关升级和行情链路扩容已验收，林沐负责的设备更新完成 8 台。2 人持续中低绩效'],
      ['跟岗培养','9 人 → 11 人能独立变更','原有员工 2 人各完成 2 次，4 次均一次通过'],
      ['成果应用','8 项，同类部门中位数 4 项','已使用 5 项、试用 2 项、待评审 1 项。2 项规则由其他部门采用'],
      ['应用效果','首个试用部门跟踪 4 周','无效告警减少 62 次，核对减少 9 小时，仍需核查漏报']
    ],limit:'常规变更和重大故障处置所需能力不同。后者仍需通过指挥整场演练验证。'}
  ]
}

type WorkRole={main:string;partner:string;steps:Row[];test:string;output:string;impact:string;check:string}
const assignments:Record<string,WorkRole>={
  'staff-mu':{main:'制定更换方案，带队投用 10 台核心设备',partner:'交易系统运行组核对交易功能，许嘉编制检查表',
    steps:[['首批更换','导师陪同完成 3 台','通电、连接检查通过'],['第二批','林沐主持更换 5 台','5 台均通过检查'],['12 月 20 日','计划同时投用最后 2 台','投用前确认原设备可恢复']],
    test:'前两批未发生故障，恢复原系统尚需在测试环境主持一次演练。',output:'逐台连接检查方法',impact:'林沐提出核对方法，许嘉制作检查表，最后一批投用方案已采用。',check:'最后两台要同时投用，沿用逐台检查后，故障能否快速定位仍待验证。'},
  'staff-jia':{main:'7 月接任部门负责人，统筹 4 个专业组共 52 人',partner:'向周明远汇报，项目负责人承担具体实施与交付',
    steps:[['7 月','管理范围由一个组扩大到全部门','年度目标在接任前已确定'],['11 月 28 日','网关验收，灾备演练延期','到期 5 项验收 4 项，协调通信线路复测'],['12 月 4 日','核对线路和替班安排','确认 12 月 6 日能否演练']],
    test:'两名员工已独立完成 4 次变更。日常带教已有结果，重大故障指挥接续还需验证。',output:'首次带队与跟岗培养',impact:'3 人首次牵头、2 人交付。周远航负责网关升级，林嘉宁协调跨组资源。',check:'接任后安排的首次带队任务中，剩余一项是最后 2 台设备投用。'},
  'staff-zhou':{main:'从参与版本检查转为牵头交易网关升级',partner:'方宁做性能测试，高帆协调业务验证',
    steps:[['方案评估','周远航确定切换和恢复步骤','评审通过后进入联调'],['上线前','主持恢复演练','周远航发出操作指令，同事执行并核对结果'],['11 月 28 日','交易网关升级验收','下单、撤单、成交回报通过']],
    test:'已有主持切换的记录，性能测试由方宁负责。仍需对照相近交易量下的响应时间。',output:'交易网关升级与操作手册',impact:'周远航主导切换并整理步骤，组内手册已收录。业务人员完成验收。',check:'操作步骤已经写进手册，尚无其他工程师独立完成整套切换的记录。'},
  'staff-gao':{main:'交易系统运行值守，兼任演练协调人',partner:'灾备组决定切换与恢复，业务人员实际完成测试',
    steps:[['11 月 28 日','协调网关升级验证','周远航负责上线，高帆组织交易功能核对'],['补充测试','发现撤单后订单状态未核对','业务人员补测通过，检查项纳入演练清单'],['12 月 6 日','拟协调备用系统测试','13—17 时值守与 14—16 时演练重叠 2 小时']],
    test:'常见告警可独立处理。跨系统故障时由灾备组切换，高帆协调业务核验。',output:'撤单后订单状态补测',impact:'高帆发现遗漏，业务人员补测通过，该项已列入下一次演练。',check:'撤单状态检查已用于网关升级，12 月 6 日还需在备用系统上验证。'},
  'staff-li':{main:'承担交易线路夜间监测、异常上报和交班',partner:'工程师定位并修复，白班同事跟踪未完事项',
    steps:[['夜间值守','9 个夜班，9 份交班获确认','两次告警都在规定时间上报'],['首次告警','按清单排除误报','独立核对监测结果'],['线路中断','协助工程师核对恢复前后记录','移交白班继续观察']],
    test:'已能识别常见误报。线路恢复只协助核对过，下一次先在测试环境独立操作。',output:'夜间异常有记录、有接手人',impact:'两次异常交接均明确进度与接手人，48 小时内未重复报障。',check:'两次夜间异常交接均有后续处理记录，下一班可以直接接续处理。'},
  'staff-yue':{main:'负责灾备技术判断与交易恢复指挥，预计 2027 年 5 月退休',partner:'技术组切换系统，业务人员验证交易结果，陈岳汇总结果作恢复判断',
    steps:[['历次升级','检查备用系统并组织异常处置','两名学员已能独立巡检'],['11 月 28 日','切换演练因通信线路复测延期','12 月 4 日前确认复测结果'],['12 月 6 日','复测通过后安排演练','记录学员能独立判断和仍需指导的环节']],
    test:'陈岳能独立指挥故障恢复。两名学员已能巡检，尚未独立带队恢复过交易。',output:'应急处置指南和交接清单',impact:'郑莹练习备用系统切换，薛晴练习核对交易结果。两人均能独立巡检。',check:'交接清单已用于两名学员的日常巡检，指挥恢复交易仍需陈岳到场。'},
  'staff-zhang':{main:'11 月新入职，跟随导师做开市前检查',partner:'导师负责值班决策和异常处理，暂不独立排班',
    steps:[['跟岗','参加 3 次开市准备','观摩告警上报流程'],['首次模拟巡检','导师逐项提示','完成环境和日志核对'],['第二次模拟巡检','只在交班时需要提示','尚未独立上报告警']],
    test:'环境和日志已能在练习中独立核对。告警上报只观摩过，尚无独立操作机会。',output:'为交接表补充下一位接手人',impact:'张晨提出建议，导师在培训模板中采用。',check:'交接表现在要求写明下一位接手人，改进仅在培训中使用。'}
}
// Every radar axis refers to a specific task or to the exact limit of the recorded exercise.
const skillRecords:Record<string,Record<string,string>>={
  'staff-mu':{设备选型:'按现网容量核对候选设备规格',到货验收:'逐台核对型号、端口及通电结果',分批更换:'主持第二批 5 台更换，连接检查全部通过',组织投用:'与运行组共同确认交易功能',故障恢复:'观摩过切回原设备，尚未主持恢复'},
  'staff-jia':{工作分解:'明确 6 项重点工作的牵头组和配合组',协调资源:'为网关升级协调测试人员与上线时间',培养骨干:'安排 3 人首次牵头，已有 2 项验收',跨组交接:'与灾备组共同安排两名学员跟岗',应急演练:'协调线路复测，切换由灾备组指挥'},
  'staff-zhou':{版本评估:'评估网关升级对下单和撤单的影响',方案编写:'制定切换顺序和恢复旧版的条件',切换组织:'主持 11 月 28 日网关升级，验收通过',性能测试:'方宁负责压测，周远航配合核对结果',恢复旧版:'演练中发出指令，同事执行并核对'},
  'staff-gao':{开市检查:'开市前核对交易通道和委托状态',运行监测:'值守时跟踪订单和成交回报',告警处置:'能按预案处理常见交易告警',业务协调:'组织业务人员补测撤单后的订单状态',跨组演练:'负责业务核验，系统切换由灾备组执行'},
  'staff-li':{夜间巡检:'11 月完成 9 班夜间线路检查',异常识别:'按清单排除误报，识别线路中断',上报交班:'2 次按时上报，9 份交班记录均获确认',恢复连接:'工程师恢复连接，李安核对线路状态',系统切换:'仅跟随学习，未实际操作切换'},
  'staff-yue':{故障判断:'根据故障范围判断是否需要启用备用系统',启用备用系统:'负责切换决策并发出操作指令',交易恢复:'汇总业务验证结果，判断能否恢复交易',组织演练:'分配切换、交易验证和恢复确认任务',带教实操:'带教郑莹、薛晴，两人可独立巡检'},
  'staff-zhang':{环境核对:'第二次模拟巡检无需提示即可核对环境',日志检查:'独立完成模拟日志核对，未正式值班',交班说明:'在导师提示下说明待跟进事项',异常上报:'观摩过告警上报，尚未独立操作',单独值班:'入职首月，未安排独立夜班'}
}
const labels:Record<string,string[]> = {
  group:['两项延期','研发交付提速','对外签约增长','获奖增多','商务运营负荷高'],
  dept:['交易运行稳定','年轻骨干带队','3人持续高负荷','联调出差多','灾备接替待验证'],
  'staff-gao':['补测获采纳','兼岗时间冲突','加班逐月增加'],
  'staff-mu':['首次带项目','应急处置待验证','兼顾日常保障'],
  'staff-jia':['接任后运行平稳','骨干独立带队','带教见效','排班待调整'],
  'staff-zhou':['首次牵头交付','高峰待验证','上线月负荷上升'],
  'staff-yue':['应急指挥骨干','交接待验证','年假两次推迟'],
  'staff-li':['夜班交接完整','能独立排误报','夜班集中'],
  'staff-zhang':['巡检进步','建议获采用','告警待练习']
}
const extras:Record<string,string[][]>={
  group:[['业务技术为主','硕博近四成','名校经历三成'],['稳步增员','退休集中'],['调研采纳增多'],['负荷上升','反复延休','联调调研居多']],
  dept:[['一线技术超八成','硕博超七成'],['交接待验证'],['连续两年优秀','成果跨部门采用'],['两人延休']],
  'staff-mu':[['设备更新牵头人'],['年度晋升','分批投用'],['独立选型'],['制定验收方案'],['负荷上升']],
  'staff-jia':[['新任负责人'],['跨组统筹'],['培养骨干'],['两项已交付'],['管理带教过半']],
  'staff-zhou':[['首次牵头升级'],['参与全过程'],['独立组织上线'],['网关升级验收'],['阶段性高负荷']],
  'staff-gao':[['运行值守','兼任演练协调','兼岗时间冲突'],['熟悉交易测试'],['独立值守'],['补测获采纳'],['连续高负荷']],
  'staff-li':[['夜间值守'],['协助线路恢复'],['恢复待练习'],['告警上报及时'],['连续高负荷']],
  'staff-yue':[['临近退休','灾备技术骨干'],['演练改期'],['独立应急处置'],['带教两人'],['连续高负荷']],
  'staff-zhang':[['本月入职'],['跟岗学习'],['告警待练习'],['培训表已更新'],['仅有首月记录']]
}
export function decorate(r:Reading,id:string,alternate:boolean):Reading{
  const tags=alternate&&id==='dept'?['两项待完成','带教见效','一线增加3人','3人持续高负荷','联调出差多']
    :alternate&&id==='group'?['两项延期','研发交付提速','往年合同贡献六成','调研采纳增多','商务运营负荷高']:labels[id]
  const lead=r.lead.map((p,i)=>({...p,tag:tags[i]}))
  const important=[...tags]
  if(id==='group')important.splice(3,0,'业务技术为主')
  if(id.startsWith('staff-'))important.unshift(r.tags[0])
  if(id==='dept')important.splice(2,0,'连续两年优秀')
  if(id==='staff-gao')important.unshift('连续高负荷')
  const uniq=(a:string[])=>[...new Set(a)]
  const dimensions=r.dimensions.map((d,i)=>{
    const signals=subject(id).lead.flatMap((p,j)=>p.index===i?[labels[id][j]]:[])
    if(id==='dept')signals.push(['两项待完成','一线增加3人','带教见效','联调出差多'][i])
    if(id==='group'&&i===2)signals.unshift(continuousTag,newcomerTag,'调研采纳增多')
    const focus=uniq([...signals,...extras[id][i],...d.tags].filter(tag=>
      !['兼顾值守和演练','加班逐月增多','持续高负荷','灾备交接中','交接待验证'].includes(tag)||id==='staff-yue'&&tag==='交接待验证'))
    if(i===r.dimensions.length-1){
      const series=work(id),end=series.at(-1)!
      const high=id.startsWith('staff-')&&series.length===3&&series.every((m,k)=>m.days>0&&m.hours/m.days>=8.5&&(!k||m.month===series[k-1].month+1))
      const rising=id.startsWith('staff-')&&series.length===3&&series.every((m,j)=>!j||m.month===series[j-1].month+1&&m.ot>series[j-1].ot)
      if(high)focus.push('连续高负荷')
      if(rising)focus.unshift('加班逐月增加')
      const statement='【11 月折算】'+fmt(end.hours)+' 小时 ÷（'+fmt(end.days)+' 人日 × 7 小时）= '+end.rate.toFixed(1)+'%。'
      const comparison=id.startsWith('staff-')?'11 月饱和度 *'+end.rate.toFixed(1)+'%*，'+(end.rate===119?'与部门持平':'比部门'+(end.rate>119?'高 ':'低 ')+Math.abs(end.rate-119).toFixed(1)+' 个百分点')+'。':''
      return {...d,tags:uniq(focus),summary:comparison+d.summary,proof:[statement,...d.proof]}
    }
    return {...d,tags:focus,proof:[...d.proof]}
  })
  return {...r,lead,dimensions,tags:uniq(important),colors:{},date:period}
}

// Reuse the paired rows in the native monthly charts too. Never mutate a cached snapshot
// or alter its transport version/date, which are used by the host's compatibility check.
export function monthlyProfile(x:Data,id?:string):Data {
  if(!id||!x.facts?.months)return x
  const group=id==='group',dept=id==='dept'
  const rows=work(id)
  const months=rows.map(m=>{
    const key='2026-'+String(m.month).padStart(2,'0')
    const raw=x.facts!.months.find(v=>v.月份===key)
    const fields={...raw,月份:key,工作日:m.days,工时:m.hours,人数:1}
    if(group||dept){
      const series=monthly[group?'group':'dept']
      fields.人数=series[0].values[m.month]
      const visits=group?monthly.group[2].values[m.month]:[6,10,8][m.month-9]
      const leave=m.month===11?absence[id].reduce((n,row)=>n+row[1],0):m.month===10?(group?803:29):raw?.休假
      return {...fields,出差次数:visits,休假:leave,年假:m.month===11?absence[id][0][1]:undefined,
        项目:dept&&m.month>=10?(m.month===11?3100:3260.5):raw?.项目}
    }
    return {...fields,核准加班:m.ot,...(m.month===11?{休假:0,年假:0,出差次数:id==='staff-mu'?1:0}:{})}
  })
  return {...x,facts:{...x.facts,months}}
}

function taskBasis(id:string,index:number):Basis {
  const r=subject(id), employee=assignments[id]
  if(index===r.dimensions.length-1){
    const series=work(id)
    const records:Row[]=series.map(m=>[m.month+' 月 · '+m.rate.toFixed(1)+'%',fmt(m.hours)+' 小时 / '+fmt(m.days)+' 人日',
      employee?'核准加班 '+m.ot+' 小时':'日均 '+(m.hours/m.days).toFixed(2)+' 小时'])
    if(employee){
      records.push(['工作去向',r.effort!.map(([k,v])=>k+' '+v+'%').join('，'),r.dimensions[index].proof[1]],
        ['本月对比','部门 119.0%，集团 118.5%',series.length===1?'仅首月，不判断趋势':'以同月有效工作日折算'])
      if(id==='staff-gao')records.push(['12 月 6 日','值班 13—17 时，演练 14—16 时','重叠 2 小时，替班人选尚未确定'])
      if(id==='staff-li')records.push(['11 月排班','夜间值守 9 班，9 次交班确认','夜班是排定工时，与加班分开统计'])
      if(id==='staff-yue')records.push(['年假安排','同一笔年假两次推迟','应急指挥尚无可独立替班的人选'])
      if(id==='staff-jia')records.push(['部门排班','陈岳延休、高帆兼岗冲突、李安夜班集中','按岗位分配替班，避免继续集中到同一批人'])
    }else if(id==='dept')records.push(
      ['环比变化','有效工时增加 1,703.26 小时','人日增加 188，折算饱和度比上月高 2.3 个百分点'],
      ['工时去向','保障 4,600，项目 3,100，其他 1,144.21 小时','保障增加 1,420，项目减少 160.5，其他增加 443.76 小时'],
      ['人员分布','高负荷 8 人、中等 38 人、较低 6 人','陈岳、高帆、李安连续 3 个月日均达到 8.5 小时'],
      ['出差安排','10 月 10 人次 18 人天 → 11 月 8 人次 22 人天','测试 18 人天，其中备用系统 12 人天、网关 6 人天，设备验收和协调各 2 人天'],
      ['休假安排','13 人休假 36 人天，环比增加 7 人天','长期病假、丧假各 1 人，另有 2 人推迟休假'])
    else records.push(
      ['机构比较','商务运营 119.6%，比集团高 1.1 个百分点','平均下班 18:44，比集团晚 24 分钟'],
      ['轮休保障','39 人连续 3 个月日均达到 8.5 小时','商务运营 10 人，其中 3 人已两次推迟年假'],
      ['差旅去向','250 人出差 287 人次，环比多 88 人次','联调上线和调研合计 202 人次，占 70.4%'],
      ['休假安排','342 人休假 864 人天，较上月多 61 人天','17 人延休，5 人已推迟两次。长期病假 9 人、丧假 6 人'])
    return {question:employee?'投入是否持续偏高，下一段任务排得下吗？':'负荷变化集中在哪里，哪些工作可以调整？',
      source:'工时月报、排班表、加班审批与差旅休假登记',records,
      limit:'折算饱和度 = 有效工时合计 ÷（有效人日合计 × 7 小时）。排班、审批加班与出差分别核对，不把折算差额当作加班。'}
  }
  if(!employee)return org[id][index]
  const d=r.dimensions[index],steps=employee.steps
  if(index===0)return {question:'主责是什么，哪些事项还要和他人配合？',source:'在岗登记、任职分工、任务安排',
    records:[['所在组织',r.info[0],r.info.slice(1).join(' · ')],['当前主责',employee.main,employee.partner],['近期事项',steps.at(-1)![1],steps.at(-1)![2]]],limit:d.next}
  if(index===1)return {question:'从参与到负责，真正独立做过哪些环节？',source:'任务分工、实施日志、交付与演练记录',records:steps,limit:d.next}
  if(index===2)return {question:'哪些环节可独立承担，哪些仍需搭档？',source:'操作验收单、训练记录、项目分工',
    records:r.skills!.map(([k,v])=>[k,['暂无记录','跟随学习','协作完成','独立完成'][v],
      skillRecords[id][k]]),limit:employee.test}
  return {question:'哪些结果可归于个人，应用后改变了什么？',source:'个人交付记录、验收回执、成果应用登记',
    records:[['个人贡献',employee.output,employee.impact],['成果记录','贡献与分工',plain(d.proof[0])],['后续核对','应用效果',employee.check]],limit:d.next}
}

export function assessment(id:string,index:number,r?:Reading):Basis {
  const base=taskBasis(id,index),e=r?.employee
  if(!e)return base
  const rows=base.records
  if(index===0)return {...base,question:'学了什么专业，在哪些岗位上用过？',source:'教育经历、'+base.source,
    records:[...e.records,...rows.slice(1,2)]}
  if(index===1)return {...base,source:'任职履历、'+base.source,records:[...e.milestones,...rows]}
  if(index===2&&r.review){
    const v=r.review
    return {question:'哪些表现得到认可，不同评价人看法有何差异？',source:v.source,limit:v.rule,
      records:[...v.records,...v.comments,...e.qualifications,...rows]}
  }
  if(index===2)return {...base,source:(e.feedback.length?'分角色反馈、':'')+'资格档案、培训登记、'+base.source,records:[...e.qualifications,...rows,...e.feedback]}
  if(index===3)return {...base,question:r.name+'的历年绩效有什么变化，哪些成果已投入使用？',
    source:'年度考核、奖励表彰、'+base.source,
    records:[...e.performance.rows,...e.awards,...rows]}
  return {...base,records:[...rows,['出差与休假',id==='staff-mu'?'设备验收 1 次，2 天':'本月无出差',
    id==='staff-yue'?'本月未休假，年假已两次推迟':'本月未休假']]}
}

export function answerFor(r:Reading,index:number,text:string):string[]{
  if(/人员状态|在岗率|在岗人数|目的地|出差.*(去哪|哪里|城市)|差旅地图/.test(text)){
    const q=/人员状态|在岗率|在岗人数/.test(text)?'统计人员状态':(/累计|年内|今年/.test(text)?'年内':'本月')+'出差去了哪里？'
    const answer=r.questions.find(([s])=>s===q)?.[1]
    if(answer)return [answer]
  }
  const review=reviewAnswer(r.review,text)
  if(review)return review
  const reply=r.employee&&employeeAnswer(r.employee,text)
  if(reply)return reply.map(plain)
  if(r.employee&&/360|上级评价|同级评价|下级评价/.test(text))return ['本轮暂无可展示的分组评价。']
  const entry=scenarios.find(s=>s.name===r.name)!
  const workIndex=r.dimensions.length-1
  const idx=/工时|加班|负荷|出差|休假|饱和度|排班|值班/.test(text)?workIndex:index
  const d=r.dimensions[idx],a=assessment(entry.id,idx,r)
  const match=r.questions.find(([q])=>q===text)
  if(match)return [plain(match[1])]
  const pay=work(entry.id)
  if(/高负荷|投入较高/.test(text)&&entry.id==='dept')return [plain(d.summary),a.records[5][2],'陈岳 148.6%、高帆 145.2%、李安 138.7%。分别核查年假替班、兼岗冲突和夜班间隔。']
  if(/加班/.test(text)&&entry.id.startsWith('staff-'))return [pay.map(m=>m.month+' 月核准加班 '+m.ot+' 小时').join('，')+'。',plain(d.summary),d.next]
  return [plain(d.summary),...a.records.filter(row=>row.some(s=>text.includes(s.slice(0,2)))).map(row=>row.join(' · ')),a.limit]
}

export function topicIndex(r:Reading,topic:string){
  const staff=r.dimensions.length===5
  if(/投入|出差/.test(topic))return r.dimensions.length-1
  if(/能力培养/.test(topic)||r.review&&topic.includes('360'))return 2
  if(/岗位经历|接续|编制/.test(topic))return 1
  if(/考核|绩效|重点工作/.test(topic))return staff?3:2
  return 0
}

// The secondary canvas and its drill-downs must use the same facts as the assessment.
export function evidenceReport(id:string,r:Reading,topic:string):Insight{
  const i=topicIndex(r,topic),last=r.dimensions.length-1,all=topic==='全景'
  const logs=work(id),end=logs.at(-1)!,prev=logs.at(-2)
  const record=(n:number)=>assessment(id,n,r)
  const card=(n:number,title:string,value:string,unit:string,caption:string,series?:number[]):Indicator=>({
    title,value,unit,caption,tab:n+1,series,details:[...record(n).records.map((row,j)=>series&&j<series.length?'2026-'+String(logs[j].month).padStart(2,'0')+'　'+row.slice(1).join('　'):row.join('　')),...r.dimensions[n].proof.map(plain),record(n).limit]
  })
  const rate=card(last,'折算饱和度',end.rate.toFixed(1),'%','11 月 · 每日 7 小时',logs.map(m=>m.rate))
  const total=card(last,'11 月有效工时',fmt(end.hours),'小时',prev?'较上月'+(end.hours>prev.hours?'增加':'减少')+fmt(Math.abs(end.hours-prev.hours))+' 小时':'首月记录',logs.map(m=>m.hours))
  if(prev&&end.hours!==prev.hours)total.direction=end.hours>prev.hours?'up':'down'
  const points=all?r.lead:r.lead.filter(p=>p.index===i)
  const found=(n:number)=>{
    const d=r.dimensions[n]
    return {title:d.name,text:plain(d.summary),basis:card(n,d.name,d.tags[0],'',record(n).source)}
  }
  const a=record(i)
  const lines=all?r.dimensions.map(d=>d.name+'　'+plain(d.summary)):
    topic==='近期变化'?r.lead.map(p=>plain(p.text)):
    [a.question,...a.records.filter(row=>topic!=='出差与调配'||/出差|差旅|休假/.test(row[0])).map(row=>row.join('　')),a.limit]
  if(topic.includes('360')&&r.employee){
    if(r.review)lines.unshift(plain(r.employee.performance.summary),plain(r.review.summary),r.review.next)
    else lines.push(...answerFor(r,2,'360 反馈'))
  }
  const items=points.map(p=>card(p.index,p.title,p.cue,'',p.tag??''))
  const highlights=all||i===last?[rate,total,...items.filter(p=>p.tab!==last+1).slice(0,2)]:
    items.length?items:[found(i).basis]
  return {lines,cards:highlights,notice:'',pros:[found(all?2:i)],changes:[found(all?1:i)],watch:[found(all?last:i)],
    charts:all||i===last?[{...total,title:'月度有效工时'},{...rate,title:'月度折算饱和度'}]:[]}
}

export function workPlot(id:string,question?:string):InsightPlot {
  const months=work(id)
  if(id.startsWith('staff-')&&question?.includes('部门')){
    const actual=months.at(-1)!.rate,dept=work('dept').at(-1)!.rate
    return {title:subject(id).name+'与信息科技二部的饱和度',unit:'%',period:'2026 年 11 月',
      rows:[{label:subject(id).name,value:actual},{label:'信息科技二部',value:dept}],
      note:actual===dept?'与部门持平。':'个人比部门'+(actual>dept?'高':'低')+Math.abs(actual-dept).toFixed(1)+' 个百分点。核准加班按审批记录另计。'}
  }
  if(id==='dept'&&question?.includes('对照'))return {title:'信息科技二部的工时饱和度对照',unit:'%',period,
    rows:[{label:'信息科技二部',value:119},{label:'同类科技部门',value:121.6},{label:'集团整体',value:118.5}],note:'部门比集团高 0.5 个百分点，比同类科技部门低 2.6 个百分点。'}
  return {title:subject(id).name+'的工时饱和度对照',unit:'%',period:'2026 年 11 月',
    rows:months.map(m=>({label:m.month+' 月',value:m.rate,detail:fmt(m.hours)+' 小时 / '+m.days+' 人日'})),
    note:plain(subject(id).dimensions.at(-1)!.summary)}
}
