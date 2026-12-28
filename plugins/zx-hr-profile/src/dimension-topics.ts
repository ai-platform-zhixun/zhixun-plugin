import { net, flow, firstStaff, currentStaff, latestFlow, netMonth, serialChange, professional, totals, techMonth, groupLoad, priority, middle, allocation, workChange, techCompare, teamLoad } from './personnel-rollup.ts'
import { absence, assessment, delivery, fmt, plain, roles, travel, work, type Row } from './reading-basis.ts'
import { monthly, units, departments } from './reading-examples.ts'
import { examples, type Bars, type Reading } from './executive-reading.ts'
import { ratings, unrated } from './group-insights.ts'

export type Method = '比' | '拆' | '联' | '缺'
export type Check = [Method, string]
export type Plot = {
  kind: 'line' | 'bars' | 'parts' | 'timeline' | 'matrix' | 'skills'
  title: string
  unit: string
  benchmark?: number
  previous?: number[]
  points: Bars
  rows: Row[]
}
export type Topic = {
  name: string
  insight: string
  context: string
  plots: Plot[]
  checks: Check[]
  evidence: Row[]
}
export type TopicPage = {
  summary: string
  source: string
  topics: Topic[]
  metrics: [string,string][]
}

const plot = (title:string, points:Bars, unit='人', kind:Plot['kind']='bars'):Plot =>
  ({title,points,unit,kind,rows:[]})
const matrix = (title:string, rows:Row[], kind:Plot['kind']='matrix'):Plot =>
  ({title,rows,kind,points:[],unit:''})
function topic(name:string, insight:string, charts:Plot[], checks:Check[], evidence:Row[]):Topic {
  return {name,insight:plain(insight),context:'',plots:charts.filter(p=>p.rows.length||p.points.length),
    checks:checks.map(([method,text])=>[method,plain(text)]),evidence}
}
const trend = (title:string, values:number[],unit='人') =>
  plot(title,values.map((n,i)=>[(12-values.length+i||12)+' 月',n]),unit,'line')
const pick = (records:Row[], ...keys:string[])=>records.filter(([label])=>keys.includes(label))
const change = (n:number,unit:string) => n===0?'持平':(n>0?'增加 ':'减少 ')+fmt(Math.abs(n))+' '+unit

