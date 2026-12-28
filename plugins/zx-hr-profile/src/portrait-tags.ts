import { netTag, groupLoadTag, teamLoadTag } from './personnel-rollup.ts'
import {assessment,work} from './reading-basis.ts'
import {scenarios} from './reading-examples.ts'
import {continuousTag,newcomerTag} from './group-insights.ts'
import type {Meaning,Scenario,Story} from './demo-catalog.ts'
import type {Plan} from './demo-rules.ts'

export const dimensions=['组织结构','人员配置','组织能力','工时投入','基本信息','关键历练','能力素质','成就信息','工作投入'] as const
export type Dimension=typeof dimensions[number]
export type Theme='education'|'performance'|'load'|'handover'|'application'
export type PortraitKey=`portrait:${string}`
export const themes:Record<Dimension,Theme>={
  组织结构:'education',人员配置:'handover',组织能力:'application',工时投入:'load',
  基本信息:'education',关键历练:'performance','能力素质':'performance',成就信息:'performance',工作投入:'load'
}
const defaults:Record<Theme,Dimension[]>={
  education:['基本信息','组织结构'],performance:['成就信息','关键历练','成就信息','组织能力'],
  load:['工作投入','工作投入','工时投入'],handover:['基本信息','能力素质','关键历练'],
  application:['组织能力','组织能力','组织能力']
}
type Origin={aliases?:string[];subject:string;label:string;text:string;source:string}
type Entry={dimension:Dimension;theme:Theme;origins:Origin[];recipe:Scenario}
const catalog=new Map<string,Entry>()
const legacy=new Map<string,Origin[]>()
export const portraitKeys:PortraitKey[]=[]
export const themeOf=(key:Plan['topic']):Theme=>catalog.get(key)?.theme??key as Theme
export const portraitRecipe=(key:string)=>catalog.get(key)?.recipe
export function dimensionOf(p:Plan):Dimension{
  return catalog.get(p.topic)?.dimension??defaults[themeOf(p.topic)][p.condition?.base.focus??p.focus]
}
export function signalOrigins(topic:Plan['topic'],focus:number):readonly Origin[]{
  return catalog.get(topic)?.origins??legacy.get(topic+'-'+focus)??[]
}
export function origins(p:Plan):Origin[]{
  return [...signalOrigins(p.topic,p.condition?.base.focus??p.focus)]
}

const lookup=(id:string)=>scenarios.find(s=>s.id===id)!
const g=lookup('group'),d=lookup('dept'),mu=lookup('staff-mu'),jia=lookup('staff-jia'),zhou=lookup('staff-zhou')
const gao=lookup('staff-gao'),li=lookup('staff-li'),yue=lookup('staff-yue'),zhang=lookup('staff-zhang')
const plain=(s:string)=>s.replaceAll('*','').trim()
// Keep the exact wording and the evidence from the same subject. A missing observation is never a negative example.
function origin(s:typeof g,index:number,label:string,field?:string):Origin{
  const dim=s.dimensions[index]
  const lead=s.lead.find(x=>x.title===label)
  const text=field==='next'?dim.next:field==='info'?s.info.join('，'):field==='summary'?dim.summary:
    field?s.lead.find(x=>x.title===field)?.text??dim.proof.find(v=>v.startsWith('【'+field+'】')):lead?.text??dim.summary
  if(!text)throw new Error('缺少画像依据 '+s.name+' '+label)
  return {subject:s.name,label,source:dim.name,text:plain(text)}
}
const org=(index:number,label:string,field?:string)=>origin(g,index,label,field)
const dep=(index:number,label:string,field?:string)=>origin(d,index,label,field)
legacy.set('education-1',[dep(0,'硕博超七成','花名册'),org(0,'硕博人数','教育背景')])
legacy.set('load-1',[origin(li,4,'连续高负荷','高负荷要结合班次看'),monthly(gao,'连续高负荷'),monthly(yue,'连续高负荷')])
legacy.set('load-2',[org(3,groupLoadTag,'持续投入'),dep(3,teamLoadTag,'连续记录')])
legacy.set('handover-0',[origin(yue,0,'临近退休','退休前要验证谁能接手')])
legacy.set('handover-2',[origin(yue,2,'退休前要验证谁能接手')])
legacy.set('performance-1',[origin(mu,1,'首次带项目'),origin(zhou,1,'首次牵头升级')])
legacy.set('performance-2',[origin(zhou,1,'首次牵头交付顺利')])
legacy.set('performance-3',[dep(2,'骨干带队交付')])
legacy.set('application-1',[org(2,'调研获奖和应用增加'),dep(2,'成果采纳','成果台账')])

