import { loadRule, groupMonth } from './personnel-rollup.ts'
import type { Data } from './analysis'
import type { Bars, Reading } from './executive-reading'
import type { InsightSignal } from './insight-signals'
import type { Row } from './layered-cache'
import { rows } from './layered-model.ts'
import { units } from './reading-examples.ts'
import { signalFor } from './insight-signals.ts'
import { organizationPosition } from './insight-profile.ts'
import { destinationDetail } from './destinations.ts'
import { leaderView } from './leader.ts'

import { scopeRelease, reviewAnswer, withReview } from './review360.ts'
export { scopeRelease } from './review360.ts'
export type Highlight=InsightSignal & {panel:string}
export type Coverage={panels:Highlight[][];titles:string[];measures:[string,string][][]}
export const clean=(s:string)=>s.replaceAll('*','')
export const pct=(v:number,n:number)=>n?(100*v/n).toFixed(1)+'%':'—'
export const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:0
export const sum=(data:Row[],key:string)=>data.reduce((a,b)=>a+num(b[key]),0)
const fmt=(n:number)=>n.toLocaleString('zh-CN',{maximumFractionDigits:1})
export function hasCoverage(x:Data){
  if((x as Data & {release?:string}).release!==scopeRelease||x.tags?.length)return false
  if(x.person)return !!x.person.基本信息?.工号&&rows(x.person.成就信息?.个人贡献).length>0
  const data=x.facts?.coverage
  return !!data?.length&&x.count>0&&sum(data,'人数')===x.count&&data.every(row=>
    num(row.人数)>0&&num(row.男)+num(row.女)===row.人数&&num(row.硕士)+num(row.博士)<=num(row.人数)&&
    typeof row.党员==='number'&&row.党员>=0&&row.党员<=num(row.人数))
}
type SetTag=(index:number,panel:string,label:string,fact:string,source:string,rule:string,meaning?:Highlight['meaning'])=>void
const share=(n:number,total:number)=>fmt(n)+' 人，占 '+pct(n,total)
const change=(delta:number)=>Math.abs(delta)<0.05?'持平':(delta>0?'上升 ':'下降 ')+Math.abs(delta).toFixed(1)+' 个百分点'
const label=(v:unknown)=>typeof v==='string'?v.trim():''
export const resultWord=(state:string)=>['已采用','已验收','已完成'].includes(state)
const scopeName=(x:Data)=>x.path.length===2?x.depts?.[x.path[1]]?.label:x.units?.[x.path[0]]?.label

// A department's work determines which operational question matters. Numbers always
// come from the selected cohort and the separate work records below.
const operations:[RegExp,string,string][]=[
  [/智能产品部$/,'智能产品研发与应用','产品迭代时需安排需求评审和上线复核'],
  [/技术平台部$/,'技术平台建设与维护','平台升级前要确认应用兼容性和回退安排'],
  [/交易部$/,'交易运行与会员服务','交易参数调整和盘中处置需要有人分别负责'],
  [/人力资源|人力部|党委组织/,'岗位配置与人才培养','轮岗和接替计划应先覆盖缺少后备的岗位'],
  [/纪检|审计|合规|法律/,'内控与监督','专项检查和日常监督同时开展时，需保留独立审核人选'],
  [/信息|系统|数据中心|开发|产品|运维|质控/,'系统建设与运行','集中上线前要预留业务验证、应急处置和值守人手'],
  [/测试/,'测试交付与客户验收','交付高峰要为客户复测和验收留出时间'],
  [/商品|产业|研究室|衍生品|场外/,'品种研究与市场服务','走访调研期间也要保证市场变化有人持续跟踪'],
  [/结算|风险|监查/,'市场运行保障','关键时段要确保异常处置与日常监测均有人负责'],
  [/采购|资产|财务/,'资金与资产管理','年末集中结算时要分开安排经办和审批'],
  [/车队|餐饮|咖啡|洗衣|洗车|美发|客务|会务|邀约/,'现场服务','活动高峰和日常服务需要分开排班'],
  [/保卫|安保|工程|品质/,'现场运行保障','现场巡检、抢修和值班不能同时依赖同一人'],
  [/市场|业务创新|推广|代表处|分公司/,'市场拓展与客户服务','重点客户走访和日常响应需要明确分工'],
  [/党|工会|宣传/,'组织建设与员工服务','集中活动期间要保证日常服务不断档'],
  [/管理层/,'经营统筹','跨部门任务应明确决策人与具体交付人'],
  [/飞创/,'研发与上线交付','交付速度和首次验收结果要一起看'],
  [/飞泰/,'对外服务','合同签署后还需跟踪交付验收和收入确认'],
  [/物业|商务运营|行政服务/,'运营与服务保障','重点活动前要留足现场服务和轮休人手'],
  [/研究中心/,'市场研究','研究成果要结合业务采纳情况判断价值']
]

const responsibilities:Record<string,string>={
  交易时段应急安排:'跨部门联演',夜盘异常处置流程:'夜盘处置提速',交易参数调整清单:'参数核验',做市商履约评价:'报价质量分析',
  异常交易预警优化:'误报治理',盘中风险通知:'风险通知优化',交易权限变更核验:'交易权限核验',大额交易影响分析:'研究用于调参',
  开市前检查:'开市保障',会员交易咨询:'会员服务',交易连续性评估:'交易恢复评估',活跃合约流动性研究:'合约流动性分析',
  夜盘价格发现研究:'夜盘定价研究',申报行为研究:'异常申报识别',关键岗位接续安排:'关键岗位接续',跨部门轮岗安排:'跨部门轮岗',
  专业序列评价标准:'专业人才评价',新员工带教安排:'新人培养',年度人才盘点:'人才梯队分析',人事档案校验:'档案校验'
}
const priorities:Record<string,string>={
  集团本部:'牵头10项重点工作',飞创公司:'研发交付提速',物业公司:'3岗待接替',飞泰公司:'对外签约增长',
  商务运营公司:'负荷居集团首位',行政服务公司:'重点工作均验收',研究中心:'产区调研待补样'
}