// Every topic addresses one management question. A method appears only with a concrete observation.
function organization(id:'group'|'dept', index:number, rows:Row[]):Topic[] {
  const group=id==='group'
  const source=(...keys:string[])=>pick(rows,...keys)
  const team=roles[id]
  const progress=delivery[id]
  const headcount=monthly[id][0].values
  const series=work(id), end=series.at(-1)!, prior=series.at(-2)!
  if(index===0)return group?[
    topic('岗位与人员分布','本部现岗不足三年占 17.7%，比所属机构高 15.1 个百分点。',[
      plot('四类主岗',team,'人','parts'),plot('各单位在册',units.map(u=>[u.name,u.staff]))],[
      ['拆','业务 605 人、技术 596 人，两类相差 9 人。兼岗只计主岗。'],
      ['联','本部现岗不足三年的 66 人中，35 人已有三年以上集团经验，31 人加入集团未满三年。']
    ],source('岗位构成','现岗年限')),
    topic('年龄与专业背景','40 岁以下员工过半。硕博员工中有 321 人具备名校学习经历。',[
      plot('40 岁以下分布',[['本部',166],['所属机构',625]],'人','parts'),
      plot('学历与院校经历',[['硕士',523],['博士',70],['名校经历',472]])],[
      ['比','本部 40 岁以下占 44.6%，所属机构占 53.9%，相差 9.3 个百分点。'],
      ['联','在册 1,532 人中，硕博共 593 人。名校经历与学历有交集。'],
      ['缺','11 人未登记院校，名校占比按有记录的 1,521 人计算。']
    ],source('年龄结构','学历结构','院校经历')),
    topic('跨单位协作','48 项重点工作中有 14 项跨单位，11 项已验收。尚未验收的 3 项要对照各自计划日期。',[
      plot('重点工作分工',[['单一单位',34],['跨单位',14]],'项','parts'),
      plot('跨单位进度',[['已验收',11],['未验收',3]],'项','parts')],[
      ['拆','按牵头单位归属统计，协作单位不重复计算。'],
      ['联','项目分工与验收结果按同一项目核对，不能把未验收都算成延期。']
    ],pick(assessment(id,2).records,'重点工作','跨单位协作'))
  ]:[
    topic('专业分工与协作','52 人中 44 人在业务一线。六项重点工作有四项需要跨组完成。',[
      plot('专业组人数',team,'人','parts'),plot('任务分工',[['跨组',4],['组内',2]],'项')],[
      ['拆','交易运行、基础设施和灾备保障合计 44 人，技术管理 8 人。'],
      ['联','设备更新由基础设施组更换，交易运行组验证交易功能，两个环节都要安排人。']
    ],source('专业分工','跨组任务')),
    topic('队伍构成','40 岁以下占比比集团低 20.8 个百分点，16 人中已有 12 名骨干。',[
      plot('40 岁以下占比',[['二部',30.8],['集团',51.6]],'%'),
      plot('学历与院校经历',[['硕士',33],['博士',4],['名校经历',37]])],[
      ['比','二部 16 / 52 人，集团 791 / 1,532 人。'],
      ['联','硕博和名校经历各 37 人，两者均具备的有 30 人。']
    ],source('人员构成','学历与院校')),
    topic('年轻骨干牵头','年轻骨干牵头的工作从 2 项增至 4 项，其中 3 项已验收。',[
      plot('40 岁以下骨干牵头',[['上年',2],['今年',4]],'项'),
      plot('设备更新',[['已更换',8],['待更换',2]],'台','parts')],[
      ['比','今年比上年多承担 2 项，链路扩容、网关升级和告警优化已验收。'],
      ['缺','最后两台设备尚未投用，整体验收还需验证同时投用与故障恢复。']
    ],source('年轻骨干','运行保障'))
  ]
  if(index===1)return group?[
    topic('在册增减',flow+latestFlow,[
      trend('月末在册',headcount),plot('年内人员变化',[['新增',68],['减少',32]],'人次')],[
      ['比','年初 '+firstStaff+' 人，11 月末 '+currentStaff+' 人，11 月净增 '+netMonth+' 人。'],
      ['拆','9—11 月分别净增 '+serialChange+' 人，集团内部调动不计入集团净增。']
    ],source('年内净增')),
    topic('编制与空缺','本部、飞创和物业合计空编 19 个，占集团空编的 79.2%。',[
      plot('空编分布',[['本部',9],['飞创',6],['物业',4],['其他',5]],'个')],[
      ['比','核定 1,556 人，在册 1,532 人，编制使用率 98.5%。'],
      ['缺','本部空编 9 个，优先核对其中哪些岗位暂时无人承担。']
    ],source('岗位缺口')),
    topic('退休与轮岗接续','物业未来一年有 3 个岗位尚未确定接替人，其中 1 人将先轮岗、后退休。',[
      plot('未来三年预计退休',[['物业',totals.property.retiring],['其他单位',totals.workforce.retiring-totals.property.retiring]],'人','parts'),
      plot('物业未来一年接续',[['已明确',totals.property.withinYear-totals.property.open],['待明确',totals.property.open]],'人','parts')],[
      ['拆','集团未来三年预计退休 68 人，物业占 54.4%。'],
      ['联','4 人同时在轮岗和退休计划中，不能重复计算。'],
      ['缺','物业有 1 人明年 3 月轮岗、6 月退休，交接应在 3 月前完成。']
    ],source('退休接续','轮岗安排')),
    topic('年度晋升','年度统一晋升 '+totals.workforce.promotions+' 人，约七成走专业技术序列。',[
      plot('年度晋升序列',[['专业技术',professional],['管理',totals.promoted]],'人','parts')],[
      ['拆','专业技术序列占 68.6%，管理序列占 31.4%。'],
      ['联','晋升是岗位或职级变化，不计入在册人数增减。']
    ],source('年度晋升'))
  ]:[
    topic('人员增减与去向','本月一线增加 3 人，技术管理组调出 1 人，部门净增 2 人。',[
      trend('月末在册',headcount),plot('本月异动',[['新入职',1],['内部到岗',2],['调出',1]])],[
      ['比','全体从 50 人增至 52 人，一线从 41 人增至 44 人。'],
      ['拆','张晨到交易运行组，两名内部到岗员工分别到基础设施和灾备保障组。']
    ],source('人员变化','新增去向','管理组')),
    topic('退休与接替','未来一年 2 人退休。设备维护已有接替人，灾备恢复的指挥工作仍需验证。',[
      matrix('接替任务',[['设备维护','接替人已明确',''],['日常巡检','2 人可独立完成',''],['恢复指挥','待独立演练','']])],[
      ['联','郑莹练过备用系统切换，薛晴练过交易结果核对。'],
      ['缺','陈岳预计 2027 年 5 月退休，两人均未独立主持整场恢复。']
    ],source('退休安排','交接验证')),
    topic('年度晋升','本年度晋升 4 人，3 人在一线。',[
      plot('晋升人员分布',[['一线',totals.tech.promotions-totals.techManagers],['技术管理',totals.techManagers]],'人','parts')],[
      ['拆','按年度统一批次统计。一线占 75%，不把晋升计入本月净增。']
    ],source('年度晋升'))
  ]
  if(index===2)return group?[
    topic('持续表现与新人','连续三年良好及以上的 '+ratings.good+' 人中，'+ratings.excellent+' 人连续优秀。新人中有 '+ratings.newExcellent+' 人获过优秀。',[
      matrix('年度考核 · 按人去重',[['统计范围','优秀','良好及以上'],['连续三年',ratings.excellent+' 人',ratings.good+' 人'],['新人至少一次',ratings.newExcellent+' 人',ratings.newGood+' 人']])],[
      ['拆',fmt(ratings.complete)+' 人记录完整。良好及以上包含优秀，两列不能相加。'],
      ['联','按首次加入集团算，近三年加入的 '+ratings.newcomers+' 人中有 '+ratings.rated+' 人已参评。'],
      ['缺',unrated+' 名新人尚无考核记录，不判断其绩效。']
    ],source('持续表现','新人表现')),
    topic('重点工作交付','到期 38 项中 36 项已验收，剩余两项分别等待线路复测和产区补访。',[
      plot('所重点工作',[['已验收',progress.done],['按期推进',progress.total-progress.done-progress.late],['延期',progress.late]],'项','parts')],[
      ['拆','另有 10 项未到计划验收时间。'],
      ['联','跨单位的 14 项中已验收 11 项，协作部门不重复计数。'],
      ['缺','本部需确认线路复测，研究中心还缺两个产区的走访记录。']
    ],source('重点工作','跨单位协作')),
    topic('研发交付与上线','飞创同类需求交付快了 3 天，其中 2 天来自排队时间缩短。',[
      plot('平均交付周期',[['二季度',15],['三季度',12]],'工作日'),
      plot('首次验收通过率',[['二季度',86],['三季度',92]],'%')],[
      ['比','两季度各 50 项同类需求，首次通过从 43 项增至 46 项。'],
      ['拆','等待开发从 5 天降至 3 天，其他环节合计缩短 1 天。'],
      ['缺','计划上线 16 项，已上线 15 项，客户报表改版仍待接口复测。']
    ],source('飞创交付','飞创上线')),
    topic('对外签约与营收','飞泰新签额增长 24%，增量的四分之三来自老客户。同期营收增长 20%。',[
      plot('新签合同金额',[['去年同期',3000],['今年前11月',3720]],'万元'),
      plot('营收来源',[['往年合同',2080],['本年合同',1280]],'万元','parts')],[
      ['比','新签 44 → 48 份，营收 2,800 → 3,360 万元。'],
      ['拆','新签增量 720 万元中，老客户贡献 540 万元，新客户贡献 180 万元。'],
      ['联','本年签约与当年确认收入分开核对，往年合同贡献当期营收的 61.9%。']
    ],source('飞泰签约','飞泰营收')),
    topic('调研获奖与采纳','16 项已采纳成果中，11 项未获奖。只看奖项会漏掉这些业务应用。',[
      plot('调研与应用',[['完成',42],['获奖',8],['采纳',16]],'项'),
      plot('业务去向',[['品种研究',7],['交割规则评估',5],['产业服务',4]],'项','parts')],[
      ['比','较去年同期，完成多 6 项，获奖多 3 项，采纳多 5 项。'],
      ['联','5 项既获奖又被采纳，3 项获奖成果尚未采纳。']
    ],source('调研成果'))
  ]:[
    topic('交易保障与交付','连续 11 个月无重大故障，两次高峰都由部门独立保障。',[
      plot('六项重点工作',[['已验收',progress.done],['按期推进',progress.total-progress.done-progress.late],['延期',progress.late]],'项','parts')],[
      ['联','两次高峰均未请外部人员应急接管。'],
      ['缺','到期 5 项有 4 项完成，灾备演练还需先通过通信线路复测。']
    ],[...source('业务保障'),...pick(assessment(id,0).records,'运行保障')]),
    topic('部门与员工绩效','部门连续两年优秀。44 人有完整三年考核，5 人连续优秀。',[
      matrix('部门年度考核',[['2023 年','良好',''],['2024 年','优秀',''],['2025 年','优秀','']],'timeline')],[
      ['比','2023 年为良好，2024、2025 年均为优秀。2026 年结果尚未公布。'],
      ['拆','员工另按个人考核记录统计，2 人持续处于中低绩效档。']
    ],source('组织绩效','持续表现')),
    topic('带教与独立操作','独立完成常规变更的人数由 9 人增至 11 人，新增的两人来自原有队伍。',[
      plot('能独立变更的人数',[['跟岗前',9],['跟岗后',11]])],[
      ['联','两人各独立操作 2 次，4 次均一次通过。'],
      ['缺','常规操作已验证，重大故障的独立指挥仍需单独演练。']
    ],source('跟岗培养')),
    topic('成果应用','8 项成果中 5 项已使用，两项规则被其他部门采用。',[
      plot('成果推进阶段',[['已用',5],['试用',2],['待评审',1]],'项','parts')],[
      ['比','二部共 8 项，同类部门中位数 4 项。'],
      ['联','首个试用部门跟踪 4 周，无效告警减少 62 次，核对减少 9 小时。'],
      ['缺','还需对照漏报记录，才能判断是否适合扩大使用范围。']
    ],source('成果应用','应用效果'))
  ]
  const scale=group?'人次':'人天'
  const groupRate=work('group').at(-1)!.rate
  const load=group
    ? topic('持续负荷与轮休',groupLoad+priority,[
      plot('持续高负荷人员',Object.entries(totals.units).map(([name,v])=>[name,v.sustained]),'人','parts')],[
      ['联','商务运营的 3 人既持续高负荷又两次推迟年假，其中洗车场 2 人、运营部主管 1 人。'],
      ['缺','优先为这两个岗位提供人员支持，保障正常休假。']
    ],source('轮休保障','休假安排'))
    : topic('工时去向与人员负荷',workChange+allocation,[
      plot('有效工时分配',[['项目',techMonth.project],['值守及其他',Number((techMonth.hours-techMonth.project).toFixed(2))]],'小时','parts'),
      plot('本月负荷分布',[['高',techMonth.busy],['中等',middle],['较低',techMonth.low]],'人','parts')],[
      ['拆','按日均有效工时分档，高负荷为至少 8.5 小时，中等为 7 至不足 8.5 小时，较低为不足 7 小时。'],
      ['联',teamLoad+'持续高负荷的员工为陈岳、高帆、李安。']
    ],source('工时去向','环比变化','人员分布'))
  return [
    topic('饱和度与变化',group?'商务运营公司饱和度最高，达 119.6%。日班平均 18:44 下班，比集团晚 24 分钟。':
      techCompare,[
      trend('近 3 个月饱和度',series.map(m=>m.rate),'%'),
      {...plot((group?'各单位':'同类部门')+' · 对比集团 '+groupRate+'%',group?units.map(u=>[u.name,u.rate]):departments,'%'),benchmark:groupRate}],[
      ['比','11 月饱和度 '+end.rate.toFixed(1)+'%，环比提高 '+(end.rate-prior.rate).toFixed(1)+' 个百分点。'+(group?'集团日班平均 18:20 下班。':'其余五个科技部门按人日加权的饱和度为 '+totals.peer+'%。')],
      ['拆',fmt(end.hours)+' 小时 ÷（'+fmt(end.days)+' 人日 × 7 小时），日均 '+(end.hours/end.days).toFixed(2)+' 小时。']
    ],[...rows.slice(0,series.length),...source('机构比较')]),
    load,
    topic('出差目的与变化',group?'出差增加 88 人次。联调上线和市场调研合计增加 70 人次，占增量的 79.5%。':
      '出差人次从 10 降至 8，人天从 18 增至 22。主要变化是两项系统测试用时增加。',[
      {...plot('出差目的 · 10 月与 11 月',travel[id].map(([name,value])=>[name,value]),scale),previous:travel[id].map(t=>t[2])}],[
      ['比',group?'10 月 199 人次，11 月 287 人次，涉及 250 人。':'联调测试从 10 人天增至 18 人天。'],
      ['拆',group?'联调上线 102 人次、市场调研 100 人次，合计占 70.4%。':'备用系统测试 12 人天、网关测试 6 人天，另有设备验收和现场协调各 2 人天。'],
      ['联',group?'有 6 组行程同地同期，按拜访对象和任务判断能否合并。':'两项测试占当月出差的 81.8%，应与日常值守安排一起核对。']
    ],source(group?'差旅去向':'出差安排')),
    topic('休假与替班',group?'342 人休假 864 人天，较上月多 61 人天。17 人推迟休假，其中 5 人已推迟两次。':
      '本月 13 人休假 36 人天，长期病假和丧假各涉及 1 人，另有 2 人延后休假。',[
      plot('11 月假别',absence[id],'人天','parts')],[
      ['比',group?'10 月 803 人天，11 月 864 人天。':'10 月 29 人天，11 月 36 人天，增加 7 人天。'],
      ['拆',group?'9 人长期病假，6 人休丧假。病假人天包括其他短期病假。':'年假 18 人天，占全部休假的一半。'],
      ['缺',group?'优先保障反复延休人员的休假权益。':'兼任职责有重叠，暂不宜继续增加兼任负担。']
    ],source('休假安排'))
  ]
}