// Preserve the observed value when the label names a headcount, never turn it into a boolean.
function observed(pattern:RegExp,text:string,unit:'人'|'%'){
  const count=pattern.exec(text)?.[1]
  return count===undefined?'待核对':count+(unit==='人'?' 人':'%')
}
function register(dimension:Dimension){
  const target=dimensions.indexOf(dimension)<4?'组织':'员工'
  return (name:string,criterion:string,input:Origin|Origin[],meaning:Meaning='事实',theme=themes[dimension],count?:RegExp,unit:'人'|'%'='人')=>{
    const key:PortraitKey=`portrait:${name}`
    const rows=Array.isArray(input)?input:[input]
    if(catalog.has(key))throw new Error('重复标签 '+name)
    const stories:Story[]=[...new Set(rows.map(v=>v.subject))].map(subject=>{
      const detail=rows.filter(v=>v.subject===subject).map(v=>v.label+' · '+v.text).join('\n')
      const value=count?observed(count,detail,unit):'命中'
      return {subject,values:[value],evidence:[detail],finding:count?subject+' · '+name+' '+value+'。'+detail:detail,advice:''}
    })
    const recipe:Scenario={topic:dimension,title:name,period:'2026 年 11 月画像',question:'哪些记录支持「'+name+'」？',
      stages:[{name,target,meaning,unit:count?unit:undefined,method:'画像摘录',source:target+'画像 · '+dimension,
        fields:['画像对象','原文标签','洞察依据'],refs:[],rule:criterion+'。仅列有明确依据的对象，未提及不作判断。'}],stories}
    portraitKeys.push(key)
    catalog.set(key,{dimension,theme,origins:rows,recipe})
  }
}