// The directory supplies one current assignment per employee. A shared task is not a new project.
export function assignmentProgress(work:Row[]){
  const byEmployee=new Map(work.map(row=>[row.工号,row]))
  const people=[...byEmployee.values()]
  const pending = people.filter(t=>!resultWord(label(t.进度)))
  const closed=people.length-pending.length
  const groups=['试运行','在推进','已改期'].map(status=>[status,pending.filter(t=>t.进度===status)] as const)
  const other = pending.filter(t=>!groups.some(([status])=>status===t.进度))
  const parts=groups.flatMap(([status,rows])=>rows.length?[rows.length+' 人'+(status==='试运行'?'负责的工作在试运行':status==='在推进'?'仍在推进':'的工作已改期')]:[])
  if(other.length)parts.push(other.length+' 人待确认进度')
  const summary='跟踪 '+people.length+' 人的近期分工，'+(closed?'*'+closed+' 人*已完成交付或成果获采用':'暂无已完成记录')+'。'+(pending.length?parts.join('，')+'。':'')
  const examples=groups.flatMap(([status,rows])=>rows.length?[status+'（'+rows.length+' 人）'+[...new Set(rows.map(t=>'“'+t.事项+'”'))].slice(0,2).join('、')]:[])
  const detail=examples.length?examples.join('。')+'。':''
  return {people,pending,summary,detail,tag:pending.length?pending.length+'人待跟进':closed+'人已完成'}
}