function employee(id:string,index:number,r:Reading,rows:Row[]):Topic[] {
  const d=r.dimensions[index],e=r.employee
  const base=assessment(id,index)
  const raw=base.records
  if(index===0){
    const schools=e?.records.filter(a=>a[0]!=='当前岗位')??[]
    const current=e?.records.filter(a=>a[0]==='当前岗位')??[]
    const path=e?.educationTags.find(t=>t.startsWith('入职后'))
    const background=e?.background
      ? e.background+'。'+(path?path+'。':'') : raw[0].slice(1).join('，')+'。'
    return [
      topic('教育与专业背景',background,[
        matrix(schools.length?'教育经历':'岗位记录',schools.length?schools:raw.slice(0,1),'timeline')],[
        ...(schools.length>1?[['比',schools[0][2]+' → '+schools.at(-1)![2]] as Check]:[]),
        ['联',current.length?current[0].slice(1).filter(Boolean).join('，')+'。':raw[1][1]+'。']
      ],e?.records.length?e.records:raw.slice(0,1)),
      topic('主责与协作分工',raw[1][1]+'。',[
        matrix('当前分工',[['主责',raw[1][1],''],['协作',raw[1][2],''],['近期',raw[2][1],'']])],[
        ['拆',raw[1][2]],['联',raw[2][1]+'，'+raw[2][2]]
      ],raw.slice(1))
    ]
  }
  if(index===1){
    const history=e?.milestones??[]
    const prior=history.at(-2),now=history.at(-1)
    const since=prior&&now?prior[0]+' '+prior[1]+' → '+now[0]+' '+now[1]:now?now[0]+' '+now[1]:raw[0].join(' · ')
    return [
      topic('岗位与职责变化',e?.career||plain(d.proof[0]||d.summary),[
        matrix('主要任职节点',history.length?history:raw.slice(0,2),'timeline')],[
        [prior?'比':'拆',since],['联',raw[0][1]+'。'+raw[0][2]]
      ],history.length?history:raw.slice(0,2)),
      topic('关键任务与承担环节',d.summary.replace(e?.career??'','')||d.summary,[
        matrix('任务进展',raw,'timeline')],[
        ['拆',raw[1][1]+'。'+raw[1][2]],['联',raw.at(-1)!.slice(1).join('，')]
      ],raw)
    ]
  }
  if(index===2){
    const skills=r.skills??[], independent=skills.filter(([,n])=>n===3)
    const qualified=e?.qualifications??[],feedback=e?.feedback??[]
    const result=[
      topic('独立操作与协作',skills.length+' 项工作中，已有 '+independent.length+' 项能独立完成。'+(id==='staff-zhang'?'两项均为模拟环境操作。':''),[
        matrix('任务验证记录',raw,'skills')],[
        ['拆',independent.length?'可独立完成的环节包括'+independent.map(a=>a[0]).join('、')+'。':'目前已有记录以跟岗和协作为主。'],
        ['联',raw.find(a=>a[1]==='协作完成')?.[2]??raw[0][2]]
      ],raw),
      topic('任务边界与验证',base.limit,[
        matrix(qualified.length?'资格与培训':'仍需配合的环节',qualified.length?qualified:raw.filter(a=>a[1]!=='独立完成').length?raw.filter(a=>a[1]!=='独立完成'):raw.slice(-2))],[
        ['联',plain(d.proof.find(v=>!v.startsWith('依据'))||d.summary)],['缺',d.next]
      ],[...qualified,...raw.filter(a=>a[1]!=='独立完成')])
    ]
    if(r.review){
      const v=r.review
      result.unshift(topic('不同角色的反馈',v.strength+v.detail,[matrix('六项评分与评价来源',v.records),matrix('分组反馈',v.comments)],
        [['拆',v.source],[v.groups.length>1?'比':'联',v.contrast]],[...v.records,...v.comments]))
    }else if(feedback.length)result.push(topic('不同角色的反馈',feedback[0][0]+'提到'+feedback[0][1]+'。',[
      matrix('本轮 360 反馈',feedback)],[
      ['拆',feedback.map(a=>a[0]).join('、')+'。只列达到展示条件的反馈。'],
      [feedback.length>1?'比':'联',feedback.map(a=>a[0]+' · '+a[2]).join('；')]
    ],feedback))
    return result
  }
  if(index===3){
    const grades=e?.performance.rows??[],awards=e?.awards??[]
    const result:Topic[]=[]
    if(grades.length){
      const change=e?.performance.change
      const checks:Check[]=[['拆',grades.map(g=>g[0]+' '+g[1]+' '+g[2]).join('，')]]
      if(change!=null)checks.push(['比',change===0?'最近两年分数持平。':'最近一年较前一年'+(change>0?'提高 ':'降低 ')+fmt(Math.abs(change))+' 分。'])
      if(id==='staff-jia')checks.push(['联','上述考核均在接任部门负责人之前，不能归为现岗业绩。'])
      const scores:Bars=grades.flatMap(([year,grade,score])=>{
        const n=/^(\d+(?:\.\d+)?)\s*分$/.exec(score.trim())
        return n?[[year.replace(' 年','')+' '+grade,Number(n[1])]]:[]
      })
      const performance=change!=null&&scores.length>1&&scores.length===grades.length
        ?plot('历年绩效 · 等级与得分',scores,'分','line'):matrix('年度等级与得分',grades,'timeline')
      result.push(topic('历年绩效',e!.performance.summary,[performance],checks,grades))
    }else if(e)result.push(topic('考核周期',e.performance.summary,[matrix('本期记录',[['年度考核',e.performance.tag,''],['当前阶段',r.info[1]||r.name,'']])],
      [['缺','尚无可比年度考核记录，年度趋势暂不判断。']],e.records))
    result.push(topic('个人贡献与成果',raw[0][1]+'。'+raw[0][2],[
      matrix('贡献与分工',[[r.name,raw[0][1],''],['结果',raw[0][2],''],...awards])],[
      ['拆',raw[1][2]]
    ],[...awards,...raw.slice(0,2)]))
    result.push(topic('成果应用与后续验证',raw[2][2],[
      matrix('应用跟踪',[['已知结果',raw[0][2],''],['下一步',d.next,'']],'timeline')],[
      ['联',raw[0][2]],['缺',d.next]
    ],raw))
    return result
  }
  const series=work(id),last=series.at(-1)!,prev=series.at(-2)
  const duty=assessment(id,0).records[1][1]
  const name=id==='staff-gao'?'兼岗冲突与替班':'出差、休假与排班'
  const reference=work('dept').at(-1)!.rate
  const pct=Number((last.rate-reference).toFixed(1))
  const rate=last.rate.toFixed(1)+'%'
  const motion=prev?'较上月'+change(last.rate-prev.rate,'个百分点')+'。':'本月入职，暂无可比月份。'
  const allocation=r.effort!,biggest=[...allocation].sort((a,b)=>b[1]-a[1])[0]
  return [
    topic('饱和度与加班','11 月饱和度 '+rate+'，'+motion+'核准加班 '+last.ot+' 小时。',[
      plot('折算饱和度',series.map(s=>[s.month+' 月',s.rate]),'%',series.length>1?'line':'bars'),
      plot('核准加班',series.map(s=>[s.month+' 月',s.ot??0]),'小时')],[
      ['比','部门 '+reference.toFixed(1)+'%，集团 '+work('group').at(-1)!.rate+'%。'+(pct?r.name+'比部门'+(pct>0?'高 ':'低 ')+Math.abs(pct)+' 个百分点。':r.name+'与部门持平。')],
      ['拆',fmt(last.hours)+' 小时 ÷（'+last.days+' 个有效工作日 × 7 小时），与核准加班分开统计。']
    ],raw.slice(0,series.length)),
    topic('工作时间分配',biggest[0]+'占本月投入的 '+biggest[1]+'%，用时最多。',[
      plot('投入方向',allocation,'%','parts')],[
      ['拆',allocation.map(([k,v])=>k+' '+v+'%').join('，')+'。'],
      ['联','岗位分工为'+duty+'。按本月有效工时折算，'+biggest[0]+'约 '+fmt(Math.round(last.hours*biggest[1])/100)+' 小时。']
    ],pick(rows,'工作去向','本月对比')),
    topic(name,id==='staff-gao'?'12 月 6 日值班和演练重叠 2 小时，短时冲突不足以证明长期缺人。':d.proof[2]+'。',[
      matrix('近期安排',id==='staff-gao'?[['值班','13:00—17:00',''],['演练','14:00—16:00',''],['待替班','2 小时','']]:
        [['出差与休假',d.proof[2],''],['后续安排',d.next,'']])],[
      ['联',id==='staff-gao'?'13—17 时值守，14—16 时兼任演练协调。'+d.proof[2]+'。':plain(d.proof[1])],
      ['缺',d.next]
    ],[...pick(rows,'12 月 6 日','出差与休假'),...pick(raw,'工作去向')])
  ]
}