const structure=register('组织结构')
structure('业务技术人员占比近八成','业务与技术主岗合并后约占集团在册八成',org(0,'业务技术近八成'))
structure('到岗年限','本部现岗未满三年的员工占本部在册人数的 17.7%',org(0,'本部新到岗占近两成'))
structure('40岁以下人员占比','按本组织年龄结构登记的未满 40 岁人员占比取值，不使用集团对照值',[org(0,'40岁以下过半','年龄结构'),dep(0,'40岁以下占比','花名册')],'事实','education',/40\s*岁以下\s*\d+\s*人，\s*占(?:集团)?\s*(\d+(?:\.\d+)?)%/,'%')
structure('名校经历覆盖','按有院校登记人员统计名校经历，与学历分列',[org(0,'名校经历','教育背景'),dep(0,'名校经历','花名册')])
structure('一线技术人员占比超八成','直接承担运行和改造的一线员工超过在册八成',dep(0,'一线技术超八成','组织分工'))
structure('青年骨干牵头','青年骨干已承担项目负责人职责',[dep(0,'年轻骨干带队','next'),dep(0,'年轻骨干带队增多')],'达标')
structure('跨组协作过半','跨组实施的重点工作超过半数',dep(0,'跨组协作多','组织分工'))
const allocation=register('人员配置')
allocation('年内净增人数','当期末在册人数减年初同范围在册人数，按在册变化记录核对',org(1,netTag,'在册变化'),'事实','handover',/【在册变化】[^。]*净增\s*(\d+)\s*人/)
allocation('空编集中单位','按同一时点空编数定位数量最多的单位，空编不等同于缺员',org(1,'本部空编最多','单位差异'),'关注')
allocation('退休岗位接替未定','未来一年预计退休人员尚未全部明确接替人',org(1,'物业3岗待交接','岗位交接'),'关注')
allocation('轮岗与退休重合','同一人同时进入轮岗与退休名单，注明先后次序',basis(g,1,'轮岗与退休重合','轮岗安排'),'关注')
allocation('一线人员净增','入职和调入补充一线组，调出另计',dep(1,'一线增加3人'))
allocation('关键岗位临退','已有预计退休安排且承担关键岗位职责',dep(1,'灾备骨干将退休','退休安排'),'关注')
allocation('接替人待独立验证','已安排接替或带教，尚缺独立主持整场恢复的记录',[dep(1,'灾备交接中','带教进度'),dep(1,'灾备交接还需演练')],'关注')
allocation('年度晋升落地','年度晋升已发生，按获批人员与原岗去向核对',[dep(1,'年度晋升','年度晋升'),basis(g,1,'年度晋升','年度晋升')])
const capability=register('组织能力')
capability('连续优秀人数','三年完整考核均为优秀，按组织内员工去重',[org(2,continuousTag,'员工绩效'),dep(2,'5人持续高绩效','员工绩效')],'事实','performance',/连续(?:三年)?优秀\s*(\d+)\s*人/)
capability('连续三年良好及以上','完整三年考核每年均为良好或优秀，包含连续优秀',org(2,'三年持续表现','员工绩效'),'达标','performance')
capability('新人获评优秀','首次加入集团近三年的新人至少一次获评优秀',org(2,newcomerTag,'员工绩效'),'达标','performance')
capability('新人获评良好及以上','近三年新加入集团的员工至少一次获评良好或优秀',org(2,'新人良好及以上','员工绩效'),'达标','performance')
capability('新人尚未参评','按首次加入集团时间确定新人范围，单列尚无考核者',org(2,'新人未参评','员工绩效'),'关注','performance')
capability('部门连续两年优秀','最近两次部门年度考核均为优秀，不归因于现任负责人',dep(2,'连续两年优秀','部门绩效'),'达标','performance')
capability('连续中低绩效人数','按三年记录完整者核对连续中低绩效人数',dep(2,'连续三年中低绩效','员工绩效'),'事实','performance',/连续三年中低绩效\s*(\d+)\s*人/)
capability('独立操作人员增加','跟岗培养后能独立操作的人数增长，须核对实际签字记录',dep(2,'培养见效','培养结果'),'达标','performance')
capability('重点工作延期','到期项目仍未验收且已确认延期',org(2,'两项重点工作延期'),'预警')
capability('研发交付提速','两个季度同类需求平均交付用时缩短',org(2,'飞创研发交付提速'),'达标')
capability('首次验收通过率提升','同口径需求首次验收通过率较上期提高',org(2,'验收通过率提高','飞创研发'),'达标')
capability('签约与营收双增长','同一期间对外新签额与营业收入同比均增长',org(2,'飞泰签约与营收增长'),'达标')
capability('往年合同收入过半','往年合同贡献的营业收入超过同期总收入一半',org(2,'往年合同贡献六成','飞泰经营'))
capability('获奖成果已采纳','同时有获奖记录和业务采纳记录的调研成果',org(2,'获奖且采纳','调研获奖'),'达标')
capability('成果跨部门推广','已投入使用的成果有其他部门采用记录',dep(2,'跨部门采用','成果台账'),'达标')
capability('交易高峰保障平稳','高峰交易期间有保障记录，未发生重大运行故障',dep(2,'交易运行稳定','运行记录'),'达标')
const hours=register('工时投入')
hours('单位负荷居首','同一完整月比较各单位饱和度，定位最高单位',[org(3,'商务运营负荷高','最高负荷'),org(3,'商务运营负荷最高')],'关注')
hours('休假多次推迟','持续高负荷人群中存在两次及以上延期休假',org(3,'年假多次推迟','持续投入'),'预警')
hours('项目投入下降','当月项目有效工时少于上月',dep(3,'项目投入下降','工作分布'))
hours('投入接近集团水平','对照同期集团与部门工时饱和度的差值',dep(3,'整体负荷接近集团'))
hours('出差集中于系统测试','核对出差事由，系统测试为主要出差用途',dep(3,'出差主要为系统测试'))
hours('连续加班超30小时','存在连续三个月每月核准加班超过 30 小时的员工',dep(3,'连续加班','连续记录'),'关注')

