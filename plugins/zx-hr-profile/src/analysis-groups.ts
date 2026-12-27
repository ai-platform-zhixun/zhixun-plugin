import type { Method, Topic } from './dimension-topics.ts'

export const analysisMethods: ReadonlyArray<readonly [Method,string,string]> = [
  ['比','比较','同类水平与变化'],
  ['拆','拆分','构成与分布'],
  ['联','关联','分工、经历与结果'],
  ['缺','缺口','接续与待验证事项'],
]

// A dashboard zone owns its controls, detail query and linked selection. Never split those among copies.
export function panelMethod(name:string):Method {
  if(/退休|轮岗|接替|现场接手|交接时间|待验证|未覆盖/.test(name))return '缺'
  if(/培训之后|培训与项目|学习覆盖|任务与研究|分管范围|出差与休假|差旅与休假|出勤与时间|年度出勤|工作节点|汇报关系|近期发展|课程与任务|学习与工作|重点经历|近三年项目|个人参与|工作成果|本年研究|组织网络|项目与岗位/.test(name))return '联'
  if(/同级|部门比较|工时与作息|工时与打卡|近三年变化|年度累计|月度明细|规模变化|异动|部门间的差异|年度表现|转岗前后|主要转折|任职轨迹|测评记录|学习重心|考核与奖惩|历年考核|部门能力/.test(name))return '比'
  return '拆'
}

// A topic can use more than one method. Its anchor follows the main question and remains unique.
const primary:Record<string, Method> = {
  年龄与专业背景:'比', 队伍构成:'比', 专业分工与协作:'拆', 跨单位协作:'联',
  年轻骨干牵头:'比', 在册增减:'比', 人员增减与去向:'比', 年度晋升:'拆',
  编制与空缺:'缺', 退休与接替:'缺', 退休与轮岗接续:'缺',
  持续表现与新人:'拆', 重点工作交付:'缺', 研发交付与上线:'比', 对外签约与营收:'拆',
  调研获奖与采纳:'联', 部门与员工绩效:'比', 交易保障与交付:'缺', 带教与独立操作:'联', 成果应用:'联',
  饱和度与变化:'比', 持续负荷与轮休:'联', 出差目的与变化:'拆', 休假与替班:'缺',
  教育与专业背景:'拆', 主责与协作分工:'联', 岗位与职责变化:'比', 关键任务与承担环节:'联',
  独立操作与协作:'拆', 任务边界与验证:'缺', 不同角色的反馈:'比', 历年绩效:'比', 考核周期:'缺',
  个人贡献与成果:'拆', 成果应用与后续验证:'联', 兼岗冲突与替班:'缺',
}
export function topicMethod(topic:Topic):Method {
  const key=primary[topic.name]
  return topic.checks.some(([m])=>m===key)?key:topic.checks[0][0]
}

export function analysisGroups<T extends {name:string;count:number}>(topics:Topic[],native:T[]){
  return analysisMethods.flatMap(([key,label,description])=>{
    const panels=native.filter(item=>panelMethod(item.name)===key)
    const findings=topics.filter(t=>topicMethod(t)===key)
    if(!findings.length&&!panels.length)return []
    return [{key,label,description,panels,findings,count:panels.reduce((sum,p)=>sum+p.count,0)}]
  })
}