// Additional depth should explain consequences. The underlying computations
// remain available in topic.checks and the detail table.
const consequences:Record<string,string>={
  '岗位与人员分布':'本部现岗不足三年的 66 人中有 35 人已在集团工作满三年。可重点核对这批员工独立处理新业务的情况。',
  '年龄与专业背景':'集团 791 名 40 岁以下员工中，625 人在所属机构，166 人在本部。',
  '跨单位协作':'本部、研究中心各有一项到期工作未验收。跨单位任务也要落实最终牵头人。',
  '专业分工与协作':'设备更换完成后，运行组还需验证下单、撤单和成交回报，才能整体验收。',
  '队伍构成':'12 名年轻骨干中，已有 4 人牵头重点工作。',
  '年轻骨干牵头':'最后一项是核心设备更新，余下两台需要同时投用。',
  '在册增减':flow+latestFlow,
  '编制与空缺':'集团 24 个空编中本部占 9 个。物业另有退休交接，招聘安排需和交接时间衔接。',
  '退休与轮岗接续':'设备维护岗明年 3 月轮岗、6 月退休，交接计划需提前到 3 月前。',
  '人员增减与去向':'新入职 1 人、内部到岗 2 人，分别补到三个一线组。',
  '退休与接替':'两名学员都能独立巡检。陈岳明年 5 月退休前，须确认谁能带队恢复交易。',
  '持续表现与新人':'近三年入职的员工有 '+ratings.newGood+' 人至少一次达到良好及以上，可结合交付记录物色项目负责人。',
  '重点工作交付':'本部牵头的 10 项工作已验收 8 项。下一步分别跟踪备用线路复测和产区补访。',
  '研发交付与上线':'首次验收通过率从 86% 升至 92%。计划上线的 16 个项目仍有 1 个待上线。',
  '对外签约与营收':'新客户合同仍为 14 份，新增签约额主要靠老客户增购，新客户拓展还需跟进。',
  '调研获奖与采纳':'5 项成果既获奖又被采用，另有 3 项获奖成果可请业务部门评估试用。',
  '交易保障与交付':'到期的 5 项重点工作已验收 4 项，推迟的灾备演练仍需等通信线路复测。',
  '部门与员工绩效':'3 名连续优秀员工首次牵头所重点工作，其中 2 人的项目已通过验收。',
  '带教与独立操作':'两人各完成 2 次操作，4 次均一次通过，可逐步分担例行变更。',
  '成果应用':'成果评价优先考虑已经验证的业务效果，不能用试用数量代替实际贡献。',
  '持续负荷与轮休':'商务运营公司有三人持续高负荷且两次推迟年假，优先保障这些岗位的休假和人员支持。',
  '工时去向与人员负荷':'两人连续三个月加班超过 30 小时，另有一人夜班集中，优先减轻长期兼任负担并保障休息。',
}