const basic=register('基本信息')
basic('年度晋升','本年度已通过晋升且有前后职务记录',origin(mu,1,'年度晋升'),'达标')
basic('项目主责分工','项目中明确负责方案、实施或组织上线，与协作验证分列',[origin(mu,0,'项目分工'),origin(zhou,0,'负责组织上线')])
basic('新任负责人','本年度开始承担部门负责人职责',origin(jia,0,'新任负责人','接任后保障平稳'))
basic('管理范围扩大','由单组管理转为统筹多个专业组',origin(jia,0,'管理范围扩大'))
basic('跨组统筹','岗位包含跨团队协调和落实资源安排的责任',[origin(jia,0,'跨组统筹'),origin(yue,0,'协调技术与业务')])
basic('运行值守','承担运行监测、异常响应或交班职责',[origin(gao,0,'运行值守'),origin(li,0,'负责监测与交班')])
basic('兼任演练协调','保留日常值守，同时承担演练协调',[origin(gao,0,'兼任演练协调'),origin(gao,0,'兼顾值守和演练')])
basic('夜间值守','实际班次中包含夜间监测任务',origin(li,0,'夜间值守'))
basic('带教职责','已有明确学员及带教任务，带教效果另外验证',[origin(yue,3,'带教两人'),origin(jia,2,'培养骨干')])
basic('本月入职','画像明确本月为入职首月',origin(zhang,4,'本月入职'))
basic('跟岗值班','由导师陪同值班，尚未安排独立值守',[origin(zhang,0,'跟岗学习'),origin(zhang,0,'随导师值班')])
basic('开市前检查','已承担开市前系统环境和日志检查',origin(zhang,0,'开市前检查'))
const path=register('关键历练')
path('从参与到主持','记录显示先由导师陪同或参与，再独立主持',[origin(mu,1,'从参与到主持'),origin(mu,1,'已能带队更新设备')],'达标')
path('跨组演练协调','组织多个组协同排班、测试或调整演练时间',origin(jia,1,'协调跨组演练'))
path('全程参与投产','参与验证、切换和投产后检查，各环节均有明确分工',origin(zhou,1,'全程参与投产'))
path('跨组业务验证','跨团队协调业务人员验证交易功能',origin(gao,1,'有跨组协调经验'))
path('及时上报告警','按值守要求及时确认并上报，区分协助与独立修复',[origin(li,1,'告警处置及时'),origin(li,0,'告警上报及时'),origin(li,0,'夜间值守可靠')],'达标')
path('多次应急处置','在不同任务中多次参与异常排查或应急处置',origin(yue,1,'多次应急处置'))
path('历次系统升级','有多次升级前检查或配合切换记录',origin(yue,1,'多次参与升级'))
path('跟岗提示减少','相同练习中导师提示范围逐次缩小',[origin(zhang,1,'需要的提示减少'),origin(zhang,1,'基础检查进步明显')],'达标')
const skill=register('能力素质')
skill('独立更换设备','已有独立更换和处理配置差异的记录',origin(mu,2,'可独立完成更换'),'达标')
skill('应急恢复待验证','已有常规操作依据，尚缺独立恢复或回退记录',[origin(mu,2,'下一步看应急处置','summary'),origin(li,2,'线路恢复待验证')],'关注')
skill('带教经实操验证','学员能在实际工作中独立操作且有验收依据',[origin(jia,2,'带教经实操验证'),origin(jia,2,'跟岗培养已见成效')],'达标')
skill('系统切换经验','有版本切换、测试确认与回退分工记录',origin(zhou,0,'熟悉系统切换'))
skill('主持恢复演练','有独立判断并发出恢复指令的记录',origin(zhou,2,'能主持恢复演练'),'达标')
skill('交易测试能力','实际组织过业务人员核对关键交易流程',origin(gao,1,'熟悉交易测试'))
skill('常见告警处理','可独立判断常见异常，并按职责联系技术人员',origin(gao,2,'会处理常见告警'))
skill('独立识别误报','有依据清单独立排除误报的记录',[origin(li,1,'可独立排除误报'),origin(li,2,'能独立分辨常见误报')],'达标')
skill('应急切换决策','关键故障时判断是否启用备用系统并组织恢复',[origin(yue,2,'擅长判断切换时机'),origin(yue,2,'故障恢复仍由他指挥')])
skill('告警上报待实践','仅观摩异常上报，尚无独立练习记录',[origin(zhang,2,'告警上报待实践'),origin(zhang,2,'下一步补上告警练习')],'关注')
const result=register('成就信息')
result('检查方法获采用','提出的检查方法已被后续方案采纳',origin(mu,3,'检查方法获采用'),'达标')
result('培养骨干首次交付','所带团队的骨干首次牵头并完成验收，反映带队培养成效',[origin(jia,3,'首次带队有实绩'),origin(jia,3,'骨干开始独立带队')],'达标')
result('接任后运行平稳','核对管理者接任后的实际保障和交付表现',origin(jia,3,'接任后保障平稳'))
result('经验写入手册','整理的操作步骤已正式纳入团队手册',origin(zhou,3,'经验写入手册'),'达标')
result('高峰表现待验证','已验收的交易功能仍需同量级高峰记录验证',origin(zhou,3,'还要看交易高峰表现'),'关注')
result('推动补测遗漏项','发现原计划遗漏并推动业务人员完成补测',[origin(gao,3,'发现测试遗漏'),origin(gao,3,'能发现测试遗漏')],'达标')
result('交班信息完整','交班完整记录进度和后续接手人',[origin(li,3,'交班完整'),origin(li,3,'交接得到确认')],'达标')
result('带教成果分项验证','学员已能完成部分任务，完整指挥能力单独验证',origin(yue,3,'带教已有成效'))
result('培训模板改进','提出练习流程改进且导师已更新模板',[origin(zhang,3,'培训模板改进'),origin(zhang,3,'已有改进建议被采用')],'达标')
const effort=register('工作投入')
effort('项目与保障并行','项目推进期仍承担日常保障职责',[origin(mu,4,'项目与保障并行'),origin(mu,4,'投用期间需分担保障')],'关注')
effort('管理带教投入过半','管理、带教与复盘时间合计超过一半',origin(jia,4,'管理带教占过半'))
effort('团队排班待调整','所管团队存在持续高负荷或班次安排需要协调',origin(jia,4,'团队排班需要调整'),'关注')
effort('运行保障投入过半','个人日常运行保障占当月投入一半以上',[origin(zhou,4,'运行保障过半'),origin(yue,4,'日常保障过半')])
effort('上线月投入上升','项目上线当月饱和度较上期提高',origin(zhou,4,'项目上线当月投入上升'),'关注')
effort('值守演练冲突','同一人值班与演练时段重叠，需要落实替班',origin(gao,4,'值班与演练时间冲突'),'预警')
effort('加班逐月增加','近三个完整月核准加班时数逐月增加',[monthly(mu,'加班逐月增加',true),monthly(zhou,'加班逐月增加',true),origin(gao,4,'加班逐月增多'),origin(gao,4,'加班仍在增加'),origin(yue,4,'加班逐月增多')],'关注')
effort('夜班集中','工作时间主要用于夜班，核对排班和班次间隔',[origin(li,4,'夜班集中'),origin(li,4,'高负荷要结合班次看')],'关注')
effort('年休假多次推迟','已有两次或以上休假推迟记录，核查替班安排',origin(yue,4,'休假已推迟两次'),'预警')
effort('首月学习为主','入职首月主要投入跟岗、培训和练习，不作长期趋势推断',origin(zhang,4,'首月以学习为主'))

