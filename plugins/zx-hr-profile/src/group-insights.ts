// November group scope. Counts are people, including when the evidence is a project acceptance.
export const firstLeads = { completeHistories: 1284, excellent: 92, first: 18, accepted: 15 }
const { excellent, first, accepted } = firstLeads
export const pendingLeads = first - accepted
export const firstLeadSummary = `连续三年优秀的 ${excellent} 人中，*${first} 人*今年首次牵头所重点工作，*${accepted} 人*负责的项目已通过验收。`
export const firstLeadResult = firstLeadSummary.replaceAll('*','') + `另 ${pendingLeads} 人的项目尚未验收。`
export const firstLeadExamples = [
  ['已验收', '交易网关升级', '周远航首次牵头，负责方案、切换和上线。11 月 28 日通过验收，主要交易功能复测通过。'],
  ['按期推进', '核心设备更新', '林沐首次牵头，10 台设备已更换 8 台。余下 2 台计划 12 月 20 日投用。'],
] as const

type GroupQuestion = {
  dimension: 0 | 1 | 2 | 3
  scenario: string
  question: string
  answer: string
}

// V1.1 references stay in the question bank. Only the manager's question is shown on the page.
export const groupFollowUps: GroupQuestion[] = [
  {
    dimension: 2, scenario: '组织能力02', question: '两项延期工作卡在哪一步？',
    answer: '灾备演练要先完成通信线路复测，12 月 4 日前确认能否在 6 日演练。产区调研缺两个产区的样本，12 月 15 日核对补访记录。前者要协调测试时间，后者要落实现场走访。'
  },
  {
    dimension: 1, scenario: '配置12、配置15', question: '哪些岗位需要提前交接？',
    answer: '先安排物业设备维护岗。未来一年物业预计退休 12 人，9 人已有人接替，剩下 3 人中有 1 人明年 3 月轮岗、6 月退休。建议 12 月 25 日前确定接替人，3 月轮岗前安排独立值班。'
  },
  {
    dimension: 2, scenario: '组织能力14', question: '骨干首次带队，交付结果如何？',
    answer: firstLeadResult + '例如，周远航牵头的交易网关升级已通过验收。林沐牵头的设备更新已完成 8 台，剩余 2 台仍在计划内。'
  },
  {
    dimension: 3, scenario: '工时07、工时15', question: '哪些岗位最需要安排替班？',
    answer: '先看商务运营公司的现场协调和客户服务。集团 39 人连续三个月高负荷，其中商务运营有 10 人。该公司有 3 人已两次推迟年假，现场协调岗 2 人、客户服务岗 1 人，排班时应先给这 3 人落实替班。'
  },
  {
    dimension: 0, scenario: '结构01、结构06', question: '跨单位协作的重点工作进展如何？',
    answer: '48 项所重点工作中，14 项由多家单位协作，11 项已验收。其余 3 项应分别对照计划完成日期，不能把它们都算作延期。每个项目只在牵头单位计一次。'
  },
  {
    dimension: 0, scenario: '结构01、配置05', question: '跨单位支援可以从哪里找技术人员？',
    answer: '集团 596 名技术人员中，飞创有 310 人、飞泰 145 人、本部 75 人。三处合计 530 人，占 88.9%。先按专业和项目排期找可支援的人，再核对调出后谁承担原任务。'
  },
  {
    dimension: 1, scenario: '配置01、配置03', question: '今年净增 36 人，哪里仍有空编？',
    answer: '核定编制 1,556 人，11 月末在册 1,532 人，仍有 24 个空编。本部 9 个、飞创 6 个、物业 4 个，三家占 19 个。补人顺序还要看哪些岗位无人接手，以及业务能否如期完成。'
  },
  {
    dimension: 2, scenario: '组织能力09、组织能力11', question: '哪些培养做法已经见效？',
    answer: '信息科技二部能独立完成常规系统变更的人从 9 人增至 11 人。新增的两人各独立操作 2 次，均一次通过。其他技术团队可沿用这种考核办法，把独立操作和验收结果一起记录。'
  },
  {
    dimension: 2, scenario: '组织能力12', question: '哪些调研成果已经用到业务中？',
    answer: '16 项成果已被采纳，用于品种研究 7 项、交割规则评估 5 项、产业服务 4 项。其中 11 项没有获奖。比如，产业链调研提出的库存跟踪建议已用于品种月报。'
  },
  {
    dimension: 3, scenario: '工时30、工时33', question: '出差增加在哪里，哪些行程可以合并？',
    answer: '11 月出差 287 人次，环比多 88 人次。联调上线增加 38 人次，市场调研增加 32 人次，两项占增量的 79.5%。有 6 组行程时间和目的地重合，先核对拜访对象与任务，再决定是否合并。'
  }
]