function team(x:Data,r:Reading,c:Coverage,tag:SetTag,curated:boolean) {
  const f=x.facts!,data=f.coverage
  const n=x.count,get=(k:string)=>sum(data,k)
  const male=get('男'),female=get('女'),party=get('党员'),master=get('硕士'),doctor=get('博士'),grad=master+doctor
  const young=get('青年'),senior=get('资深'),cross=get('多岗'),regular=get('熟手')
  const unit=x.units[x.path[0]]?.label??r.name,dept=x.path.length===2
  const name=scopeName(x)??r.name
  const unitRow=x.path.length===1?units.find(t=>t.name===(({'行政服务公司':'行政服务公司本级','物业公司':'物业管理公司'} as Record<string,string>)[name]??name)):undefined
  const [,business]=operations.find(([test])=>test.test(name))??[/./,'综合协调','跨部门事项需明确牵头责任和交接安排']
  const overview='组织在册花名册',gender='男 '+male+' 人，女 '+female+' 人，分别占 '+pct(male,n)+'、'+pct(female,n)+'。'
  const partyLine='党员（含预备党员）'+share(party,n)+'。'
  const edu='硕士 '+master+' 人、博士 '+doctor+' 人，硕博合计 '+share(grad,n)+'。'
  const school=grad===n?'全员硕博':grad/n>=.9?'硕博九成以上':grad/n>=.8?'硕博八成以上':grad/n>.7?'硕博超七成':grad/n>.5?'硕博过半':'硕博占'+pct(grad,n)
  const years='40 岁以下 '+share(young,n)+'，集团整体为 51.6%。'
  const age=young>n/2?'40岁以下过半':young===n/2?'40岁上下各半':'40岁及以上为主'
  const present=get('在岗'),branchCount=data.filter(s=>s.部门).length
  const size=dept?business:branchCount+'个部门'
  const detail=dept?unit+' · '+name+'，在册 '+n+' 人。':'覆盖 '+branchCount+' 个具名部门，单位在册 '+n+' 人。'
  const criteria='以当前行政归属统计，同一员工只计一次。'
  tag(0,'组织网络',size,detail,overview,criteria)
  const newcomers=get('新人')
  const entry='近三年首次加入集团的新人 '+share(newcomers,n)+'。'
  const focusEntry=dept&&newcomers>0&&newcomers*2>=n
  const entryTag='新人占'+pct(newcomers,n)
  if(dept&&newcomers)tag(0,'岗位与资历',entryTag,entry,'入职记录','按首次加入集团的日期计算，集团内调动不重复计入。')
  tag(0,'人员分布','男'+male+'人 · 女'+female+'人',gender,overview,'男女各自占在册人数的比例，仅描述队伍构成。')
  tag(0,'人员分布','党员占'+pct(party,n),partyLine,'组织党群汇总','包含预备党员，按组织汇总，未关联个人身份。')
  tag(0,'教育背景',school,edu,'学历与学位登记','按已取得的最高学位统计，硕士、博士不重复。')
  tag(0,'年龄与人员构成',age,years,overview,'按基准日周岁分组，40 岁整计入 40 岁及以上。')
  tag(0,'岗位与资历','十年司龄'+senior+'人','司龄满十年 '+share(senior,n)+'。','入职记录','从加入集团之日计算，跨部门变动不重置司龄。')
  if(doctor)tag(0,'教育背景','博士'+doctor+'人',edu,'学位登记','按已取得博士学位的人数统计。')
  c.measures[0]=[['在册',n+' 人'],['党员',party+' 人'],['男性',male+' 人'],['女性',female+' 人'],['硕博占比',pct(grad,n)]]
  r.questions.push(['党员和男女构成如何？',partyLine+gender],['硕士和博士各有多少人？',edu])
  if(curated)return
  const staff=x.org?.[1],short=num(x.org?.[0]?.现岗不足三年人数)
  const hires=num(staff?.本年入职且当前在册人数),rotate=num(staff?.年内已轮岗人数),promo=num(staff?.年内晋升人数)
  const base='现岗满五年 '+regular+' 人，不足三年 '+short+' 人。'
  const plan=staff?.快照次日至次年末计划轮岗人数
  const moves=[rotate?'年内轮岗 '+rotate+' 人':'',hires?'本年新入职且在册 '+hires+' 人':'',promo?'年度晋升 '+promo+' 人':''].filter(Boolean)
  const movement=(moves.length?moves.join('，')+'。':'')+(typeof plan==='number'?plan?'明年底前计划轮岗 '+plan+' 人。':'':'未来轮岗计划未登记。')
  const multi='有多岗经历 '+share(cross,n)+'。'
  const assign=short>0?'现岗不足三年'+short+'人':regular>n/2?'现岗五年过半':'队伍相对稳定'
  tag(1,'人员结构',assign,base,'任职记录','新到岗指现岗不足三年，含内部转岗。')
  tag(1,'人员变化','在岗'+present+'人','在册 '+n+' 人，当前在岗 '+present+' 人。','考勤记录','出差、休假等状态单列，不计为在岗。')
  tag(1,'到岗与异动',hires?'年内新入'+hires+'人':rotate?'年内轮岗'+rotate+'人':'年内新入职在册0人',(!hires&&!rotate?'年内新入职且在册 0 人。':'')+movement,'人员异动','以年内加入且仍在册人数为准。轮岗与晋升不增加编制。')
  tag(1,'部门人才结构','多岗经历'+cross+'人',multi,'主岗任职记录','曾任两个及以上不同主岗，兼岗不重复计入。')
  if(promo)tag(1,'到岗与异动','年度晋升'+promo+'人',movement,'年度晋升记录','年度统一晋升，按人统计。')
  const learn=f.learning?.[0],trained=num(learn?.培训),both=num(learn?.两者)
  const cert=get('持证'),valid=get('可比'),great=get('连优'),good=get('连良')
  const perf=valid?'近三年可比的 '+valid+' 人中，'+good+' 人每年均获良好及以上，其中 '+great+' 人连续优秀。':'尚无可连续比较的三年考核结果。'
  const study=trained?'年内 '+trained+' 人参加培训，其中 '+both+' 人也承担过项目。':'年内暂无培训记录。'
  const ability='持有职业资格 '+share(cert,n)+'。'
  const progress=f.directoryWork?.length?assignmentProgress(f.directoryWork):undefined
  const work=progress?.summary??study
  if(progress)r.questions.unshift(['哪些工作需要跟进？',clean(work)+progress.detail])
  const record=great?'连续优秀'+great+'人':good?'连续良好以上'+good+'人':cert?'持证'+cert+'人':'项目实践'+num(learn?.项目)+'人'
  tag(2,'年度表现',great?'连续优秀'+great+'人':'连续良好以上'+good+'人',perf,'2023—2025 年度考核','三个完整年度同一考核方案下，分别统计优秀及良好以上的人数。',great||good?'达标':'事实')
  tag(2,'资格与测评','持证'+cert+'人',ability,'职业资格','至少有一项资格登记，按人去重。')
  tag(2,'学习覆盖与工作实践','参训并参与项目'+both+'人',study,'培训与项目','同一年度两类记录的人员交集。')
  tag(2,'培训与项目参与','项目实践'+num(learn?.项目)+'人','年内有 '+num(learn?.项目)+' 人参与项目。'+study,'项目工时','按项目参与人员去重。')
  const task = progress?.tag??num(x.org?.[2]?.本年有任务登记人数)+'人承担任务'
  tag(2,'任务与研究成果',task,progress?clean(work)+progress.detail:'本年有任务记录 '+num(x.org?.[2]?.本年有任务登记人数)+' 人。','任务与成果登记',
    progress?'按员工统计最近分工，每人计一次。试运行、推进中和改期均需后续跟进。':'按员工统计年内有任务登记的人数。',progress?.pending.length?'关注':'事实')
  c.measures[1]=[['在册',n+' 人'],['在岗',present+' 人'],['现岗不足三年',short+' 人'],['年度晋升',promo+' 人']]
  c.measures[2]=[['连续优秀',great+' 人'],['连续良好及以上',good+' 人'],['职业资格',cert+' 人'],['培训及实践',both+' 人']]
  const priority=unitRow?priorities[name]:undefined
  if(unitRow&&priority){
    const index=name==='物业公司'?1:name==='商务运营公司'?3:2
    tag(index,['人员分布','轮岗与退休计划','任务与研究成果','工时与作息'][index],priority,unitRow.text[2],'单位重点工作与经营进度','与集团分单位进度采用相同统计期间和范围。',index===1||index===3||name==='研究中心'?'关注':name==='集团本部'?'事实':'达标')
    tag(0,'人员分布','四类岗位构成',unitRow.text[0],'在册人员分类','以主岗位归类，同一员工只计一次。')
  }
  const credentials:Bars=[['硕士',master],['博士',doctor],['40岁以下',young],['司龄满十年',senior]]
  const schoolTag=grad/n>.5?school:age
  r.info=[dept?unit:business,'在册 '+n+' 人','当日在岗 '+present+' 人',dept?'主要工作 · '+business:branchCount+' 个部门',...r.info.filter(v=>/^负责人|^分管领导/.test(v))]
  const crossPlan=num(staff?.轮岗与预计退休交集)
  const experienced=get('资深转岗'),recent=get('现岗未满三年')
  const background=experienced===recent?'均已在集团工作满三年':!experienced?'均为近三年加入集团的员工':
    '其中 '+experienced+' 人在集团已满三年，'+(recent-experienced)+' 人加入集团不足三年'
  const structure=recent?'现岗不足三年 '+recent+' 人，'+background+'。':''
  const ageGap=(young/n*100)-51.6
  const mix=Math.abs(ageGap)>=1?'40 岁以下占比较集团'+(ageGap>0?'高 ':'低 ')+Math.abs(ageGap).toFixed(1)+' 个百分点':
    '40 岁以下占比与集团接近，硕博占 '+pct(grad,n)
  const planned=num(plan)
  const rotation=f.rotation?counts(f.rotation):undefined
  const unassigned=rotation?.plan===planned?rotation.open:undefined
  const handover=planned?'至 2027 年底计划轮岗 '+planned+' 人'+(unassigned===undefined?'。':unassigned?'，其中 *'+unassigned+' 人*尚未明确接手人。':'，已全部明确接手人。')+
    (crossPlan?crossPlan+' 人轮岗与退休计划重合。':''):''
  const staffLead=handover?handover+base:(structure||base)+multi
  const turnover=unassigned?planned+' 人计划轮岗，'+unassigned+' 人尚未明确接手人':crossPlan?crossPlan+' 人拟在退休前轮岗，交接要提前':planned?'明年底前计划轮岗 '+planned+' 人，占在册的 '+pct(planned,n):
    recent?recent+' 人到岗未满三年，'+experienced+' 人已在集团工作满三年':'现岗已满五年的占 '+pct(regular,n)
  if(recent)tag(1,'到岗与异动','新到岗中司龄满3年'+experienced+'人',structure,'岗位生效日及集团入职日','按现岗任职不足三年与集团司龄满三年交叉统计。')
  const supply=crossPlan?crossPlan+' 人既计划轮岗又临近退休，轮岗前要明确由谁接手。':
    planned?'按计划轮岗日期倒排交接，先确认同一岗位的主办和替班是否会同时调出。':
    experienced?'对这 '+experienced+' 名有集团经验的员工，可先核实到新岗位后独立办结的第一项业务。':''
  const next=progress?.pending.length?progress.detail:''
  const workTitle = progress?.pending.length?progress.pending.length+' 人的分工还需跟进':'跟踪的 '+(progress?.people.length??0)+' 人均已完成分工'
  const parts:[string,string,string,string,Bars][]=[
    [mix,years+edu+'有十年以上集团工作经历的员工占 '+pct(senior,n)+'。','',schoolTag,credentials],
    [turnover,(structure||base)+movement,supply,assign,[['满五年',regular],['不足三年',short],['多岗经历',cross]]],
    [progress?workTitle:valid?'连续三年良好及以上占 '+pct(good,valid)+'，其中 '+great+' 人连续优秀':trained?'参训员工中 '+pct(both,trained)+' 参与了项目':'年内参与项目 '+num(learn?.项目)+' 人',work+perf,next,progress?task:record,[['参训',trained],['培训及项目',both],['持有资格',cert],['连续优秀',great]]]
  ]
  r.lead=[]
  r.tags=[]
  parts.forEach(([title,summary,next,primary,bars],index)=>{
    const where=name==='物业公司'?1:name==='商务运营公司'?3:2
    if(priority&&unitRow&&index===where){
      primary=priority
      title=priority
      summary=unitRow.text[2]+summary
    }
    if(index===0&&focusEntry){
      title=primary=entryTag
      summary=entry+summary
      next='核对新人带教分工和独立承担任务的进度。'
    }
    const chosen=[...new Set([primary,...c.panels[index].map(a=>a.label)])].filter(v=>!v.startsWith('党员')&&!/^男\d/.test(v)).slice(0,4)
    const d=r.dimensions[index]
    Object.assign(d,{tags:chosen,summary,proof:c.panels[index].map(a=>a.fact),next,bars})
    const concise=index===0?(focusEntry?entry:years)+edu:index===1?(unitRow&&where===1?unitRow.text[2]:'')+staffLead:unitRow&&priority&&where===2?unitRow.text[2]:progress?work:valid?perf:study
    const leadTitle=index===0&&focusEntry?entryTag:unitRow&&priority&&index===where?priority:[
      Math.abs(ageGap)>=10?(ageGap>0?'40岁以下占比高':'40岁以下占比低'):'年龄与学历',
      unassigned?'轮岗待交接':planned?'轮岗与接续':'岗位变化',
      progress?(progress.pending.length?'分工进展':'分工均已完成'):'人才表现'
    ][index]
    r.lead.push({title:leadTitle,text:concise.includes('*')?concise:concise.replace(/(\d+(?:\.\d+)? (?:人|项))/,s=>'*'+s+'*'),cue:['看构成','看变化','看结果'][index],index})
    r.tags.push(primary)
    c.titles[index]=title
  })
  r.questions.push(['新到岗和多岗经历各有多少人？',base+multi+movement],['持续优秀的员工有多少人？',perf+study])
}