// Additional badges produced by reading-basis.decorate in the two reading depths.
function basis(s:typeof g,index:number,label:string,key:string):Origin{
  const record=assessment(s.id,index).records.find(r=>r[0]===key)
  if(!record)throw new Error('缺少画像明细 '+key)
  return {subject:s.name,label,source:s.dimensions[index].name,text:record.join(' · ')}
}
function monthly(s:typeof g,label:string,ot=false):Origin{
  const series=work(s.id)
  return {subject:s.name,label,source:s.dimensions.at(-1)!.name,text:(ot?'核准加班':'折算饱和度')+' · '+
    series.map(m=>m.month+' 月 '+(ot?m.ot+' 小时':m.rate+'%')).join('，')}
}
allocation('退休人员集中','未来三年某一单位预计退休人数超过集团预计退休人数的一半',basis(g,1,'退休集中','退休接续'),'关注')
capability('跨单位协作交付','多单位协作项目已验收，按牵头单位计一次',basis(g,2,'跨单位协作','跨单位协作'))
capability('重点工作待完成','已立项但尚未完成验收，区分正常推进与延期',
  {label:'两项待完成',subject:d.name,source:'组织结构',text:plain(d.lead[0].alternate[1])},'关注')
capability('调研采纳增加','本年业务采纳调研数较去年同期增加',org(2,'调研采纳增多','调研获奖和应用增加'),'达标')
capability('调研获奖增加','本年调研获奖数较去年同期增加，与采纳分开',org(2,'获奖增多','调研获奖和应用增加'),'达标')
hours('组织饱和度上升','最近完整月折算饱和度高于连续上月',[monthly(g,'负荷上升'),monthly(d,'负荷上升')])
hours('联调调研出差集中','联调上线与市场调研合计占出差人次过半',basis(g,3,'联调调研居多','差旅去向'))
hours('存在延休人员','本月存在未按期休假人员，推迟一次和多次分别核对',[basis(d,3,'两人延休','休假安排'),basis(g,3,'延休人数','休假安排')],'关注')
path('分批投用','分批次进行设备检查、投用和后续验收',origin(mu,1,'分批投用'))
path('协助线路恢复','承担核对与交接，工程师负责实际恢复',origin(li,1,'协助线路恢复'))
path('演练改期','计划演练因外部条件变化已调整日期',origin(yue,1,'演练改期'),'关注')
skill('独立设备选型','具备独立选型记录，和独立处置故障分开核对',origin(mu,2,'独立选型'),'达标')
result('制定验收方案','制定设备验证方案，区分方案制定与检查表编制',
  {label:'制定验收方案',subject:mu.name,source:'成就信息',text:mu.dimensions[3].proof[0]})
