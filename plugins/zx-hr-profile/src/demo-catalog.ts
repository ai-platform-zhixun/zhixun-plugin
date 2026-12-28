import { groupMonth, groupLoad, teamLoad, priority, techMonth } from './personnel-rollup.ts'
/** Curated portrait examples. No employee identifiers, model client or persistent storage. */
import ratings from './group-performance.json' with { type: 'json' }
import {portraitRecipe,type Theme,type PortraitKey} from './portrait-tags.ts'
export type Topic=Theme|PortraitKey
export type Degree = '硕士及以上' | '仅硕士' | '仅博士'
export const meanings=['事实','达标','关注','预警'] as const
export type Meaning=typeof meanings[number]
export type Stage = {
  meaning?:Meaning; unit?:'%'|'人'|'项'; trigger?:string
  name:string; target:'组织'|'员工'; method:'条件判定'|'数值计算'|'组合判定'|'AI 提取'|'画像摘录'
  source:string; fields:string[]; rule:string; refs:number[]
}
export type Story = {
  subject:string; values:string[]; evidence:string[]; finding:string; advice:string
}
export type Scenario = { title:string; topic:string; period:string; question:string; stages:Stage[]; stories:Story[] }
export const group='全集团', dept='信息科技二部'
export const degreeOptions:Degree[]=['硕士及以上','仅硕士','仅博士']
export const topics:Theme[]=['education','performance','load','handover','application']
export const isOrg=(v:string)=>v===group||v===dept

function degreeStory(subject:string,total:number,masters:number,doctors:number,degree:Degree):Story {
  const n=degree==='仅博士'?doctors:degree==='仅硕士'?masters:masters+doctors
  const share=(100*n/total).toFixed(1)+'%'
  return {subject,values:[n+' 人',share],evidence:[
    '硕士 '+masters+' 人，博士 '+doctors+' 人。按最高学历每人只计一次。',
    '在册 '+total.toLocaleString('en-US')+' 人，'+n+' ÷ '+total+' × 100% = '+share],
    finding:subject+'在册人员中，按“'+degree+'”口径统计有 '+n+' 人，占 '+share+'。',
    advice:'按岗位序列拆分后再讨论人员配置。学历描述教育背景，不能单独判断岗位胜任力。'}
}