function perspective(t:Topic,r:Reading,id:string,index:number){
  const group=id==='group'
  if(consequences[t.name])return consequences[t.name]
  const d=r.dimensions[index]
  switch(t.name){
    case '年度晋升':return group?'专业技术序列晋升 '+professional+' 人，管理序列 '+totals.promoted+' 人。':'一线三人已晋升，后续可看能否独立承担系统变更或带队交付。'
    case '饱和度与变化':return group?'集团本月饱和度 118.5%，较上月增加 2.4 个百分点。':teamLoad
    case '出差目的与变化':return group?'6 组行程目的地和时间重合，职责可能不同，不能据此认定人员重复投入。':'本月出差主要用于系统联合测试，现场岗位是否需要临时支持取决于实际职责覆盖。'
    case '休假与替班':return group?'长期病假 9 人，丧假 6 人。人员支持优先覆盖反复延休的岗位。':'长期病假优先考虑临时替补，同时保障两名延休员工的休假权益。'
    case '教育与专业背景':return r.employee?.records.find(row=>row[0]==='当前岗位')?.slice(1).filter(Boolean).join('，')||plain(assessment(id,0).records[1][1])+'。'
    case '主责与协作分工':return plain(assessment(id,0).records[1][2])+'。'
    case '岗位与职责变化':return plain(assessment(id,1).records[0].slice(1).join('，'))
    case '独立操作与协作':return r.review?plain(assessment(id,2).records[0][2]):plain(d.summary)
    case '任务边界与验证':{
      const records=assessment(id,2).records
      const entry=records.find(row=>row[1]!=='独立完成')??records.at(-1)!
      return entry[0]+' · '+entry[2]
    }
    case '不同角色的反馈':{
      if(r.review)return r.review.next
      const feedback=r.employee?.feedback??[]
      const other=feedback[1]??feedback[0]
      return other?other[0]+other[2].replace(/[。；]+$/,'')+'。':plain(d.next)
    }
    case '历年绩效':{
      if(id==='staff-jia')return '今年 7 月接任后，带队表现要看新承担的项目和骨干培养结果。'
      const grades=r.employee?.performance.rows??[]
      const strong=grades.filter(row=>row[1]==='优秀').length
      if(grades.length===3&&strong===3)return '连续三年优秀，具备稳定的高绩效记录。'
      if(grades.length===3&&strong===2)return '近三年两次获评优秀。'
      if(grades.length===3&&strong===1&&grades.at(-1)?.[1]==='优秀')return '近三年首次获评优秀。'
      return '年度考核反映全年表现，当前项目贡献以实际分工和验收结果为准。'
    }
    case '考核周期':return '入职首年可先看导师反馈、独立练习和交接质量。'
    case '个人贡献与成果':{
      const honor=r.employee?.award
      if(honor)return honor[0]+' 因“'+honor[1]+'”获“'+honor[2]+'”。'
      return id==='staff-jia'?'林嘉宁负责安排跨组人手和时间，网关升级由周远航牵头。':
        id==='staff-zhang'?'导师已将改动用于跟岗训练，正式值班中还没有使用记录。':plain(assessment(id,3).records[1][2])
    }
    case '饱和度与加班':{
      const series=work(id)
      return series.length===3?'近三个月核准加班依次为 '+series.map(m=>m.ot).join('、')+' 小时。':'本月以跟岗学习和模拟练习为主，尚无完整的季度记录。'
    }
    case '工作时间分配':return '其余时间用于'+[...r.effort!].sort((a,b)=>b[1]-a[1]).slice(1).map(([k,v])=>k+'（'+v+'%）').join('和')+'。'
    default:return plain(d.next)
  }
}