effort('个人饱和度上升','最近完整月饱和度较上月升高',monthly(mu,'负荷上升'))
effort('阶段性高负荷','近三个月只有当月饱和度超过 130%，分开看项目节点和持续投入',origin(zhou,4,'阶段性高负荷'),'关注')
effort('仅有首月记录','只有入职首月记录，缺少连续可比月份',origin(zhang,4,'仅有首月记录'))

// A short heading and its long form refer to the same piece of evidence.
function alias(s:typeof g,label:string,...words:string[]){
  const match=[...legacy.values(),...Array.from(catalog.values(),v=>v.origins)].flat()
    .find(row=>row.label===label&&row.subject===s.name)
  if(!match)throw new Error('未关联原文 '+label)
  match.aliases=words
}
alias(g,'两项重点工作延期','两项延期')
alias(g,'飞创研发交付提速','研发交付提速')
alias(g,'业务技术近八成','业务技术为主')
alias(g,'硕博人数','硕博近四成')
alias(g,'名校经历','名校经历三成')
alias(g,netTag,'稳步增员')
alias(g,'飞泰签约与营收增长','对外签约增长')
alias(g,'年假多次推迟','反复延休')
alias(d,'培养见效','带教见效')
alias(d,teamLoadTag,'持续高负荷')
alias(d,'灾备交接中','灾备接替待验证')
alias(d,'出差主要为系统测试','联调出差多')
alias(d,'跨部门采用','成果跨部门采用')
alias(mu,'下一步看应急处置','应急处置待验证')
alias(mu,'项目与保障并行','兼顾日常保障')
alias(mu,'项目分工','设备更新牵头人')
alias(jia,'接任后保障平稳','接任后运行平稳')
alias(jia,'骨干开始独立带队','骨干独立带队')
alias(jia,'带教经实操验证','带教见效')
alias(jia,'团队排班需要调整','排班待调整')
alias(jia,'首次带队有实绩','两项已交付')
alias(jia,'管理带教占过半','管理带教过半')
alias(zhou,'首次牵头交付顺利','首次牵头交付','网关升级验收')
alias(zhou,'还要看交易高峰表现','高峰待验证')
alias(zhou,'项目上线当月投入上升','上线月负荷上升')
alias(zhou,'全程参与投产','参与全过程')
alias(zhou,'负责组织上线','独立组织上线')
alias(gao,'发现测试遗漏','补测获采纳')
alias(gao,'值班与演练时间冲突','兼岗时间冲突')
alias(gao,'加班逐月增多','加班逐月增加')
alias(gao,'运行值守','独立值守')
alias(li,'交班完整','夜班交接完整')
alias(li,'可独立排除误报','能独立排误报')
alias(li,'线路恢复待验证','恢复待练习')
alias(yue,'故障恢复仍由他指挥','应急指挥骨干','灾备技术骨干','独立应急处置')
alias(yue,'退休前要验证谁能接手','交接待验证')
alias(yue,'休假已推迟两次','年假两次推迟')
alias(yue,'加班逐月增多','加班逐月增加')
alias(zhang,'需要的提示减少','巡检进步')
alias(zhang,'已有改进建议被采用','建议获采用')
alias(zhang,'告警上报待实践','告警待练习')
alias(zhang,'培训模板改进','培训表已更新')
// Portrait wording is retained for evidence lookups. Only reviewed, reusable
// concepts join the default catalog. Copies and user-created rules are independent.
const reusable = [
  '40岁以下人员占比',
  '年内净增人数','退休岗位接替未定','轮岗与退休重合','关键岗位临退','接替人待独立验证',
  '连续优秀人数','连续中低绩效人数',
  '休假多次推迟','连续加班超30小时',
  '年度晋升','新任负责人','带教职责','本月入职',
  '从参与到主持',
  '应急恢复待验证','带教经实操验证',
  '值守演练冲突','加班逐月增加','年休假多次推迟','阶段性高负荷',
] as const
export const managedPortraitKeys = reusable.map(name=>{
  const key:PortraitKey=`portrait:${name}`
  if(!catalog.has(key))throw new Error('未登记的画像标签 '+name)
  return key
})

export const originTerms=(p:Plan)=>origins(p).flatMap(v=>[v.label,v.subject,...v.aliases??[]])