export function scenario(key:Topic,degree:Degree='硕士及以上'):Scenario {
  const extra=portraitRecipe(key)
  if(extra)return extra
  if(key==='education')return {
    title:'学历结构',topic:'人员结构',period:'在册基准日',question:'不同组织的高学历人员占比是多少？',
    stages:[
      {name:'高学历',target:'员工',method:'条件判定',source:'教育经历',fields:['员工编号','最高学历','毕业日期'],rule:'取基准日前已毕业的最高学历，范围为'+degree+'。未登记时保留资料不足。',refs:[]},
      {name:'高学历人员占比',unit:'%',target:'组织',method:'数值计算',source:'在册花名册',fields:['员工编号','行政归属','在册状态'],rule:'部门或集团内命中人数 ÷ 同范围在册人数。兼岗员工只按行政归属计一次。',refs:[0]},
    ],
    stories:[degreeStory(group,1532,523,70,degree),degreeStory(dept,52,33,4,degree),
      ...[['高帆','工商管理硕士'],['周远航','工程硕士'],['张晨','理学学士']].map(([subject,diploma])=>{
        const hit=degree!=='仅博士'&&diploma.endsWith('硕士')
        return {subject,values:[hit?'命中':'未命中'],evidence:['教育经历 · '+diploma],
          finding:subject+'的教育记录为'+diploma+'，'+(hit?'符合':'不符合')+'“'+degree+'”口径。',advice:'仅说明教育背景，任职表现需结合工作记录判断。'}
      })]
  }
  if(key==='performance')return {
    title:'骨干培养与交付',topic:'绩效发展',period:'2023—2025 年考核 · 2026 年项目',question:'持续优秀的员工开始独立带队了吗？',
    stages:[
      {name:'持续高绩效',meaning:'达标',target:'员工',method:'条件判定',source:'年度考核',fields:['员工编号','考核年度','考核等级'],rule:'2023、2024、2025 年均为优秀。缺少任一年记录时列为资料不足。',refs:[]},
      {name:'优秀骨干首次带队',meaning:'关注',target:'员工',method:'组合判定',source:'重点项目',fields:['牵头人','首次牵头日期','项目级别'],rule:'持续高绩效且本年度首次牵头所重点工作。参与和协作不计为牵头。',refs:[0]},
      {name:'首次带队已交付',meaning:'达标',target:'员工',method:'组合判定',source:'项目验收',fields:['项目编号','牵头人','验收状态'],rule:'首次带队任务已验收。按牵头人去重，不以分项完成代替项目验收。',refs:[1]},
      {name:'骨干带队交付率',unit:'%',target:'组织',method:'数值计算',source:'在册花名册',fields:['行政归属','员工编号'],rule:'首次带队已交付人数 ÷ 优秀骨干首次带队人数。分母为零时不计算。',refs:[1,2]},
    ],
    stories:[
      {subject:group,values:[`${ratings.excellent} 人`,'18 人','15 人','83.3%'],evidence:[`${ratings.complete.toLocaleString('zh-CN')} 人有完整三年考核，${ratings.excellent} 人连续优秀。`,'其中 18 人今年首次牵头。','其中 15 人负责的项目已验收。','15 ÷ 18 = 83.3%'],finding:`${ratings.excellent} 名连续优秀员工中，18 人首次带队，15 人已交付。`,advice:'对已交付者可考虑扩大同类职责。其余 3 人尚无完整结果，暂不据此下调评价。'},
      {subject:dept,values:['5 人','3 人','2 人','66.7%'],evidence:['在册 52 人，44 人三年考核完整，5 人连续优秀。','其中 3 人本年首次牵头。','网关升级与行情链路扩容已验收，设备更新已完成 8 台。','2 ÷ 3 = 66.7%'],finding:'5 名连续优秀员工中，3 人首次带队，2 人已交付。林沐负责的设备更新还有 2 台待投用。',advice:'两人已有带队交付记录，可纳入同类任务负责人选。林沐保留现有授权，待整体验收后再评估。'},
      {subject:'周远航',values:['命中','命中','命中'],evidence:['2023—2025 年连续优秀，2025 年 94.5 分。','首次牵头交易网关升级。','网关升级通过验收，组织完成版本切换。'],finding:'周远航已经从参与技术工作走到独立牵头交付。',advice:'可纳入同类升级工作的负责人选。首次交付尚不足以证明能长期统筹多个专业组。'},
      {subject:'林沐',values:['命中','命中','未命中'],evidence:['2023—2025 年连续优秀，2025 年 94.1 分。','首次牵头核心设备更新。','10 台已完成 8 台，项目尚未整体验收。'],finding:'林沐已承担带队责任，设备更新尚在推进。',advice:'维持当前授权，整体验收后再评估扩大职责。尚未完工不等于带队失利。'},
      {subject:'林嘉宁',values:['命中','待核对','待核对'],evidence:['2023—2025 年连续优秀。2026 年 7 月接任部门负责人。','部门有 3 名骨干首次牵头，林嘉宁负责跨组协调。','团队已有两项验收，不计作个人首次带队交付。'],finding:'林嘉宁的连续优秀来自到任前。评价接任后的带队表现，需要另看跨组协作与骨干培养。',advice:'任内评价以跨组协作和人员培养成效为主，团队交付与个人贡献分开认定。'},
      {subject:'张晨',values:['资料不足','资料不足','资料不足'],evidence:['2026 年 11 月入职，尚无本单位完整年度考核。','缺少连续考核依据。','上游资料不足。'],finding:'张晨尚未完成首个考核周期，暂不参与连续绩效判断。',advice:'暂不参加连续优秀比较，首个考核周期以岗位要求和实际贡献为准。'},
    ]
  }
  if(key==='load') return {
    title:'连续高负荷与排班',topic:'工作投入',period:'2026 年 9—11 月',question:'高负荷集中在哪些人，排班应该怎样调整？',
    stages:[
      {name:'月日均工时',trigger:'均 ≥ 8.5 小时',target:'员工',method:'数值计算',source:'月度工时',fields:['月份','实际工时','有效工作日'],rule:'个人当月实际工时 ÷ 有效工作日。工作日为零时不计算。',refs:[]},
      {name:'持续高负荷',meaning:'预警',target:'员工',method:'条件判定',source:'月度工时',fields:['月份','员工编号'],rule:'连续 3 个完整月，每月有效工作日不少于 10 天，日均工时均达到 8.5 小时。缺月不作连续判断。',refs:[0]},
      {name:'持续高负荷人数',unit:'人',target:'组织',method:'数值计算',source:'在册花名册',fields:['行政归属','员工编号'],rule:'按行政归属对持续高负荷员工去重计数。结合班次和请假记录核对。',refs:[1]},
    ],
    stories:[
      {subject:group,values:['逐月核对','连续 3 月',groupMonth.sustained+' 人'],evidence:['9—11 月逐人核对有效工时和工作日。','每月均达到 8.5 小时。',groupLoad+priority],finding:groupLoad+priority,advice:'优先把调配资源投向持续高负荷与反复延休并存的岗位，短期压力不直接转为常设编制。'},
      {subject:dept,values:['逐月核对','连续 3 月',techMonth.sustained+' 人'],evidence:['9—11 月各月日均工时均达到阈值。','陈岳、高帆、李安连续命中。',teamLoad],finding:teamLoad+'连续三个月的是陈岳、高帆、李安。',advice:'三人持续承压，优先保障休息权益和同岗替补。若临时因素消退后压力仍集中，再评估常态人力缺口。'},
      {subject:'高帆',values:['均 ≥ 8.5 小时','命中'],evidence:['9—11 月均达阈值。核准加班另计，分别为 32、35、38 小时。','连续三个月命中，11 月饱和度 145.2%。'],finding:'高帆的加班逐月增加。12 月 6 日值守与演练协调重叠 2 小时。',advice:'优先减轻兼任负担，暂缓新增职责。单次冲突不足以说明部门长期缺人。'},
      {subject:'李安',values:['均 ≥ 8.5 小时','命中'],evidence:['9—11 月均达阈值。','11 月饱和度 138.7%，夜班集中。'],finding:'李安连续高负荷，夜班相对集中。',advice:'优先保障休息，暂不追加夜间职责。若压力长期集中在该岗，再评估内部调配。'},
      {subject:'陈岳',values:['均 ≥ 8.5 小时','命中'],evidence:['9—11 月均达阈值。','11 月饱和度 148.6%，同一项年休假推迟两次。'],finding:'陈岳持续高负荷，年休假安排已两次推迟。',advice:'反复延休说明当前分工已影响正常休假，应优先保障其休假权益，降低对个人的依赖。'},
    ]
  }
  if(key==='handover')return {
    title:'退休与岗位交接',topic:'岗位接续',period:'未来 12 个月',question:'临近退休的岗位已有能独立接手的人吗？',
    stages:[
      {name:'一年内退休',target:'员工',method:'条件判定',source:'退休计划',fields:['预计退休日','主岗'],rule:'预计退休日落在基准日后 12 个月内。',refs:[]},
      {name:'独立接手证据',trigger:'未见独立主持',target:'员工',method:'AI 提取',source:'带教与演练记录',fields:['带教人','学员','演练纪要','独立主持记录'],rule:'从纪要提取接替人独立主持整场恢复的事实，区分参与、独立巡检和主持。保留原文依据。',refs:[]},
      {name:'交接待验证',meaning:'关注',target:'员工',method:'组合判定',source:'岗位交接',fields:['关键任务','交接要求'],rule:'一年内退休且关键任务未见接替人独立主持记录。只标记待验证，不推断能力不足。',refs:[0,1]},
    ],
    stories:[
      {subject:dept,values:['2 人','巡检已独立','1 岗待验证'],evidence:['设备维护和灾备保障各有 1 人预计退休。','设备维护已有接替人。灾备两名学员可独立巡检。','尚未见学员独立主持完整恢复的记录。'],finding:'二部两人一年内退休，灾备恢复指挥交接仍待验证。',advice:'设备维护已有接替人，培养资源优先投向灾备指挥。独立巡检不能替代恢复指挥资格。'},
      {subject:'陈岳',values:['命中','未见独立主持','命中'],evidence:['预计 2027 年 5 月退休。','两名学员已能独立巡检，分别练习系统切换、交易结果核对。','尚未见学员独立组织全程恢复。'],finding:'陈岳带教已覆盖日常巡检，尚缺接替人独立指挥灾备恢复的证据。',advice:'保留其指挥职责，接任授权以学员独立组织全程恢复的评定为准。'},
    ]
  }
  return {
    title:'成果采纳与应用',topic:'组织能力',period:'2026 年内',question:'登记的成果中，有多少真正投入了使用？',
    stages:[
      {name:'登记成果数',unit:'项',target:'组织',method:'数值计算',source:'成果登记',fields:['成果编号','所属组织','登记日期'],rule:'按成果编号去重，跨单位协作按牵头单位归属。',refs:[]},
      {name:'已采纳成果数',unit:'项',target:'组织',method:'条件判定',source:'成果应用',fields:['成果编号','使用状态','使用单位'],rule:'有正式采纳或已使用记录才计入。获奖、试用和待评审单列。',refs:[0]},
      {name:'成果应用率',unit:'%',target:'组织',method:'数值计算',source:'成果应用',fields:['成果编号','使用状态'],rule:'已采纳成果数 ÷ 同口径登记成果数。',refs:[0,1]},
    ],
    stories:[
      {subject:group,values:['42 项','16 项','38.1%'],evidence:['本年完成 42 项调研成果。','16 项被采纳，其中 5 项同时获奖。','16 ÷ 42 = 38.1%'],finding:'42 项调研成果中 16 项被采纳。8 项获奖成果中有 5 项已被采用。',advice:'成果激励应单列业务采纳贡献，未获奖但已被采用的成果也应纳入评价。'},
      {subject:dept,values:['8 项','5 项','62.5%'],evidence:['二部登记 8 项应用成果。','5 项已使用，2 项试用，1 项待评审。','5 ÷ 8 = 62.5%'],finding:'二部 8 项成果中 5 项已投入使用，其中 2 项规则已推广到其他部门。',advice:'优先认可已有实际应用的成果，跨部门采用可作为扩大专业影响力的依据。不同口径不作排名。'},
    ],
  }
}