export function topicPage(id:string,index:number,r:Reading):TopicPage|undefined {
  if(!examples.some(e=>e.id===id&&e.name===r.name)||!r.dimensions[index])return
  const basis=assessment(id,index,r),summary=r.dimensions[index].summary
  const org=id==='group'||id==='dept'
  const topics=org?organization(id,index,basis.records):employee(id,index,r,basis.records)
  const metrics:TopicPage['metrics']=[]
  if(org&&index<3){
    const group=id==='group',progress=delivery[id]
    if(index===0)metrics.push(...(group?[['统计单位','7 个'],['在册','1,532 人'],['业务和技术','78.4%'],['硕博','593 人']]:
      [['专业组','4 个'],['在册','52 人'],['业务一线','44 人'],['跨组任务','4 项']]) as TopicPage['metrics'])
    if(index===1)metrics.push(...(group?[['在册','1,532 人'],['年内净增',net+' 人'],['空编','24 个'],['年度晋升',totals.workforce.promotions+' 人']]:
      [['在册','52 人'],['本月净增','2 人'],['一线增加','3 人'],['年度晋升','4 人']]) as TopicPage['metrics'])
    if(index===2)metrics.push(['重点工作',progress.total+' 项'],['已验收',progress.done+' 项'],['延期',progress.late+' 项'],
      ['连续三年优秀',(group?ratings.excellent:5)+' 人'])
  }
  if(!org&&index===0&&r.employee){
    const schools=r.employee.records.filter(row=>row[0]!=='当前岗位')
    const current=r.employee.records.find(row=>row[0]==='当前岗位')
    const degree=r.employee.educationTags[0]
    if(degree)metrics.push(['学历学位',degree])
    if(schools.length)metrics.push(['毕业院校',schools.at(-1)![1]])
    if(current)metrics.push(...current[2].split(' · ').flatMap((s):[string,string][]=>s.endsWith(' 到岗')?[['现岗起始',s.slice(0,-3)]]:s.startsWith('司龄 ')?[['司龄',s.slice(3)]]:[]))
  }
  if(index===2&&r.review)metrics.push(...r.review.metrics)
  else if(!org&&index===2){
    const list=r.skills??[]
    metrics.push(['已核对任务',list.length+' 项'],['独立完成',list.filter(a=>a[1]===3).length+' 项'],
      ['协作完成',list.filter(a=>a[1]===2).length+' 项'],['跟随学习',list.filter(a=>a[1]===1).length+' 项'])
  }
  if(index===r.dimensions.length-1){
    const month=work(id).at(-1)!
    metrics.push(['有效工时',fmt(month.hours)+' 小时'],['有效工作日',fmt(month.days)+(org?' 人日':' 天')],['饱和度',month.rate.toFixed(1)+'%'],['日均工时',(month.hours/month.days).toFixed(2)+' 小时'])
    if(!org)metrics.push(['核准加班',month.ot+' 小时'])
  }
  for(const t of topics)t.context=perspective(t,r,id,index)
  return {topics,metrics,source:basis.source,summary}
}