function personal(x:Data,r:Reading,c:Coverage,tag:SetTag) {
  const person=x.person!, e=r.employee!, b=person.基本信息
  const first=rows(person.成就信息.个人贡献)[0]
  const owner=label(first.分工), task=label(first.事项), state=label(first.进展), outcome=label(first.个人贡献)
  const closed=resultWord(state), role=label(b.登记岗位)
  const contribution='“'+task+'”'+(state==='试运行'?'进入试运行':state==='在推进'?'仍在推进':state)+'。'+outcome+'。'
  const check=label(first.跟进)
  const duty:Record<string,string>={研究分析:'负责研究分析',负责开发:'负责开发',开发主办:'负责开发和验收准备',负责测试:'负责测试',产品设计:'负责产品设计',运行保障:'负责运行保障'}
  const experience=owner==='参与人'?'参与“'+task+'”。':owner==='牵头人'?'牵头“'+task+'”。':
    '在“'+task+'”中'+(duty[owner]??'担任'+owner)+'。'
  const workMonth=Number(label(first.日期).slice(5,7))
  const workPeriod=workMonth?label(first.日期).slice(0,4)+' 年 '+workMonth+' 月':'近期'
  const recent=workMonth?workMonth+' 月'+(owner==='牵头人'?'牵头':owner==='参与人'?'参与':'负责')+
    '“'+task+'”，'+(state==='在推进'?'尚在推进':state==='试运行'?'已进入试运行':state)+'。':experience
  const specialty=label(first.专长)||responsibilities[task]||task
  const roleTag=owner==='参与人'?'参与协作':owner==='牵头人'?'牵头协调':owner==='经办人'?'业务经办':owner==='协调人'?'组织协调':owner
  const action=check?check+'。':state==='试运行'?'“'+task+'”仍在试运行，结束时需明确是否正式采用。':!closed?'“'+task+'”仍在推进，下一次进度会请'+label(b.姓名)+'说明剩余工作和预计完成日期。':''
  const tenure=num(b.现岗整月), years=num(b.司龄整月)
  const span=(months:number)=>months===0?'不足1个月':months>=12?Math.floor(months/12)+'年'+(months%12?months%12+'个月':''):months+'个月'
  const length='现岗'+span(tenure), service='司龄'+span(years)
  const perf=e.performance,edu=e.educationTags[0]||label(b.最高学历)||service
  const study=e.qualifications.map(row=>row.slice(0,2).join(' ')).join('，')
  const lessons=(x.facts?.courses??[]).filter(m=>String(m.日期).startsWith('2026')).sort((a,b)=>String(b.日期).localeCompare(String(a.日期)))
  const cert=Array.from(new Set(rows(person.能力素质?.资格).filter(v=>label(v.颁发日期)<=r.date).map(v=>label(v.资格名称)).filter(Boolean)))
  const training=lessons.length?'年内参加 '+lessons.length+' 次培训，最近一次是“'+lessons[0].课程+'”。':'年内尚无培训记录。'
  const key=(cert[0]?.split(/[ （(]/)[0].replace('期货从业人员资格证书','期货从业资格')||label(lessons[0]?.主题)||roleTag)
  const desc=study?study+'。':''
  const base=(e.summary||r.dimensions[0].summary).replace(/，在岗[^。]+。$/,'。')+'现岗任职'+span(tenure)+'。'
  const career=e.career||r.dimensions[1].summary
  const skills=desc+(lessons.length?training.split('，').at(-1):'')+'在“'+task+'”中，'+outcome+'。'
  const assignment='工作分工与个人贡献'
  const proof='以登记的具体职责和结果为准，团队成果与个人贡献分开。'
  const yearsLine=[label(b.部门)||label(b.单位),role].filter(Boolean).join(' · ')+'，'+service+'，'+length+'。'
  const record=perf.summary
  const annualOutcome=workPeriod+'，'+outcome+'。'
  tag(0,'教育与计划',edu,base,'教育经历','按已取得的最高学位及对应专业统计。',/硕士|博士/.test(edu)?'达标':'事实')
  tag(0,'身份与任职年限',service,yearsLine,'加入集团日期','从加入集团起按整月计算。')
  tag(0,'任职时间与汇报关系',length,yearsLine,'现岗任职','只计算当前岗位的任职时间。')
  if(role)tag(0,'工作节点',role,yearsLine,'当前任职','按现任主岗统计。')
  tag(1,'近三年项目',roleTag,experience+outcome+'。',assignment,proof)
  tag(1,'岗位变动与经历',e.milestones.length>1?'多段任职':'现岗历练',career,'任职历史','按主要任职的实际生效日期排序。')
  tag(1,'主要转折',specialty,experience+'进度为'+state+'。'+outcome+'。',assignment,proof,closed?'达标':'事实')
  tag(2,'资格记录',cert.length?'资格'+cert.length+'类':'暂无资格登记',cert.length?desc:'暂无有效的资格登记。','职业资格','按资格类别去重。')
  tag(2,'学习重心与进阶',key,cert.length?desc:training,'学习与资格记录','优先展示已登记资格，其次为最近一次培训方向。')
  tag(2,'三年课程表','年内培训'+lessons.length+'次',training,'培训登记','只统计本年度已登记的培训。')
  tag(2,'学习与工作经历','实践 · '+roleTag,experience+outcome+'。',assignment,proof)
  tag(3,'历年考核',perf.tag,record,'年度考核记录','年度结果按实际考核周期比较，不把项目结果折入绩效。',(/优秀$|三年两优/.test(perf.tag)||perf.excellent!==undefined&&perf.rows.every(row=>['优秀','良好'].includes(row[1])))?'达标':'事实')
  tag(3,'工作成果',state==='在推进'?'工作推进中':'成果'+state,contribution,assignment,proof,closed?'达标':'关注')
  tag(3,'个人参与和集体成果',roleTag+' · '+state,experience+'进度为'+state+'。'+outcome+'。',assignment,proof,closed?'达标':'关注')
  if(e.award)tag(3,'考核与奖惩',e.award[2],e.award.join(' · '),'荣誉登记','按获奖年份和奖项单列。','达标')
  c.measures[0]=[['学历学位',edu],['专业',label(b.专业)||'未登记'],['集团司龄',span(years)],['现岗任职',span(tenure)]]
  c.measures[1]=[['现岗任职',span(tenure)],['近期分工',owner],['工作进展',state]]
  c.measures[2]=[['年内培训',lessons.length+' 次'],['培训学时',fmt(sum(lessons,'学时'))+' 小时'],['工作分工',owner]]
  c.measures[3]=[['年度表现',perf.tag],['近期事项',task],['进展',state]]
  const post=tenure<36&&years>=36?'已有 '+span(years)+' 集团经验，转入现岗 '+span(tenure):
    years<36?'入职 '+span(years)+'，现任'+role:edu+'，在'+role+'岗位已工作 '+span(tenure)
  c.titles=[post,task+' · '+owner+' · '+state,cert[0]||'学习与实践',perf.tag+'，'+task+state]
  r.lead=[]
  const parts=[
    ['专业与任职',base,tenure<12&&years>=12?'可从“'+task+'”了解转岗后哪些工作已能独立完成。':'',e.lead||base],
    ['近期分工',career+experience+outcome+'。','',recent],
    ['专业积累',skills,'',training+(cert.length?'持有'+cert[0]+'。':'')],
    ['绩效与成果',record+workPeriod+'，'+contribution,action,(perf.lead??perf.summary)+annualOutcome]
  ]
  r.tags=[edu,perf.tag,specialty,closed?roleTag:c.panels[3][1].label]
  parts.forEach(([title,summary,next,text],i)=>{
    const d=r.dimensions[i],tags=c.panels[i].map(a=>a.label)
    d.tags=tags.slice(0,3)
    d.summary=summary
    const records=d.proof.filter(v=>v&&v!=='当前范围没有足够的记录可供比较。')
    const facts=c.panels[i].map(s=>s.fact).filter(fact=>!clean(summary).includes(fact))
    d.proof=Array.from(new Set([...records,...facts]))
    if(!d.proof.length)d.proof=[clean(summary)]
    d.next=next
    r.lead.push({index:i,title,text,cue:['看履历',owner,'看实践',state][i]})
  })
  r.questions.unshift(['最近承担了什么工作？',recent+outcome+'。'],['哪些成果已落地，哪些还需跟进？',contribution+action])
  if(action)r.questions.splice(1,0,['这项工作下一步看什么？',contribution+action])
}

function workload(x:Data,r:Reading,c:Coverage,tag:SetTag) {
  const view=leaderView(x)
  if(!view){
    if(!x.person)return
    const month=x.facts?.months?.find(m=>m.月份==='2026-11')
    const days=num(month?.工作日),hours=num(month?.工时),i=r.dimensions.length-1
    const notes=days?'11 月有 '+days+' 个有效工作日，共计 '+fmt(hours)+' 小时。':'11 月没有有效工时记录。'
    const text=notes+'不足 10 个有效工作日，暂不比较月度负荷。'
    const hint=days?'有效出勤'+days+'天':'11月无工时记录'
    tag(i,'工时与打卡',hint,text,'11 月考勤','当月工作日不足 10 天时，只列实际投入。')
    tag(i,'月度明细','工时'+fmt(hours)+'小时',notes,'有效工时','按实际有工时记录的工作日计数。')
    c.titles[i]=notes
    c.measures[i]=[['有效工作日',days+' 天'],['实际工时',fmt(hours)+' 小时']]
    Object.assign(r.dimensions[i],{tags:[hint],summary:text,proof:[text],next:''})
    r.lead.push({title:'负荷与出勤',index:i,text,cue:'看出勤'})
    r.questions.push(['最近的工作投入如何？',text])
    return
  }
  const {now,prev,baseline}=view,person=!!x.person
  const i=r.dimensions.length-1,d=r.dimensions[i]
  const rate=now.rate.toFixed(1)+'%',daily=now.daily.toFixed(2)+' 小时'
  const diff=prev?now.rate-prev.rate:0,other=person?baseline?.median:groupMonth.rate
  const dev=other==null?0:now.rate-other
  const ref=person?'同部门其他员工中位数':'集团均值'
  const compare=other!=null&&x.path.length+Number(person)?Math.abs(dev)<.05?'与'+ref+'持平':(dev>0?'高于':'低于')+ref+' '+Math.abs(dev).toFixed(1)+' 个百分点':''
  const middle=!person&&x.path.length===2?organizationPosition(x,now.key)?.work:undefined
  const base=view.month+'日均 '+daily+'，'+(person?'个人':'')+'饱和度 *'+rate+'*'+(compare?'，'+compare:'')+'。'+(middle!=null?'集团内部门中位数为 '+middle.toFixed(1)+'%。':'')
  const trend=prev?'较上月'+change(diff)+'。':''
  const trips=now.key==='2026-11'?x.facts?.tripPurpose??[]:[],times=trips.length?sum(trips,'人次'):num(now.data.出差次数),leave=num(now.data.休假)
  const purpose=trips.map(t=>t.目的+' '+t.人次+' '+(person?'次':'人次')).join('、')
  const month=Number(now.key.slice(5))+'月'
  const travel=(times?'出差 '+times+(person?' 次':' 人次')+'，'+(trips.length>1?'主要为':trips.length?'目的为':'目的待补')+(trips[0]?.目的??''):'无出差')+(leave?'，休假 '+fmt(leave)+(person?' 天':' 人天'):'，无休假')+'。'
  const travelDetail=view.month+travel+(trips.length>1?'按目的分，'+purpose+'。':'')
  const intensity=other==null||Math.abs(dev)<.05?'饱和度'+rate:(dev>0?'高于':'低于')+(person?'部门中位数':ref)
  const hours='按当月有效人日和日标准工时 7 小时折算，工时不用于评价绩效。'
  const streak=view.series.findIndex(m=>m.daily<8.5)
  const high=streak<0?view.series.length:streak
  const highLabel=month+'高负荷'
  const loadClaim=person&&high>=3?'连续高负荷':person&&now.daily>=8.5?highLabel:intensity
  tag(i,person?'工时与打卡':'工时与作息',intensity,base+trend,'有效工时与考勤',hours)
  if(person&&now.daily>=8.5)tag(i,'工时与打卡',highLabel,base+trend,'月度有效工时','当月有效工作日不少于 10 天，日均工时达到 8.5 小时。','关注')
  if(person&&high>=3)tag(i,'工时与打卡','连续高负荷',view.series.slice(0,3).reverse().map(m=>m.key+' 日均 '+m.daily.toFixed(2)+' 小时').join('，')+'。','月度有效工时','连续三个月，每月有效工作日不少于 10 天且日均工时达到 8.5 小时。','预警')
  if(prev)tag(i,'近三年变化 · 总量与强度',Math.abs(diff)<.05?'负荷持平':diff>0?'负荷上升':'负荷回落',base+trend,'月度工时','比较最近两个完整月的饱和度。')
  tag(i,person?'差旅与休假':'出差与休假',times?trips.length?label(trips[0].目的)+(trips.length>1?'居多':'出差'):'出差'+times+'次':month+'无出差',travelDetail,'差旅记录','按出发月统计行程，按目的拆分。')
  tag(i,person?'差旅与休假':'出差与休假','休假'+fmt(leave)+(person?'天':'人天'),travelDetail,'月度休假','按当月实际休假天数合计。')
  const busy=!person&&now.key==='2026-11'&&sum(x.facts!.coverage,'本月高负荷')
  if(busy)tag(i,'新增工时与人员分布',month+'高负荷'+busy+'人','11 月日均工时达到 8.5 小时的有 '+busy+' 人。','11 月工时','当月有效工作日不少于 10 天，日均工时达到 8.5 小时，按员工去重。','关注')
  c.titles[i]=person&&high>=3?'连续 '+high+' 个月日均工时达到 8.5 小时':
    busy&&dev<=0?'整体负荷未超过集团均值，仍有 '+busy+' 人日均工时达到 8.5 小时':
    '饱和度 '+rate+(compare?'，'+compare:trend?'，'+trend:'')
  c.measures[i]=[['饱和度',rate],['日均工时',daily],['出差',times+(person?' 次':' 人次')],['休假',fmt(leave)+(person?' 天':' 人天')]]
  d.tags=c.panels[i].map(s=>s.label)
  const business=person?undefined:c.panels[i].find(t=>t.label===priorities[scopeName(x)??''])
  d.summary=base+trend+travel+(business?.fact??'')
  d.proof=Array.from(new Set([...c.panels[i].map(s=>s.fact),...d.proof]))
  const project=num(now.data.项目),before=num(prev?.data.项目)
  const shift=prev&&project>0&&before>0&&Math.abs(project-before)>=1?
    '项目工时从 '+fmt(before)+' 小时'+(project>before?'增至 ':'降至 ')+fmt(project)+' 小时。':''
  const population=busy?busy+' 人日均工时达到 8.5 小时，占在册的 '+pct(busy,x.count)+'。':''
  const sustained=person&&high>=3?'已连续 '+high+' 个月日均工时达到 8.5 小时。':''
  const highPoint=population||sustained
  d.summary+=highPoint+shift
  d.next=busy&&busy/x.count>=.2?'下月排班时，优先为这 '+busy+' 人中连续值班的员工安排轮休。':
    person&&high>=3?'下次排班前确认连续值班和补休安排，再决定是否调整分工。':''
  r.tags.push(business?.label??(busy?month+'高负荷'+busy+'人':loadClaim))
  const leadLoad=base+trend+highPoint+travel
  r.lead.push({title:'负荷与出勤',index:i,text:leadLoad+(business?.fact??''),cue:'看比较'})
  r.questions.push([prev?'工作负荷较上月有什么变化？':'最近的工作投入如何？',clean(base+trend+highPoint+shift)],
    [month+'出差和休假情况如何？',travelDetail])
}


function confirmed(r:Reading,c:Coverage,id:string) {
  const personal=!!r.employee
  const routes=personal?
    [['教育与计划','身份与任职年限','任职时间与汇报关系'],['近三年项目','主要转折','岗位变动与经历'],
      ['学习与工作经历','资格记录','测评记录'],['历年考核','个人参与和集体成果','工作成果'],['工时与打卡','出勤与时间分配','差旅与休假']]:
    [['人员分布','教育背景','年龄与人员构成'],['到岗与异动','轮岗与退休计划','各部门状态与岗位层次','部门人才结构'],
      ['年度表现','任务与研究成果','学习覆盖与工作实践'],['工时与作息','新增工时与人员分布','出差与休假']]
  const route=(label:string,i:number,n:number)=>{
    const rules:[RegExp,string][] = personal?[
      [/博士|学士|硕士|专业背景/,'教育与计划'],[/资格|证书|认证/,'资格记录'],[/年度|绩效|连续|年优秀|年良好|三年/,'历年考核'],
      [/休假|年假|出差/,'差旅与休假'],[/加班|负荷|饱和/,'工时与打卡']
    ]:[
      [/轮岗|接替|接续|交接|退休/,'轮岗与退休计划'],[/空编/,'各部门状态与岗位层次'],[/晋升/,'部门人才结构'],
      [/绩效|优秀|良好/,'年度表现'],[/签约|合同|验收|延期|研发|调研|应用|采纳|获奖/,'任务与研究成果'],
      [/出差|休假|延休|年假/,'出差与休假'],[/持续高负荷/,'新增工时与人员分布']
    ]
    return rules.find(([test])=>test.test(label))?.[1]??routes[i][n%routes[i].length]
  }
  r.dimensions.forEach((d,i)=>{
    d.tags.forEach((text,n)=>{
      if(c.panels[i].some(s=>s.label===text))return
      const s=signalFor(r,id,text)
      c.panels[i].push({...s,panel:route(text,i,n)})
    })
  })
}

function context(x:Data,r:Reading,c:Coverage,tag:SetTag){
  const i=r.dimensions.length-1
  if(!x.person){
    const f=x.facts!,d=f.coverage,n=x.count
    const retirement=num(x.org?.[1]?.未来三年预计退休人数),managers=sum(d,'正副职')
    const registered=num(x.org?.[2]?.历史360受评人数)
    const training=num(f.learning?.[0]?.培训),both=num(f.learning?.[0]?.两者)
    const present=sum(d,'在岗')
    if(managers)tag(0,'分管范围与部门组织网络','正副职'+managers+'人','在册 '+n+' 人，正副职共 '+managers+' 人。','行政岗位','按登记岗位去重，未单独计算兼任职务。')
    tag(0,'管理人数与规模变化','在册'+n+'人','在册 '+n+' 人，其中当天在岗 '+present+' 人。','花名册与考勤','在册人数按当前组织归属去重。')
    tag(1,'各部门状态与岗位层次','在岗率'+pct(present,n),'在册 '+n+' 人，当前在岗 '+present+' 人。','人员状态','当日在岗人数除以当前在册人数。')
    if(retirement)tag(1,'轮岗与退休计划','三年内退休'+retirement+'人','未来三年预计退休 '+share(retirement,n)+'。','预计退休日期','按预计退休日期落在未来三年内统计，尚未确定退休安排。')
    if(registered)tag(2,'资格与测评','参评'+registered+'人','有过 360 度测评的员工 '+share(registered,n)+'。','历史测评记录','仅表示参加过测评，不用于比较评价高低。')
    if(training)tag(2,'培训之后与团队表现','参训员工项目参与率'+pct(both,training),'当年 '+training+' 名参训员工中，'+both+' 人也参与了项目。','本年培训和项目工时','同年两项记录有交集，不能据此认定培训带来绩效提升。')
    tag(2,'年度表现','连续良好及以上'+sum(d,'连良')+'人',c.panels[2][0].fact,'年度考核记录','以三年均为良好或优秀统计，包含连续三年优秀。')
  }else{
    const milestones=r.employee!.milestones
    if(milestones.length){
      const history=milestones.map(row=>row.join(' · ')).join('。')
      tag(1,'任职轨迹',milestones.at(-1)![0]+'到岗',history,'任职历史','按现岗生效时间展示，列出最近三段任职。')
      tag(1,'近三年重点经历',label(x.person.成就信息&&rows(x.person.成就信息.个人贡献)[0].进展),c.panels[1][0].fact,'工作分工','以最近一次工作进展为准。')
    }
    const skills=(x.facts?.skills??[]).filter(t=>t.等级==='掌握')
    if(skills.length){
      const distinct=new Set(skills.map(t=>t.技能))
      tag(2,'测评记录','掌握'+distinct.size+'项技能','已登记掌握的技能有'+[...distinct].join('、')+'。','技能登记','按技能名称去重。')
    }
    if(r.employee!.award)tag(3,'近期表现','近年获奖',r.employee!.award.join(' · '),'奖惩登记','仅展示已确认且未撤销的奖励。')
    tag(3,'本年研究项目',label(rows(x.person.成就信息.个人贡献)[0].分工),c.panels[3][2].fact,'项目角色与阶段','项目分工与个人贡献分别核对。')
  }
  const v=leaderView(x)
  if(!v)return
  const a=v.now.data,project=num(a.项目),hours=v.now.hours
  const lines=v.series.map(m=>m.key+' · 饱和度 '+m.rate.toFixed(1)+'%').reverse().join('，')+'。'
  if(project&&hours>0)tag(i,x.person?'出勤与时间分配':'部门投入分布','项目占'+pct(project,hours),v.month+'投入项目 '+fmt(project)+' 小时，占有效工时 '+pct(project,hours)+'。','项目工时记录','以完整月的有效工时为分母。')
  if(v.series.length>1){
    const hi=v.series.reduce((a,b)=>a.rate>=b.rate?a:b)
    tag(i,x.person?'月度明细':'年度累计与月度变化',Number(hi.key.slice(5))+'月负荷最高',lines,'月度工时','比较最近 '+v.series.length+' 个连续完整月的工时饱和度。')
  }
}

import { counts, withRotation } from './rotation.ts'

const loadQuestion='本月高负荷和持续高负荷各有多少人？'
const staffingQuestion='年度晋升和退休交接情况如何？'

function linkPersonnel(x:Data,r:Reading) {
  if(x.tags?.length||(x as Data&{release?:string}).release!==scopeRelease)return
  const d=r.dimensions.at(-1)
  if(!d)return
  if(x.person){
    const track=x.person.关键历练?.年度晋升序列
    if(track){
      const promotion='2026 年度晋升，'+track+'序列。'
      r.dimensions[1].proof.push(promotion)
      r.questions.push(['今年是否晋升？',promotion])
    }
    if(r.scenarioId)return
    const view=leaderView(x)
    if(view?.now.key!=='2026-11')return
    const current=view.series.slice(0,3)
    const continuous=current.length===3&&current.every(m=>m.daily>=8.5)
    if(!continuous)return
    const delay=num(x.person.工作投入?.年假推迟次数)
    const fact='9—11 月连续高负荷，日均有效工时依次为 '+[...current].reverse().map(m=>m.daily.toFixed(2)).join('、')+' 小时。'+(delay?'年假已推迟 '+delay+' 次。':'')
    if(!d.tags.includes('连续高负荷'))d.tags.unshift('连续高负荷')
    if(!r.tags.includes('连续高负荷'))r.tags.unshift('连续高负荷')
    if(!d.summary.includes('日均工时达到 8.5 小时'))d.summary+=fact
    else if(delay)d.summary+='年假已推迟 '+delay+' 次。'
    d.proof.push(fact)
    r.questions.push(['最近三个月是否持续高负荷？',fact])
    return
  }
  const rows=x.facts?.coverage
  if(!rows?.length||!rows.every(row=>typeof row.持续高负荷==='number'))return
  const total=(key:string)=>sum(rows,key)
  const high=total('本月高负荷'),repeat=total('持续高负荷'),delay=total('持续高负荷两次延休')
  const staff='今年晋升 '+total('年度晋升')+' 人。未来三年预计退休 '+total('预计退休')+' 人，其中一年内 '+total('一年内退休')+' 人，'+total('待接手')+' 人尚未确定接手人。'
  const fact='11 月高负荷 '+high+' 人，其中 '+repeat+' 人已连续三个月高负荷。'+(delay?'这 '+repeat+' 人中有 '+delay+' 人已两次推迟年假。':'')
  r.questions.push([loadQuestion,fact],[staffingQuestion,staff])
  if(r.scenarioId)return
  r.dimensions[1].proof.push(staff)
  if(total('一年内退休')&&!r.dimensions[1].summary.includes('一年内'))r.dimensions[1].summary+=staff.slice(staff.indexOf('。')+1)
  if(!d.summary.includes('持续高负荷')&&!d.summary.includes('连续三个月高负荷')&&repeat)
    d.summary+='其中 '+repeat+' 人已连续三个月高负荷。'
  d.proof.push(fact)
  if(repeat){
    const label=repeat+'人持续高负荷'
    d.tags.unshift(label)
    r.coverage?.panels[3].unshift({key:'load/continuous',subject:r.name,period:'2026 年 9—11 月',dimension:d.name,
      panel:'新增工时与人员分布',label,meaning:'关注',rule:loadRule,source:'员工月度工时与休假变更',fact})
  }
}

export function enrich(x:Data,r:Reading,id?:string):Reading {
  const result=withRotation(enrichScope(x,r,id),x)
  linkPersonnel(x,result)
  return result
}
function enrichScope(x:Data,r:Reading,id?:string):Reading {
  const curated=!!id
  if(!hasCoverage(x))return withReview(r,x)
  const c:Coverage={panels:r.dimensions.map(()=>[]),titles:[],measures:[]}
  const tag:SetTag=(i,panel,text,fact,source,rule,meaning='事实')=>{
    if(!text||c.panels[i].some(t=>t.label===text))return
    const dimension=r.dimensions[i].name
    c.panels[i].push({key:[dimension,panel,text].join('/'),subject:r.name,period:'截至 '+r.date,dimension,panel,label:text,meaning,rule,source,fact:clean(fact)})
  }
  r.questions=[...r.questions]
  if(!x.person)team(x,r,c,tag,curated)
  else if(!curated&&r.employee)personal(x,r,c,tag)
  if(id)confirmed(r,c,id)
  else {
    workload(x,r,c,tag)
    context(x,r,c,tag)
  }
  if(x.facts?.destinations?.length){
    const month=destinationDetail(x),year=destinationDetail(x,true)
    r.dimensions.at(-1)!.proof.push(month,year)
    r.questions.push(['本月出差去了哪里？',month],['年内出差去了哪里？',year])
  }
  if(!x.person){
    const present=sum(x.facts!.coverage,'在岗')
    r.questions.push(['统计人员状态','在册 '+fmt(x.count)+' 人，当日在岗 '+fmt(present)+' 人，在岗率 '+pct(present,x.count)+'。'])
  }
  r.coverage=c
  return withReview(r,x)
}

export function scopeQuestions(r:Reading) {
  const available=r.questions.map(([q])=>q)
  const work=r.employee?'最近承担了什么工作？':'哪些工作需要跟进？'
  const rotation=r.rotation?.label?r.rotation.question:undefined
  const focus=[
    work,r.review?'360评价中，哪些表现得到认可？':undefined,
    r.employee?'这项工作下一步看什么？':'持续优秀的员工有多少人？',
    r.employee&&r.employee.performance.rows.length?'近三年绩效有什么变化？':undefined,
    rotation,'工作负荷较上月有什么变化？','最近的工作投入如何？'
  ]
  return [...new Set([...focus.filter((q):q is string=>!!q&&available.includes(q)),...available])]
}

export function scopeAnswer(r:Reading|undefined,q:string){
  if(r?.rotation&&/轮岗|轮入|轮出|交流到岗|原岗接手/.test(q))return r.rotation.answer
  const reply=reviewAnswer(r?.review,q)
  if(reply){
    const assessment=r?.employee&&/年度|绩效|考核/.test(q)?clean(r.employee.performance.summary):''
    return [assessment,...reply].filter(Boolean).join(' ')
  }
  if(r&&/持续高负荷|连续高负荷|连续.{0,5}月.{0,6}负荷|高负荷.{0,6}(多少|几人)/.test(q)&&!/哪些人|哪几人|谁/.test(q)){
    const result=r.questions.find(([question])=>question===loadQuestion||question==='最近三个月是否持续高负荷？')
    if(result)return clean(result[1])
  }
  if(!r?.coverage)return
  const exact=r.questions.find(([question])=>question===q)
  if(exact)return clean(exact[1])
  if(!r.scenarioId){
    const answer=(key:string)=>r.questions.find(([question])=>question===key)?.[1]
    if(/哪些工作需要跟进|分工进展|哪些工作还没完成/.test(q)){
      const result=answer(r.employee?'哪些成果已落地，哪些还需跟进？':'哪些工作需要跟进？')
      if(result)return clean(result)
    }
    if(/工时为什么变化|饱和度|工作负荷|工作投入|高负荷/.test(q)){
      const result=answer('工作负荷较上月有什么变化？')||answer('最近的工作投入如何？')
      if(result)return clean(result)
    }
    if(/^(本月|11月)?(出差和休假|出差目的有|出差去做什么)/.test(q)){
      const travel=answer('11月出差和休假情况如何？')
      if(travel)return clean(travel)
    }
  }
  if(/目的地|出差.*(去哪|哪里|城市)|差旅地图/.test(q))return r.questions.find(([question])=>question===(/累计|年内|今年/.test(q)?'年内':'本月')+'出差去了哪里？')?.[1]
  if(!r.employee&&/人员状态|在岗率|在岗人数/.test(q))return r.questions.find(([question])=>question==='统计人员状态')?.[1]
  if(!r.employee&&/党员|党群|男女|性别|硕士|博士|硕博|学历/.test(q)){
    const groups=r.coverage.panels[0].filter(s=>/党员|党群/.test(q)&&s.label.includes('党员')||/男女|性别/.test(q)&&s.label.startsWith('男')||/硕士|博士|硕博|学历/.test(q)&&s.panel==='教育背景')
    return Array.from(new Set(groups.map(s=>s.fact))).join('')||undefined
  }
}
