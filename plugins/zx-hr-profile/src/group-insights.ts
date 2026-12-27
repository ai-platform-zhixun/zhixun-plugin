import { net, groupLoad, priority } from './personnel-rollup.ts'
import ratings from './group-performance.json' with { type: 'json' }

// November 2026 group snapshot. Both thresholds count distinct people in the same cohort.
export { ratings }
export const unrated = ratings.newcomers - ratings.rated
export const continuousTag = `连续优秀${ratings.excellent}人`
export const newcomerTag = `优秀新人${ratings.newExcellent}人`
export const performanceSummary = `*${ratings.good} 人*连续三年考核良好及以上，其中 *${ratings.excellent} 人*连续优秀。近三年加入集团的新人中，*${ratings.newGood} 人*至少一次获评良好及以上，其中 *${ratings.newExcellent} 人*获过优秀。`
export const performanceAnswer = performanceSummary.replaceAll('*','') +
  `按 2023—2025 年考核统计，${ratings.complete.toLocaleString('zh-CN')} 人有完整三年记录。新人按首次加入集团计算，${ratings.newcomers} 人中有 ${ratings.rated} 人已参评，${unrated} 人尚无考核记录。良好及以上人数包含优秀人数。`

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
    dimension: 2, scenario: '组织能力14、组织能力15', question: '连续优秀和优秀新人各有多少？',
    answer: performanceAnswer
  },
  {
    dimension: 3, scenario: '工时07、工时15', question: '哪些岗位最需要安排替班？',
    answer: groupLoad+priority+'涉及洗车场 2 人、运营部主管 1 人，先给这 3 人落实替班。'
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
    dimension: 1, scenario: '配置01、配置03', question: '今年净增 '+net+' 人，哪里仍有空编？',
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
