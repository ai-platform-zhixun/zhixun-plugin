import type { Topic } from './dimension-topics.ts'

// Attach the reading to its business subject. Methods describe the evidence, never the chart order.
const subjects: Record<string, string> = {
  岗位与人员分布: '人员分布', 年龄与专业背景: '年龄与人员构成', 跨单位协作: '分管范围与部门组织网络',
  专业分工与协作: '人员分布', 队伍构成: '年龄与人员构成', 年轻骨干牵头: '岗位与资历',
  在册增减: '到岗与异动', 编制与空缺: '各部门状态与岗位层次', 退休与轮岗接续: '轮岗与退休计划',
  年度晋升: '部门人才结构', 人员增减与去向: '到岗与异动', 退休与接替: '轮岗与退休计划',
  持续表现与新人: '年度表现', 重点工作交付: '任务与研究成果', 研发交付与上线: '任务与研究成果',
  对外签约与营收: '任务与研究成果', 调研获奖与采纳: '任务与研究成果',
  交易保障与交付: '任务与研究成果', 部门与员工绩效: '年度表现',
  带教与独立操作: '学习覆盖与工作实践', 成果应用: '任务与研究成果',
  饱和度与变化: '工时与作息', 持续负荷与轮休: '新增工时与人员分布', 工时去向与人员负荷: '新增工时与人员分布',
  出差目的与变化: '出差与休假', 休假与替班: '哪些日期更需要安排现场接手',
  教育与专业背景: '教育与计划', 主责与协作分工: '任职时间与汇报关系',
  岗位与职责变化: '岗位变动与经历', 关键任务与承担环节: '近三年重点经历',
  独立操作与协作: '资格记录', 任务边界与验证: '学习与工作经历', 不同角色的反馈: '测评记录',
  历年绩效: '历年考核', 考核周期: '考核与奖惩', 个人贡献与成果: '个人参与和集体成果',
  成果应用与后续验证: '工作成果', 饱和度与加班: '工时与打卡', 工作时间分配: '出勤与时间分配',
  兼岗冲突与替班: '差旅与休假', '出差、休假与排班': '差旅与休假',
}

export function analysisGroups<T extends { name: string }>(topics: Topic[], native: T[]) {
  const groups = native.map(panel => ({ panel, findings: [] as Topic[] }))
  // The main charts can arrive before supplementary detail. Keep every finding available during retries.
  const remaining: Topic[] = []
  for (const topic of topics) {
    const group = groups.find(g => g.panel.name === subjects[topic.name])
    if (group) group.findings.push(topic)
    else remaining.push(topic)
  }
  return { groups, remaining }
}
